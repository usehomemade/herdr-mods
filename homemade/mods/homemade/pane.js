// The VM pane: one VM on a page. A mod pane opened with props { vm: { id, slug, name, org, project } }.
// main.js hands it the render and the timer; this file holds everything the pane shows and how it gets its data
// (homemade vm get, homemade services health). Nothing here can delete: the only way to a delete is the More menu,
// which opens the same typed-name dialog as the panel.

import { div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { run, theme, shared, props, checking, window, focused, notify, agents, openOverlay } from "herdr";
import { homemade, settingsFrom } from "./cli.js";
import { list, poll } from "./store.js";
import { findRow, stateKind, STATE_TEXT, previews, host, plural } from "./rows.js";
import { pending, drain, canSsh, canOpen, sshTab, openUrl, enqueue, connectedTerminals } from "./actions.js";

const GET_MS = 10000;
const GET_BUSY_MS = 2500;
const HEALTH_MS = 10000;
const HEALTH_BUSY_MS = 3000;

// The five steps of a start. injecting is the setup step (env, keys) before the VM runs.
const STEPS = [["queued", "Queued"], ["placing", "Placing"], ["booting", "Booting"], ["injecting", "Setting up"], ["running", "Running"]];
const SHARE = { public: "Public", authenticated: "Team", owner: "Only you" };

const pad = (n) => String(n).padStart(2, "0");
const hhmm = (d) => pad(d.getHours()) + ":" + pad(d.getMinutes());
const when = (iso) => {
  const d = new Date(iso);
  const now = new Date();
  return d.toDateString() === now.toDateString() ? hhmm(d) : d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) + ", " + hhmm(d);
};
const lastLine = (log) => [...(log ?? [])].reverse().map((s) => String(s).trim()).find(Boolean) ?? "";

// What an event says, in a few plain words. null hides it (noise) unless the person asked for all.
const STATE_WORDS = { queued: "Queued", placing: "Placing on a host", booting: "Booting", injecting: "Setting up", running: "Running", asleep: "Went to sleep", deep_sleeping: "Going to deep sleep", deep_asleep: "In deep sleep", failed: "Failed" };
const REASON_WORDS = { user_request: "you asked", sleep_deadline: "idle too long", woken: "woke up", wake: "to wake" };
export function eventText(e) {
  const d = e.data ?? {};
  switch (e.type) {
    case "state_changed": {
      const base = STATE_WORDS[d.state] ?? String(d.state ?? "State changed").replace(/_/g, " ");
      const why = d.reason ?? e.reason;
      return d.state === "running" && why === "woken" ? "Woke up and is running" : why && REASON_WORDS[why] ? base + " (" + REASON_WORDS[why] + ")" : base;
    }
    case "wake_failed": return "Wake failed: " + (d.error ?? d.code ?? "unknown reason");
    case "terminal_opened": return "Terminal opened";
    case "terminal_closed": return "Terminal closed";
    case "env_synced": return "Environment synced";
    case "git_credential_issued": return "Git access given";
    case "agent_credentials_issued": return "Agent keys given";
    case "woke": case "deep_asleep": return null; // the state change next to it already says this
    default: return String(e.type).replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
  }
}
const NOISE = new Set(["env_synced", "git_credential_issued", "agent_credentials_issued"]);

/** Why a failed VM failed: its boot script, else the newest event that carries a reason. */
export function failReason(d) {
  const b = d?.vm?.bootScriptFailure;
  if (b) return typeof b === "string" ? b : (b.message ?? b.error ?? JSON.stringify(b));
  for (const e of d?.events ?? []) {
    const x = e.data ?? {};
    if (e.type === "wake_failed" || x.state === "failed" || e.reason === "failed") return x.error ?? x.message ?? x.code ?? e.reason ?? "It failed to start.";
  }
  return d?.events?.[0] ? eventText(d.events[0]) ?? "It failed to start." : "It failed to start.";
}

/** Opens the pane for a VM row: beside the focused pane, else in a new tab. */
export function openVmPane(row) {
  const vm = { id: row.id, slug: row.slug, name: row.name, org: row.org, project: row.project };
  const f = focused();
  if (f?.pane) run("pane.split", { direction: "right", pane: f.pane, mod: "homemade", props: { vm } });
  else run("tab.new", { name: row.name, mod: "homemade", props: { vm } });
}

