// Homemade: your VMs and sandboxes in Herdr. This file is the base (CLI wrapper, shared list,
// refresh timing, error states) plus a minimal list so every state can be seen.
// The real panel rows are the next ticket; they read list() from ./store.js.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { run, theme, shared, props, checking } from "herdr";
import { settingsFrom } from "./cli.js";
import { list, poll, expectSignIn, isBusy, TRANSITIONAL, RETRY_MS } from "./store.js";

const INSTALL = [
  { id: "brew", text: "brew install usehomemade/tap/homemade" },
  { id: "curl", text: "curl -fsSL https://homemade.dev/install.sh | bash" },
];

const pad = (n) => String(n).padStart(2, "0");
const clock = (ms) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const left = (iso, now) => {
  const m = Math.ceil((Date.parse(iso) - now) / 60000);
  return m <= 0 ? "ending" : m >= 60 ? `${Math.floor(m / 60)}h left` : `${m}m left`;
};
const stateText = (s) => (TRANSITIONAL.has(s) && s !== "deep_sleeping" ? "starting" : { asleep: "asleep", deep_sleeping: "deep sleep", deep_asleep: "deep sleep", failed: "failed" }[s] ?? "");

export default class Homemade extends View {
  init(_props, cx) {
    this.settings = settingsFrom(shared, props);
    this.showHow = Boolean(props()?.showHow); // the prop is a test hook
    this.copied = null;
    if (checking()) return;
    poll(cx, this.settings);
    // A cheap check once a second; poll() decides whether a fetch is due, and does nothing while
    // the window is hidden. Only an error countdown redraws on its own (every 5 s).
    this.ticks = 0;
    cx.timer.every(1000, (cx) => {
      this.ticks++;
      this.settings = settingsFrom(shared, props);
      poll(cx, this.settings);
      if (list().error && this.ticks % 5 === 0) cx.notify();
    });
  }

  button(t, id, label, onClick, primary = false) {
    return div().id(id).flex_none().px(10).py(5).rounded(6).cursor_pointer().text_size(12).font_semibold()
      .bg(primary ? t.solid : t.raised).text_color(primary ? t.solid_foreground : t.foreground)
      .hover((s) => s.bg(primary ? t.accent : t.hover)).on_click(onClick).child(label);
  }

  card(t, title, body, actions, extra = []) {
    return v_flex().px(14).py(16).gap(8)
      .child(div().text_size(13).font_semibold().text_color(t.foreground).child(title))
      .child(div().text_size(12).text_color(t.muted).child(body))
      .child(h_flex().gap(8).children(actions))
      .children(extra);
  }

