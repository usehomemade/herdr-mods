// Creating things and following them: the queue behind the New VM and New sandbox dialogs, the watcher that says when a
// new (or waking) VM is ready, and the toasts. Like actions.js, the panel (which lives as long as the layout) runs it, so
// closing a dialog never cancels a create half way. Nothing in this file deletes anything.

import { shared, setShared, notify } from "herdr";
import { homemade } from "./cli.js";
import { poll, list } from "./store.js";
import { findRow, previews, stateKind, host } from "./rows.js";
import { sshTab, openUrl, canSsh } from "./actions.js";

const QUEUE = "homemade.create";
const handled = new Set();
let nextId = 1;

/** What the panel is following: row key -> { after, label, at, url }. Shared by every copy (the module is loaded once). */
const watching = new Map();
const GIVE_UP_MS = 15 * 60000;

/**
 * Puts a job on the queue; the panel runs it within a second. Kinds:
 *   vm | sb   { argv: ["vm", "create", ...flags] | ["sandbox", "create", ...flags], after: "ssh" | "details" | "none" }
 *   use       { target: "team" | "team/project" }
 */
export function enqueueCreate(job) {
  setShared(QUEUE, [...(shared(QUEUE) ?? []), { id: `${Date.now()}-${nextId++}`, ...job }]);
}

/** Follow a row until it runs (or fails), then tell the person and do `after`. */
export function watchRow(key, w) {
  watching.set(key, { after: "none", at: Date.now(), ...w });
}

const idOf = (data) => data?.vm?.id ?? data?.sandbox?.id ?? data?.id ?? null;

/** Runs what is on the queue. Called every second by the panel copies; each job runs once. */
export function drainCreates(cx, settings) {
  const q = shared(QUEUE) ?? [];
  const fresh = q.filter((a) => !handled.has(a.id));
  if (!fresh.length) return;
  for (const a of fresh) handled.add(a.id);
  setShared(QUEUE, q.filter((a) => !handled.has(a.id)));
  for (const a of fresh) {
    if (a.kind === "use") useContext(cx, a, settings);
    else if ((a.kind === "vm" && a.argv?.[0] === "vm" && a.argv?.[1] === "create") || (a.kind === "sb" && a.argv?.[0] === "sandbox" && a.argv?.[1] === "create")) create(cx, a, settings);
    else notify({ title: "Homemade", body: `Unknown job ${a.kind}`, level: "error" }); // anything else never runs
  }
}

function create(cx, a, settings) {
  const what = a.kind === "vm" ? "VM" : "sandbox";
  cx.spawn(async (cx) => {
    try {
      const r = await homemade(a.argv, settings, { scope: a.kind === "vm" ? ["org", "project"] : ["org"], timeout: 60000 });
      if (!r.ok) { notify({ title: `Couldn't create the ${what}`, body: r.error.message, level: "error" }); return; }
      const id = idOf(r.data);
      if (id) watchRow(`${a.kind === "vm" ? "vm" : "sb"}:${id}`, { after: a.after ?? "none" });
    } catch (e) {
      notify({ title: `Couldn't create the ${what}`, body: String(e?.message ?? e), level: "error" });
    }
    poll(cx, settings, { force: true }); // the new row shows "starting" at once
    cx.notify();
  });
}

// `homemade use` changes the CLI's own default team and project (the same file the CLI reads everywhere).
function useContext(cx, a, settings) {
  if (typeof a.target !== "string" || !/^[\w.-]+(\/[\w.-]+)?$/.test(a.target)) { notify({ title: "Homemade", body: "That team or project name is not valid.", level: "error" }); return; }
  cx.spawn(async (cx) => {
    const r = await homemade(["use", a.target], settings);
    // `use` may print plain text instead of JSON: that is still a success.
    if (r.ok || r.error.code === "bad_json") notify({ title: `Now using ${a.target}`, level: "success", timeout: 3000 });
    else notify({ title: `Couldn't switch to ${a.target}`, body: r.error.message, level: "error" });
    poll(cx, settings, { force: true });
    cx.notify();
  });
}

/** Called every second: tells the person when something they started is ready or failed. */
export function watchCreated(settings, view) {
  if (!watching.size) return;
  const l = list();
  const now = Date.now();
  for (const [key, w] of [...watching]) {
    if (now - w.at > GIVE_UP_MS) { watching.delete(key); continue; }
    const row = findRow(l, key);
    if (!row) { if (now - w.at > 60000 && l.loaded && !l.error) watching.delete(key); continue; }
    const kind = stateKind(row.state);
    if (kind === "running") {
      watching.delete(key);
      ready(row, w, settings, view);
    } else if (kind === "failed") {
      watching.delete(key);
      notify({ title: `${row.name} failed to start`, body: "Click to show details.", level: "error", action: { name: `homemade.details:${row.key}` } });
    }
  }
}

function ready(row, w, settings, view) {
  if (w.after === "preview") { if (w.url) openUrl(w.url); return; }
  const first = previews(row)[0];
  const sshOk = canSsh(row);
  notify({
    title: `${row.name} is ready`,
    body: sshOk ? `Click to open SSH${first ? `. Preview: ${host(first.url)}` : ""}` : first ? `Preview: ${host(first.url)}` : "",
    level: "success",
    timeout: 8000,
    ...(sshOk ? { action: { name: `homemade.ssh:${row.key}` } } : {}),
  });
  if (w.after === "ssh" && sshOk) sshTab(row, settings);
  else if (w.after === "details") view?.openVm?.(row); // the VM pane (TASK-6); sandboxes get the details dialog
}