const glyph = (name, color, size = 14) => (name === "terminal" ? svg("mods/workspace-chrome/terminal.svg") : svg("mods/homemade/" + name + ".svg")).size(size).flex_none().text_color(color);

export class VmPane {
  constructor(hostView) { this.host = hostView; }

  init(cx) {
    this.vm = props().vm;
    this.key = "vm:" + this.vm.id;
    this.data = null; // vm get
    this.health = null; // services health
    this.error = null;
    this.gone = false;
    this.allEvents = false;
    this.width = 800;
    this.last = { get: 0, health: 0 };
    this.busy = { get: false, health: false };
    this.kind = null;
    if (checking()) return;
    this.tick(cx);
    cx.timer.every(1000, (cx) => this.tick(cx));
  }

  settings() { return settingsFrom(shared, props); }
  // props().test is a test hook: { state, reason } draws that state (a made-up one) for a screenshot.
  row() {
    const r = findRow(list(), this.key);
    const test = props()?.test;
    return r && test?.state ? { ...r, state: test.state } : r;
  }
  state() { return this.row()?.state ?? this.data?.vm?.state ?? null; }
  reason() { return props()?.test?.reason ?? failReason(this.data); }
  flags() { return [...(this.vm.org ? ["--org", this.vm.org] : []), ...(this.vm.project ? ["--project", this.vm.project] : [])]; }

  tick(cx) {
    const s = this.settings();
    if (window()?.visible === false && !s.ignoreHidden) return;
    poll(cx, s);
    drain(cx, s);
    const test = props()?.test;
    if (test?.act && !this.acted && this.row()) { this.acted = true; if (test.act === "ssh") sshTab(this.row(), s); else enqueue(test.act, this.row().key); } // test hook
    const kind = stateKind(this.state() ?? "");
    const now = Date.now();
    if (kind !== this.kind) { this.kind = kind; this.last = { get: 0, health: 0 }; if (kind !== "running") this.health = null; }
    const busy = kind === "starting";
    if (now - this.last.get >= (busy ? GET_BUSY_MS : GET_MS) - 200) this.fetch(cx, "get", s);
    if (kind === "running" && now - this.last.health >= (this.health?.services?.some((x) => x.state === "starting") || !this.health ? HEALTH_BUSY_MS : HEALTH_MS) - 200) this.fetch(cx, "health", s);
  }

  fetch(cx, what, s) {
    if (this.busy[what]) return;
    this.busy[what] = true;
    this.last[what] = Date.now();
    const args = what === "get" ? ["vm", "get", this.vm.slug, ...this.flags()] : ["services", "health", this.vm.slug, ...this.flags()];
    cx.spawn(async (cx) => {
      const r = await homemade(args, s, { timeout: 30000 });
      this.busy[what] = false;
      if (r.ok) {
        this.error = null;
        this.gone = false;
        if (what === "get") this.data = r.data; else this.health = r.data;
      } else if (r.error.code === "not_found" && what === "get") this.gone = true;
      else if (what === "get") this.error = r.error;
      cx.notify();
    });
  }

  // ---- parts ----

  button(t, id, label, onClick, { primary = false, icon = null, disabled = false } = {}) {
    return h_flex().id(id).flex_none().h(28).px(10).gap(6).items_center().rounded(6).text_size(12).font_semibold()
      .bg(primary ? t.solid : t.raised).text_color(primary ? t.solid_foreground : t.foreground)
      .when(disabled, (el) => el.opacity(0.4))
      .when(!disabled, (el) => el.cursor_pointer().hover((s) => s.bg(primary ? t.accent : t.hover)).on_click((e, cx) => { onClick(e, cx); cx.notify(); }))
      .when(Boolean(icon), (el) => el.child(glyph(icon, primary ? t.solid_foreground : t.muted, 13)))
      .child(label);
  }

  dot(t, kind) {
    if (kind === "starting") return svg("mods/homemade/spinner.svg").size(10).mx(-1).flex_none().text_color(t.working).spin(900);
    return div().size(8).rounded(4).flex_none().bg(kind === "running" || kind === "healthy" ? t.ansi2 : kind === "failed" ? t.blocked : t.dim);
  }

