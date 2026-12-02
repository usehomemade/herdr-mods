// The picker behind the palette entries "SSH into a VM…", "Open a preview…", "Wake a VM…" and "Switch team or project…".
// The panel mod opened as a dialog with props { pick: { mode } }. Type to filter, Up/Down move, Enter picks, Esc closes.
// Rows are the sidebar's (running first). Picking an asleep VM wakes it first. Nothing here deletes anything.

import { div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, ScrollHandle } from "gpui-base";
import { props, shared, openOverlay, closeOverlay, notify, checking } from "herdr";
import { homemade, settingsFrom } from "./cli.js";
import { list } from "./store.js";
import { groups, stateKind, STATE_TEXT, previews, host, timeLeft } from "./rows.js";
import { canSsh, sshTab, openUrl, enqueue } from "./actions.js";
import { enqueueCreate, watchRow } from "./creating.js";

const TITLE = { ssh: "SSH into a VM", preview: "Open a preview", wake: "Wake a VM", switch: "Switch team or project" };
const PLACEHOLDER = { ssh: "Find a VM or sandbox", preview: "Find a VM or sandbox", wake: "Find a sleeping VM", switch: "Find a team or project" };
const EMPTY = { ssh: "No VM or sandbox you can SSH into.", preview: "No VM or sandbox has a preview link.", wake: "No VM is asleep.", switch: "No teams found." };
const ORDER = { running: 0, starting: 1, asleep: 2, deep: 3, failed: 4, other: 5 };
const ROW_H = 32;
const MAX_ROWS = 8;

const allRows = () => groups(list()).flatMap((g) => g.rows);
const eligible = (mode, r) => {
  const k = stateKind(r.state);
  if (mode === "ssh") return canSsh(r);
  if (mode === "preview") return previews(r).length > 0 && k !== "failed";
  if (mode === "wake") return r.kind === "vm" && (k === "asleep" || k === "deep");
  return false;
};

export function openPicker(mode, settings) {
  const n = mode === "switch" ? 6 : Math.max(3, Math.min(MAX_ROWS, allRows().filter((r) => eligible(mode, r)).length));
  openOverlay({ mod: "homemade", kind: "dialog", width: 520, height: 36 + 24 + 10 + 36 + 10 + n * ROW_H + 6, props: { pick: { mode }, settings } });
}

/** init() of the picker's copy. */
export function initPicker(view, cx, p) {
  view.settings = settingsFrom(shared, props);
  const mode = p.pick.mode;
  view.pk = { mode, filter: "", at: 0, step: null, targets: null, error: null };
  view.handle = cx.focus_handle();
  view.pkScroll = ScrollHandle.new();
  view.pkInput = InputState.new({ placeholder: PLACEHOLDER[mode] });
  view.pkInput.on("change", (_e, cx) => { view.pk.filter = view.pkInput.value(); view.pk.at = 0; cx.notify(); });
  view.pkInput.on("submit", (_e, cx) => choose(view, rows(view)[view.pk.at], cx));
  view.pkFocused = true;
  view.pkInput.on("focus", (_e, cx) => { view.pkFocused = true; cx.notify(); });
  view.pkInput.on("blur", (_e, cx) => { view.pkFocused = false; cx.notify(); });
  view.pkInput.focus();
  cx.timer.after(600, () => view.pkInput.focus());
  if (mode === "switch" && !checking()) cx.spawn(async (cx) => { await loadTargets(view); cx.notify(); });
}

// Teams, and the projects of each: "team" and "team/project" are what `homemade use` takes.
async function loadTargets(view) {
  const s = view.settings;
  const orgs = await homemade(["org", "list"], s);
  if (!orgs.ok) { view.pk.targets = []; view.pk.error = orgs.error.message; return; }
  const out = [];
  const lists = await Promise.all((Array.isArray(orgs.data) ? orgs.data : orgs.data?.organizations ?? []).map(async (o) => ({ o, r: await homemade(["project", "list", "--org", o.slug], s) })));
  for (const { o, r } of lists) {
    out.push({ id: o.slug, name: o.slug, sub: o.name && o.name !== o.slug ? o.name : "", note: "team", target: o.slug });
    for (const x of r.ok ? r.data?.projects ?? [] : []) out.push({ id: `${o.slug}/${x.slug}`, name: `${o.slug} / ${x.name ?? x.slug}`, note: "project", target: `${o.slug}/${x.slug}` });
  }
  view.pk.targets = out;
}

/** The rows now shown: { id, name, sub, right, dot?, ... }. */
function rows(view) {
  const { mode, filter, step } = view.pk;
  const f = filter.trim().toLowerCase();
  const hit = (...s) => !f || s.filter(Boolean).join(" ").toLowerCase().includes(f);
  if (step) return previews(step).filter((x) => hit(x.port, x.url)).map((x) => ({ id: `port-${x.port}`, name: `:${x.port}`, sub: host(x.url), url: x.url }));
  if (mode === "switch") return (view.pk.targets ?? []).filter((x) => hit(x.name, x.note)).map((x) => ({ id: x.id, name: x.name, sub: x.sub, right: x.note, target: x.target }));
  const now = Date.now();
  return allRows().filter((r) => eligible(mode, r) && hit(r.name, r.projectName, r.state, STATE_TEXT[stateKind(r.state)]))
    .sort((a, b) => ORDER[stateKind(a.state)] - ORDER[stateKind(b.state)] || a.name.localeCompare(b.name))
    .map((r) => {
      const k = stateKind(r.state);
      return { id: r.key, row: r, kind: k, name: r.name, sub: r.kind === "sb" ? "Sandbox" : r.projectName, right: r.kind === "sb" && k === "running" ? timeLeft(r.expiresAt, now) : k === "running" ? "running" : STATE_TEXT[k] ?? r.state };
    });
}