  noCli(t, l, cx) {
    const how = this.showHow ? INSTALL.map((c) =>
      h_flex().gap(8).items_center().p(8).rounded(6).bg(t.raised)
        .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.foreground).child(c.text))
        .child(this.button(t, `copy-${c.id}`, this.copied === c.id ? "Copied" : "Copy", (_e, cx) => { cx.write_to_clipboard(c.text); this.copied = c.id; cx.notify(); }))) : [];
    return this.card(t, "Install the Homemade command", "This panel needs homemade on this Mac. Herdr could not find it.", [
      this.button(t, "hm-how", this.showHow ? "Hide" : "Show how", (_e, cx) => { this.showHow = !this.showHow; cx.notify(); }, true),
      this.button(t, "hm-check", "Check again", (_e, cx) => poll(cx, this.settings, { force: true })),
    ], how);
  }

  signedOut(t) {
    return this.card(t, "Sign in to Homemade", "The panel uses the homemade command on this Mac, and it is signed out.", [
      this.button(t, "hm-signin", "Sign in", (_e, cx) => {
        expectSignIn();
        run("tab.new", { name: "Homemade sign in", argv: [this.settings.cli, "login"] });
      }, true),
    ]);
  }

  banner(t, l, now) {
    const e = l.error;
    const secs = Math.max(0, Math.round(((l.retryAt ?? now) - now) / 1000 / 5) * 5);
    const text = e.kind === "offline" ? "Can't reach Homemade." : e.kind === "context" ? `${e.message}. Run homemade use <team>.` : `Homemade failed: ${e.message}.`;
    return v_flex().px(14).py(10).gap(6).border_b(1).border_color(t.border)
      .child(div().text_size(12).text_color(t.foreground).child(`${text} Trying again in ${secs || RETRY_MS / 1000}s.`))
      .child(h_flex().gap(8).items_center()
        .child(this.button(t, "hm-retry", "Retry now", (_e, cx) => poll(cx, this.settings, { force: true })))
        .when(l.okAt, (el) => el.child(div().text_size(12).text_color(t.dim).child(`as of ${clock(l.okAt)}`))));
  }

  dot(t, state) {
    if (TRANSITIONAL.has(state) && state !== "deep_sleeping") return svg("mods/homemade/spinner.svg").size(10).flex_none().text_color(t.working).spin(900);
    const color = state === "running" ? t.done : state === "failed" ? t.blocked : t.dim;
    return div().size(8).rounded(4).flex_none().bg(color);
  }

  row(t, id, name, right, state, warn) {
    return h_flex().id(id).px(14).py(5).gap(8).items_center().hover((s) => s.bg(t.hover))
      .child(this.dot(t, state))
      .child(div().flex_1().min_w(0).truncate().text_size(13).text_color(t.foreground).child(name))
      .child(div().flex_none().text_size(12).text_color(warn ? t.working : t.muted).child(right));
  }

  group(t, name) {
    return div().px(14).pt(10).pb(2).text_size(11).font_semibold().text_color(t.dim).child(name);
  }

  rows(t, l, now) {
    const out = [];
    const byProject = new Map();
    for (const vm of l.vms) {
      const k = vm.projectName ?? "Other";
      if (!byProject.has(k)) byProject.set(k, []);
      byProject.get(k).push(vm);
    }
    for (const [project, vms] of byProject) {
      out.push(this.group(t, project));
      for (const vm of vms) out.push(this.row(t, `vm-${vm.id}`, vm.name ?? vm.slug, stateText(vm.state), vm.state));
    }
    if (l.sandboxes.length) {
      out.push(this.group(t, "Sandboxes"));
      for (const sb of l.sandboxes) {
        const text = TRANSITIONAL.has(sb.state) ? stateText(sb.state) : left(sb.expiresAt, now);
        out.push(this.row(t, `sb-${sb.id}`, sb.id.slice(0, 8), text, sb.state, Date.parse(sb.expiresAt) - now < 10 * 60000));
      }
    }
    if (!out.length) out.push(div().px(14).py(12).text_size(12).text_color(t.muted).child("No VMs or sandboxes yet."));
    return out;
  }

  loading(t) {
    return v_flex().px(14).py(12).gap(10).children([140, 100, 120].map((w, i) =>
      div().h(12).w(w).rounded(4).bg(t.raised).loop("opacity", { from: 0.4, to: 1, period: 1200 })));
  }

  render(cx) {
    const t = theme();
    const l = list();
    const now = Date.now();
    const kind = l.error?.kind;
    let body;
    if (kind === "noCli") body = this.noCli(t, l, cx);
    else if (kind === "signedOut") body = this.signedOut(t);
    else if (!l.loaded && !l.error) body = this.loading(t);
    else {
      body = v_flex().flex_1().min_h(0)
        .when(Boolean(l.error), (el) => el.child(this.banner(t, l, now)))
        .child(v_flex().id("hm-scroll").flex_1().min_h(0).overflow_y_scrollbar().pb(8)
          .when(Boolean(l.error), (el) => el.opacity(0.5))
          .children(this.rows(t, l, now)));
    }
    return v_flex().size_full().bg(t.chrome)
      .child(h_flex().px(14).pt(12).pb(6).items_center().gap(8)
        .child(div().text_size(13).font_semibold().text_color(t.foreground).child("Homemade"))
        .child(div().flex_1())
        .when(isBusy(l) && !l.error, (el) => el.child(div().text_size(11).text_color(t.dim).child("updating"))))
      .child(body);
  }
}