  heading(t, text, right = null) {
    return h_flex().items_center().h(24).child(div().flex_1().text_size(13).font_semibold().text_color(t.foreground).child(text)).when(Boolean(right), (el) => el.child(right));
  }

  header(t, row, kind) {
    const vm = this.data?.vm ?? {};
    const pend = pending.get(row.key);
    const facts = [this.data?.project?.name ?? row.projectName, vm.branch ?? row.raw?.branch, vm.vcpu ? vm.vcpu + " vCPU, " + Math.round(vm.ramMb / 1024) + " GB" : null, vm.region ?? row.raw?.region].filter(Boolean);
    const stateText = pend ? pend + "…" : kind === "running" ? "Running" : STATE_TEXT[kind] ? STATE_TEXT[kind].replace(/^./, (c) => c.toUpperCase()) : row.state;
    const up = kind === "running";
    const sleepish = kind === "asleep" || kind === "deep";
    return v_flex().gap(4)
      .child(h_flex().gap(8).items_center().flex_wrap()
        .child(this.dot(t, pend ? "starting" : kind))
        .child(div().text_size(17).font_semibold().text_color(t.foreground).child(row.name))
        .child(div().text_size(12).text_color(kind === "failed" ? t.blocked : t.muted).child(stateText))
        .child(div().flex_1())
        .child(h_flex().gap(6).items_center().flex_wrap()
          .child(this.button(t, "vp-ssh", "SSH", () => sshTab(row, this.settings()), { primary: true, icon: "terminal", disabled: !canSsh(row) || Boolean(pend) }))
          .child(this.button(t, "vp-editor", "Open in editor", () => enqueue("editor", row.key), { icon: "code", disabled: !canOpen(row) }))
          .when(up || sleepish, (el) => el.child(this.button(t, "vp-power", up ? "Sleep" : "Wake", () => enqueue(up ? "sleep" : "wake", row.key), { icon: up ? "moon" : "power", disabled: Boolean(pend) })))
          .child(this.button(t, "vp-more", "More", () => this.host.openMenu(row), { icon: "ellipsis" }))))
      .when(facts.length > 0, (el) => el.child(div().pl(16).text_size(12).text_color(t.muted).child(facts.join("  ·  "))));
  }

  // The five steps of a start, the current one pulsing.
  steps(t, state) {
    const at = Math.max(0, STEPS.findIndex(([s]) => s === state));
    const est = this.data?.bootEstimate?.p50Seconds;
    return v_flex().gap(8).p(14).rounded(8).border_1().border_color(t.border)
      .child(div().text_size(13).font_semibold().text_color(t.foreground).child(STEPS[at][1] + "…"))
      .child(h_flex().gap(4).children(STEPS.map(([s], i) => div().id("step-" + s).flex_1().h(4).rounded(2).bg(i < at ? t.ansi2 : i === at ? t.working : t.input).when(i === at, (el) => el.loop("opacity", { from: 0.45, to: 1, period: 1100 })))))
      .child(h_flex().gap(4).children(STEPS.map(([, label], i) => div().flex_1().text_size(11).text_color(i === at ? t.foreground : t.dim).child(label))))
      .when(Boolean(est), (el) => el.child(div().text_size(12).text_color(t.muted).child("Usually takes about " + plural(est, "second") + ".")));
  }

  sleeping(t, row, kind) {
    const at = this.data?.vm?.asleepAt ?? row.raw?.asleepAt;
    const pend = pending.get(row.key);
    const est = this.data?.wakeEstimate?.[kind === "deep" ? "deep" : "warm"];
    const secs = typeof est === "number" ? est : est?.p50Seconds;
    return v_flex().gap(10).p(14).rounded(8).border_1().border_color(t.border)
      .child(div().text_size(13).font_semibold().text_color(t.foreground).child(kind === "deep" ? "In deep sleep" : "Asleep"))
      .child(div().text_size(12).text_color(t.muted).child((at ? "Since " + when(at) + ". " : "") + (kind === "deep" ? "Waking takes a bit longer." : "It wakes in a moment.") + (secs ? " Usually about " + plural(Math.max(1, Math.round(secs)), "second") + "." : "")))
      .child(h_flex().gap(8)
        .child(this.button(t, "vp-wake", pend ? "Waking…" : "Wake", () => enqueue("wake", row.key), { primary: true, icon: "power", disabled: Boolean(pend) }))
        .child(this.button(t, "vp-wake-ssh", "Wake and SSH", () => sshTab(row, this.settings()), { icon: "terminal", disabled: Boolean(pend) })));
  }

