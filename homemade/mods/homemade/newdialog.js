// The New VM and New sandbox dialogs. Both are the same panel mod opened as a dialog with props { newVm } or { newSandbox }.
// The dialog only collects choices and puts a job on the queue (creating.js); the panel runs it, so the dialog can close at once.

import { div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { props, shared, openOverlay, closeOverlay, checking } from "herdr";
import { homemade, settingsFrom } from "./cli.js";
import { enqueueCreate } from "./creating.js";

// Sizes as the platform defines them (packages/pricing in the homemade repo): vCPU, RAM, disk.
const SIZES = [
  { id: "nano", text: "0.5 vCPU, 1 GB RAM, 10 GB disk" },
  { id: "tiny", text: "2 vCPU, 4 GB RAM, 20 GB disk" },
  { id: "small", text: "4 vCPU, 8 GB RAM, 30 GB disk" },
  { id: "medium", text: "8 vCPU, 16 GB RAM, 60 GB disk" },
  { id: "large", text: "16 vCPU, 32 GB RAM, 100 GB disk" },
];
const REGIONS = [{ id: null, label: "Auto" }, { id: "eu", label: "EU" }, { id: "us", label: "US" }];
const LIFETIMES = [{ min: 60, label: "1 hour" }, { min: 240, label: "4 hours" }, { min: 480, label: "8 hours" }, { min: 1440, label: "24 hours" }];
const AFTER = [{ id: "ssh", label: "Open SSH" }, { id: "details", label: "Open the VM pane" }, { id: "none", label: "Nothing" }];

const WIDTH = 500;
export function openNewVm(settings) {
  openOverlay({ mod: "homemade", kind: "dialog", width: WIDTH, height: 392, props: { newVm: true, settings } });
}
export function openNewSandbox(settings) {
  openOverlay({ mod: "homemade", kind: "dialog", width: WIDTH, height: 316, props: { newSandbox: true, settings } });
}

/** init() of the dialog's copy. */
export function initNew(view, cx, p) {
  view.settings = settingsFrom(shared, props);
  const vm = Boolean(p.newVm);
  // project: a project slug (VM) or id (sandbox); null means the CLI default (VM) or the plain base image (sandbox).
  view.nw = { vm, projects: [], loaded: false, error: null, project: null, name: "", branch: "", size: null, region: null, ttl: 60, after: "none", sent: false };
  view.handle = cx.focus_handle();
  const makeInput = (placeholder, key) => {
    const input = InputState.new({ placeholder });
    const flag = `${key}Focused`;
    view.nw[flag] = false;
    input.on("change", (_e, cx) => { view.nw[key] = input.value(); cx.notify(); });
    input.on("submit", (_e, cx) => submit(view, cx));
    input.on("focus", (_e, cx) => { view.nw[flag] = true; cx.notify(); });
    input.on("blur", (_e, cx) => { view.nw[flag] = false; cx.notify(); });
    return input;
  };
  if (vm) {
    view.nameInput = makeInput("Optional, we pick one", "name");
    view.branchInput = makeInput("The project's default branch", "branch");
    view.nw.nameFocused = true;
    view.nameInput.focus();
    cx.timer.after(600, () => view.nameInput.focus());
  } else {
    view.handle.focus();
  }
  if (checking()) return;
  cx.spawn(async (cx) => {
    const r = await homemade(["project", "list"], view.settings, { scope: ["org"] });
    if (r.ok) view.nw.projects = (r.data?.projects ?? []).filter((x) => x.status !== "deleted");
    else view.nw.error = r.error.message;
    view.nw.loaded = true;
    cx.notify();
  });
}

function close() { closeOverlay(props().overlay); }

// The job for the choices made: the same one whether it comes from the dialog's button, Enter or a test hook.
function jobFrom(n) {
  const name = n.name.trim();
  const branch = n.branch.trim();
  const flags = [...(n.size ? ["--size", n.size] : []), ...(n.region ? ["--region", n.region] : [])];
  if (n.vm) return { kind: "vm", after: n.after, argv: ["vm", "create", ...(n.project ? ["--project", n.project] : []), ...(name ? ["--name", name] : []), ...(branch ? ["--branch", branch] : []), ...flags] };
  return { kind: "sb", after: "none", argv: ["sandbox", "create", ...(n.project ? ["--project-id", n.project] : []), "--ttl-minutes", String(n.ttl), ...flags] };
}

/** Test hook (pane props { test: { create: { vm, name, ... } } }): queues what the dialog would, without the dialog. */
export function testCreate(c) {
  enqueueCreate(jobFrom({ vm: true, project: null, name: "", branch: "", size: null, region: null, ttl: 60, after: "none", ...c }));
}

/** Enter (or the button): queue the create and close. Nothing here can reach a delete. */
function submit(view, cx) {
  const n = view.nw;
  if (n.sent) return;
  n.sent = true;
  enqueueCreate(jobFrom(n));
  close();
}

function chip(t, id, label, on, onClick) {
  return div().id(id).h(26).px(10).flex().items_center().rounded(7).border_1().cursor_pointer().text_size(12)
    .border_color(on ? t.accent : t.input).bg(on ? t.selected : t.raised).text_color(on ? t.foreground : t.muted)
    .hover((s) => s.bg(on ? t.selected : t.hover)).on_click((_e, cx) => { onClick(); cx.notify(); }).child(label);
}

const row = (t, label, content, top = 0) => h_flex().gap(12).items_start().child(div().w(100).flex_none().h(top || 26).flex().items_center().text_color(t.dim).child(label)).child(content);
const chips = (items) => h_flex().flex_1().min_w(0).flex_wrap().gap(6).children(items);

function field(t, input, focused) {
  return div().flex_1().min_w(0).child(Input.new(input).h(32).px(10).rounded(8).border_1().border_color(focused ? t.accent : t.input).bg(t.background).text_size(12.8).text_color(t.foreground));
}

function button(t, id, label, primary, onClick) {
  return h_flex().id(id).h(32).px(14).items_center().rounded(8).border_1().border_color(primary ? t.solid : t.input)
    .bg(primary ? t.solid : t.raised).text_color(primary ? t.solid_foreground : t.foreground).text_size(12.5).font_medium()
    .cursor_pointer().hover((s) => s.opacity(0.88)).on_click(onClick).child(label);
}

/** render() of the dialog's copy. */
export function newDialog(view, t) {
  const n = view.nw;
  const vm = n.vm;
  const pick = (id, label, v) => chip(t, id, label, n.project === v, () => { n.project = v; });
  const projects = n.loaded
    ? [pick("nw-p-default", "Default", null), ...n.projects.map((x) => pick(`nw-p-${x.id}`, x.name ?? x.slug, vm ? x.slug : x.id))]
    : [div().h(26).flex().items_center().text_color(t.dim).child("Loading…")];
  const size = SIZES.find((s) => s.id === n.size);
  const body = v_flex().gap(10)
    .child(row(t, vm ? "Project" : "Start from", div().id("nw-projects").flex_1().min_w(0).max_h(58).overflow_y_scrollbar().child(chips(projects))))
    .when(vm, (el) => el
      .child(row(t, "Name", field(t, view.nameInput, n.nameFocused), 32))
      .child(row(t, "Branch", field(t, view.branchInput, n.branchFocused), 32)))
    .when(!vm, (el) => el.child(row(t, "Lifetime", chips(LIFETIMES.map((x) => chip(t, `nw-ttl-${x.min}`, x.label, n.ttl === x.min, () => { n.ttl = x.min; }))))))
    .child(row(t, "Size", v_flex().flex_1().min_w(0).gap(5)
      .child(chips([chip(t, "nw-s-auto", "Auto", n.size === null, () => { n.size = null; }), ...SIZES.map((s) => chip(t, `nw-s-${s.id}`, s.id, n.size === s.id, () => { n.size = s.id; }))]))
      .child(div().h(16).text_size(11.5).text_color(t.dim).child(size ? size.text : "Homemade picks the size"))))
    .child(row(t, "Region", chips(REGIONS.map((x) => chip(t, `nw-r-${x.id ?? "auto"}`, x.label, n.region === x.id, () => { n.region = x.id; })))))
    .when(vm, (el) => el.child(row(t, "When it's ready", chips(AFTER.map((x) => chip(t, `nw-a-${x.id}`, x.label, n.after === x.id, () => { n.after = x.id; }))))));
  return v_flex().id("hm-new").track_focus(view.handle)
    .on_key_down((e, cx) => {
      if (e.key === "escape") close();
      else if (e.key === "tab" && vm) { (n.nameFocused ? view.branchInput : view.nameInput).focus(); }
      else if (e.key === "enter" && !vm) submit(view, cx);
      else return;
      cx.stop_propagation();
    })
    .size_full().min_h(0).p(18).gap(14).rounded(8).bg(t.popover).text_size(12.8)
    .child(h_flex().items_center().child(div().flex_1().text_size(15).font_semibold().text_color(t.foreground).child(vm ? "New VM" : "New sandbox")).child(div().text_size(11).text_color(t.dim).child("Esc")))
    .child(body)
    .when(Boolean(n.error), (el) => el.child(div().text_size(11.5).text_color(t.dim).child(`Couldn't load your projects: ${n.error}`)))
    .child(div().flex_1())
    .child(h_flex().justify_end().gap(8)
      .child(button(t, "nw-cancel", "Cancel", false, close))
      .child(button(t, "nw-create", vm ? "Create VM" : "Create sandbox", true, (_e, cx) => submit(view, cx))));
}
