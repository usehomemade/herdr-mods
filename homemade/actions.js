// What a row can do. The menu, the hover buttons, the keys and the details dialog all ask this file,
// so they offer the same things. Commands that call the Homemade CLI go through a small queue in
// shared state: the panel (which lives as long as the layout) runs them, so closing a menu never
// cancels one half way.

import { run, exec, notify, terminals, shared, setShared } from "herdr";
import { homemade } from "./cli.js";
import { poll, list } from "./store.js";
import { findRow, previews, stateKind } from "./rows.js";

const QUEUE = "homemade.queue";

/** Rows with an action in flight: key -> "sleeping" | "waking" | "deleting". Shared by every copy. */
export const pending = new Map();

const handled = new Set();
let nextId = 1;

// The CLI call that opens a row's terminal: `homemade ssh <vm>`, with hidden test settings applied.
export function cliArgv(settings, args) {
  const env = Object.entries(settings.env ?? {}).map(([k, v]) => `${k}=${v}`);
  return [...(env.length ? ["env", ...env] : []), settings.cli, ...args];
}
const scopeFlags = (row, settings) => { const org = row.org ?? settings?.org; return [...(org ? ["--org", org] : []), ...(row.project && row.kind === "vm" ? ["--project", row.project] : [])]; };

/** `homemade ssh` takes a VM name or a sandbox id; an asleep VM wakes first. */
export const canSsh = (row) => (row.kind === "vm" ? ["running", "asleep", "deep"] : ["running"]).includes(stateKind(row.state));
export const canOpen = (row) => row.kind === "vm" && ["running", "asleep", "deep"].includes(stateKind(row.state));

/** Herdr terminals that run `homemade ssh` into this row. */
export function connected(row) {
  const needle = `ssh ${row.slug}`;
  return terminals().filter((t) => t.state === "live" && Array.isArray(t.argv) && t.argv.join(" ").replace(/'/g, "").includes(needle)).length;
}

const stub = (what) => notify({ title: what, body: "This comes in a later step.", level: "info" });

const quote = (argv) => argv.map((s) => `'${String(s).replace(/'/g, "'\\''")}'`).join(" ");

// The terminal's command. An asleep VM answers `ssh` with 503, so it wakes first (`vm wake` waits until it runs).
function sshArgv(row, settings) {
  const flags = scopeFlags(row, settings);
  const ssh = cliArgv(settings, ["ssh", row.slug, ...flags]);
  if (row.kind !== "vm" || !["asleep", "deep"].includes(stateKind(row.state))) return ssh;
  return ["sh", "-c", `${quote(cliArgv(settings, ["vm", "wake", row.slug, ...flags, "--no-input"]))} && exec ${quote(ssh)}`];
}

export function sshTab(row, settings) {
  if (!canSsh(row)) return;
  run("tab.new", { name: row.name, argv: sshArgv(row, settings) });
}
export function sshSplit(row, settings) {
  if (!canSsh(row)) return;
  run("terminal.open", { name: row.name, place: "right", argv: sshArgv(row, settings) });
}
export function openUrl(url) { exec("open", [url]).catch(() => {}); }
export function newVm() { stub("New VM"); }
export function newSandbox() { stub("New sandbox"); }

/** Puts a CLI action on the queue; the panel runs it within a second. */
export function enqueue(kind, key) {
  setShared(QUEUE, [...(shared(QUEUE) ?? []), { id: `${Date.now()}-${nextId++}`, kind, key }]);
}

const LABEL = { sleep: "sleep", wake: "wake", delete: "delete", editor: "open in the editor" };
const PENDING = { sleep: "sleeping", wake: "waking", delete: "deleting" };

function cliCall(a, row, settings) {
  const flags = scopeFlags(row, settings);
  if (a.kind === "sleep") return ["vm", "sleep", row.slug, ...flags];
  if (a.kind === "wake") return ["vm", "wake", row.slug, ...flags];
  if (a.kind === "editor") return ["open", row.slug, ...flags];
  return row.kind === "vm" ? ["vm", "delete", row.slug, "--yes", ...flags] : ["sandbox", "delete", row.slug, "--yes", ...flags];
}

/** Runs what is on the queue. Called every second by the panel (and the status bar); each action runs once. */
export function drain(cx, settings) {
  const q = shared(QUEUE) ?? [];
  const fresh = q.filter((a) => !handled.has(a.id));
  if (!fresh.length) return;
  for (const a of fresh) handled.add(a.id);
  setShared(QUEUE, q.filter((a) => !handled.has(a.id)));
  for (const a of fresh) {
    const row = findRow(list(), a.key);
    if (!row) continue;
    const mark = PENDING[a.kind];
    if (mark) pending.set(a.key, mark);
    cx.notify();
    cx.spawn(async (cx) => {
      const r = await homemade(cliCall(a, row, settings), settings, { timeout: 60000 });
      pending.delete(a.key);
      if (!r.ok) notify({ title: `Couldn't ${LABEL[a.kind]} ${row.name}`, body: r.error.message, level: "error" });
      poll(cx, settings, { force: true });
      cx.notify();
    });
  }
}

// ---- the menu ----

/** Menu entries for a row: { id, label, icon, hint?, danger?, disabled?, sep?, sub? }. */
export function menuItems(row) {
  const kind = stateKind(row.state);
  const ports = previews(row);
  const up = kind === "running";
  const out = [];
  out.push({ id: "ssh-tab", label: "SSH in a new tab", icon: "terminal", hint: "↵", disabled: !canSsh(row) });
  out.push({ id: "ssh-split", label: "SSH in a split", icon: "panel-right", hint: "⌘↵", disabled: !canSsh(row) });
  out.push({ id: "details", label: "Show details", icon: "info", hint: "Space" });
  if (row.kind === "vm") out.push({ id: "editor", label: "Open in editor", icon: "code", disabled: !canOpen(row) });
  if (ports.length) {
    out.push({ id: "preview", label: "Open preview", icon: "external", sub: ports.length > 1 ? "open" : null, disabled: !up && kind !== "asleep" && kind !== "deep" });
    out.push({ id: "copy-link", label: "Copy preview link", icon: "link", sub: ports.length > 1 ? "copy" : null });
  }
  if (row.kind === "vm") {
    if (up) out.push({ id: "sleep", label: "Sleep", icon: "moon", sep: true });
    else if (kind === "asleep" || kind === "deep") out.push({ id: "wake", label: "Wake", icon: "power", sep: true });
  }
  out.push({ id: "delete", label: "Delete…", icon: "trash", danger: true, hint: "⌫", sep: true });
  return out;
}

/** The popup's height: it can't grow after it opens, so leave room for the longest page. */
export function menuHeight(row) {
  const items = menuItems(row);
  const page = Math.max(items.length, previews(row).length + 1);
  return page * 31 + items.filter((i) => i.sep).length * 9 + 14;
}