  failed(t) {
    return v_flex().gap(10).p(14).rounded(8).border_1().border_color(t.border)
      .child(div().text_size(13).font_semibold().text_color(t.blocked).child("This VM failed"))
      .child(div().text_size(12).text_color(t.muted).child(this.reason()))
      .child(h_flex().gap(8).child(this.button(t, "vp-events", "Open events", () => { this.allEvents = true; this.scrollEvents = true; })));
  }

  shareText(s) { return SHARE[s] ?? s ?? ""; }

  copy(url, cx) { cx.write_to_clipboard(url); notify({ title: "Link copied", body: url, level: "success", timeout: 2500 }); }

  serviceRows(t, row, kind) {
    const cfg = this.data?.services ?? [];
    const live = new Map((this.health?.services ?? []).map((x) => [x.name, x]));
    const urls = row.urls ?? {};
    let items = cfg.map((c) => ({ name: c.name, label: c.displayName ?? c.name, icon: c.icon, port: c.port, share: c.share, hidden: c.hidden, url: c.port && urls[c.port] ? urls[c.port] : null, h: live.get(c.name) }));
    if (!cfg.length) items = previews(row).map((p) => ({ name: ":" + p.port, label: ":" + p.port, port: Number(p.port), url: p.url, h: null }));
    items = items.filter((x) => !x.hidden || x.h?.state === "failed").sort((a, b) => (a.port ?? 1e9) - (b.port ?? 1e9));
    if (!items.length) return [div().text_size(12).text_color(t.muted).child(this.data ? "No services." : "Loading…")];
    const wide = this.width >= 560;
    return items.map((x) => {
      const st = kind === "running" ? (x.h?.state ?? "starting") : "off";
      const dotKind = st === "healthy" ? "healthy" : st === "failed" ? "failed" : st === "starting" ? "starting" : "off";
      const stText = st === "healthy" ? "" : st === "off" ? "" : st === "manual" ? "manual" : st;
      const line = st === "failed" ? lastLine(x.h?.log) : "";
      return v_flex().id("svc-" + x.name).rounded(6).px(8).mx(-8).py(4)
        .when(Boolean(x.url), (el) => el.cursor_pointer().hover((s) => s.bg(t.hover)).on_click((_e, cx) => openUrl(x.url)).on_mouse_down("right", (_e, cx) => this.copy(x.url, cx)))
        .child(h_flex().h(24).gap(10).items_center()
          .child(div().w(10).flex_none().flex().items_center().child(this.dot(t, dotKind === "off" ? "asleep" : dotKind)))
          .child(div().flex_none().text_size(13).text_color(dotKind === "off" ? t.muted : t.foreground).child(x.label))
          .when(Boolean(x.port), (el) => el.child(div().flex_none().text_size(12).text_color(t.muted).child(":" + x.port)))
          .when(Boolean(stText) && st !== "starting", (el) => el.child(div().flex_none().text_size(12).text_color(st === "failed" ? t.blocked : t.muted).child(stText)))
          .when(st === "starting", (el) => el.child(div().flex_none().text_size(12).text_color(t.muted).child("starting")))
          .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.dim).child(wide && x.url ? host(x.url) : ""))
          .when(wide && Boolean(x.share), (el) => el.child(div().flex_none().text_size(12).text_color(t.dim).child(this.shareText(x.share))))
          .when(Boolean(x.url), (el) => el.child(glyph("external", t.dim, 12))))
        .when(Boolean(line), (el) => el.child(div().pl(20).pb(2).text_size(11.5).text_color(t.muted).truncate().child(line)));
    });
  }

  terminalRows(t, row) {
    const terms = connectedTerminals(row);
    const ag = new Map((agents() ?? []).map((a) => [a.address, a]));
    if (!terms.length) return [div().text_size(12).text_color(t.muted).child("None open. SSH opens one in this tab.")];
    return terms.map((x) => {
      const a = ag.get(x.address);
      const c = !a ? t.dim : a.status === "working" ? t.working : a.status === "blocked" ? t.blocked : a.status === "done" ? t.done : t.idle;
      return h_flex().id("vt-" + x.address).h(28).gap(10).px(8).mx(-8).items_center().rounded(6).cursor_pointer().hover((s) => s.bg(t.hover))
        .on_click(() => run("pane.focus", { terminal: x.address }))
        .child(a ? div().size(8).rounded(4).flex_none().border_2().border_color(c) : glyph("terminal", t.dim, 12))
        .child(div().flex_1().min_w(0).truncate().text_size(13).text_color(t.foreground).child(x.labels?.where ?? x.name ?? a?.title ?? "terminal"))
        .when(Boolean(a), (el) => el.child(div().flex_none().text_size(12).text_color(a.status === "blocked" ? t.blocked : t.muted).child(a.app ? a.app + ", " + a.status : a.status)))
        .child(div().flex_none().w(40).text_size(12).text_color(t.dim).child(x.address));
    });
  }

  eventRows(t) {
    const all = this.data?.events ?? [];
    const shown = all.filter((e) => eventText(e) && (this.allEvents || !NOISE.has(e.type)));
    const cut = this.allEvents ? shown : shown.slice(0, 8);
    if (!cut.length) return [div().text_size(12).text_color(t.muted).child(this.data ? "Nothing yet." : "Loading…")];
    return cut.map((e) => h_flex().id("ev-" + e.id).gap(12).h(24).items_center()
      .child(div().w(96).flex_none().text_size(12).text_color(t.dim).child(when(e.createdAt)))
      .child(div().flex_1().min_w(0).truncate().text_size(13).text_color(/failed/i.test(eventText(e)) ? t.blocked : t.foreground).child(eventText(e))));
  }

  // ---- the page ----

  render(t, cx) {
    const row = this.row();
    const body = v_flex().w_full().max_w(840).px(24).py(20).gap(26);
    const root = (child) => v_flex().id("vp-root").size_full().min_h(0).bg(t.background).on_size_change((s, cx) => { if (Math.abs(s.width - this.width) > 8) { this.width = s.width; cx.notify(); } }).child(child);
    if (this.gone || (!row && list().loaded && !this.data)) {
      return root(body.child(div().text_size(15).font_semibold().text_color(t.foreground).child(this.vm.name + " is gone")).child(div().text_size(12).text_color(t.muted).child("This VM was deleted. You can close this pane.")));
    }
    if (!row) return root(body.child(div().text_size(15).font_semibold().text_color(t.foreground).child(this.vm.name)).child(div().text_size(12).text_color(t.muted).child(this.error ? "Can't reach Homemade: " + this.error.message : "Loading…")));
    const kind = stateKind(row.state);
    const events = v_flex().id("vp-events-sec").gap(6)
      .child(this.heading(t, "Recent events", this.data && (this.data.events?.length ?? 0) > 8 ? div().id("vp-ev-toggle").px(6).h(22).flex().items_center().rounded(5).cursor_pointer().text_size(12).text_color(t.muted).hover((s) => s.bg(t.hover)).on_click((_e, cx) => { this.allEvents = !this.allEvents; cx.notify(); }).child(this.allEvents ? "Show fewer" : "Show all") : null))
      .children(this.eventRows(t));
    const sections = [this.header(t, row, kind)];
    if (kind === "starting") sections.push(this.steps(t, row.state));
    else if (kind === "asleep" || kind === "deep") sections.push(this.sleeping(t, row, kind));
    else if (kind === "failed") sections.push(this.failed(t));
    if (kind !== "failed" || (this.data?.services ?? []).length) sections.push(v_flex().gap(6).child(this.heading(t, "Services")).children(this.serviceRows(t, row, kind)));
    sections.push(v_flex().gap(6).child(this.heading(t, "Terminals in this VM")).children(this.terminalRows(t, row)));
    sections.push(events);
    return root(v_flex().id("vp-scroll").flex_1().min_h(0).overflow_y_scrollbar().child(body.children(sections)));
  }
}