const close = () => closeOverlay(props().overlay);

function choose(view, it, cx) {
  if (!it) return;
  const { mode } = view.pk;
  const s = view.settings;
  if (mode === "switch") { close(); enqueueCreate({ kind: "use", target: it.target }); return; }
  if (view.pk.step) { // the port list of one VM
    const row = view.pk.step;
    close();
    openPreview(row, it.url, s);
    return;
  }
  const row = it.row;
  if (mode === "preview" && previews(row).length > 1) { view.pk.step = row; view.pk.at = 0; view.pk.filter = ""; view.pkInput.set_value(""); cx.notify(); return; }
  close();
  actOn(mode, row, s);
}

// What picking a row does. An asleep VM wakes first, in every mode.
function actOn(mode, row, s) {
  if (mode === "ssh") sshTab(row, s); // an asleep VM wakes first, inside sshTab
  else if (mode === "wake") enqueue("wake", row.key);
  else if (mode === "preview") openPreview(row, previews(row)[0].url, s);
}

/** Test hook (pane props { test: { pick: { mode, name } } }): picks the row called name, as a click in the picker would. */
export function testPick(mode, name, s) {
  const row = allRows().find((r) => r.name === name && eligible(mode, r));
  if (row) actOn(mode, row, s);
}

// A sleeping VM wakes first and the link opens once it runs.
function openPreview(row, url, settings) {
  const k = stateKind(row.state);
  if (k === "asleep" || k === "deep") {
    enqueue("wake", row.key);
    watchRow(row.key, { after: "preview", url });
    notify({ title: `Waking ${row.name}`, body: "The preview opens once it runs.", level: "info", timeout: 3000 });
  } else openUrl(url);
}

/** render() of the picker's copy. */
export function pickerView(view, t) {
  const pk = view.pk;
  const list_ = rows(view);
  if (pk.at >= list_.length) pk.at = Math.max(0, list_.length - 1);
  const loading = pk.mode === "switch" && pk.targets === null;
  const title = pk.step ? `Open a preview of ${pk.step.name}` : TITLE[pk.mode];
  const go = (d, cx) => { if (list_.length) { pk.at = (pk.at + d + list_.length) % list_.length; view.pkScroll.scroll_to_item(pk.at); } };
  const rowView = (it, i) => {
    const on = i === pk.at;
    return h_flex().id(`pk-${it.id}`).mx(4).px(10).h(ROW_H).flex_none().rounded(7).gap(10).items_center().cursor_pointer()
      .when(on, (el) => el.bg(t.hover)).hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => { pk.at = i; choose(view, it, cx); cx.notify(); })
      .when(Boolean(it.kind), (el) => el.child(view.dot(t, it.kind, false)))
      .child(div().flex_none().max_w(220).truncate().text_color(t.foreground).child(it.name))
      .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.dim).child(it.sub ?? ""))
      .child(div().flex_none().text_size(11.5).text_color(it.kind === "failed" ? t.blocked : t.muted).child(it.right ?? ""));
  };
  return v_flex().id("hm-pick").track_focus(view.handle)
    .on_key_down((e, cx) => {
      if (e.key === "escape") { if (pk.step) { pk.step = null; pk.at = 0; } else close(); }
      else if (e.key === "down") go(1, cx);
      else if (e.key === "up") go(-1, cx);
      else return;
      cx.stop_propagation();
      cx.notify();
    })
    .size_full().min_h(0).p(18).gap(10).rounded(8).bg(t.popover).text_size(13)
    .child(h_flex().items_center().child(div().flex_1().text_size(15).font_semibold().text_color(t.foreground).child(title)).child(div().text_size(11).text_color(t.dim).child("Esc")))
    .child(h_flex().h(36).flex_none().px(10).gap(8).items_center().rounded(9).border_1().border_color(t.accent).bg(t.background)
      .child(svg("mods/workspace-chrome/search.svg").size(15).text_color(t.dim))
      .child(Input.new(view.pkInput).flex_1().h_full().text_size(12.8).text_color(t.foreground)))
    .child(v_flex().id("pk-list").flex_1().min_h(0).overflow_y_scrollbar().track_scroll(view.pkScroll)
      .children(list_.length ? list_.map(rowView) : [div().px(14).py(8).text_size(12.5).text_color(t.dim).child(loading ? "Loading…" : pk.error ? `Couldn't load: ${pk.error}` : pk.filter ? "Nothing matches." : EMPTY[pk.mode])]));
}
