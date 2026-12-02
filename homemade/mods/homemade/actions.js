// What a row can do. The menu, the hover buttons, the keys and the details dialog all ask this file,
// so they offer the same things. Commands that call the Homemade CLI go through a small queue in
// shared state: the panel (which lives as long as the layout) runs them, so closing a menu never
// cancels one half way.

import { run, hc, exec, notify, terminals, shared, setShared, focused, spaces } from "herdr";
import { homemade } from "./cli.js";
import { poll, list } from "./store.js";
import { findRow, previews, stateKind } from "./rows.js";
import { EXTEND_CHOICES, validExtend } from "./expiry.js";
import { intendDelete } from "./ended.js";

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

/** Herdr terminals connected to this row: the ones carrying the label homemade.vm=<id> (SSH tabs and splits opened by this mod). */
export function connectedTerminals(row) {
  return terminals().filter((t) => t.state === "live" && t.labels?.["homemade.vm"] === row.id);
}
export const connected = (row) => connectedTerminals(row).length;

const stub = (what) => notify({ title: what, body: "This comes in a later step.", level: "info" });

const isAsleep = (row) => row.kind === "vm" && ["asleep", "deep"].includes(stateKind(row.state));
const hex32 = () => Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
const local = (id) => String(id).split("/").pop();

/** The space and tab the person is in now (ids local to this computer), or null on a remote machine or without a window. */
function here() {
  try {
    const f = focused();
    const all = spaces() ?? [];
    const space = (f?.space ? all.find((s) => s.id === f.space) : null) ?? all.find((s) => s.active);
    if (!space || space.machine) return null;
    const tab = f?.tab ?? space.tabs?.find((t) => t.active)?.id;
    return tab ? { space: local(space.id), tab: local(tab) } : null;
  } catch { return null; } // no window context (a popup copy): the plain Herdr command then
}

// The terminal runs this through `bash -c` (args: vm name, then the ssh command). After a deep-sleep wake the ssh-proxy answers
// "503 Service Unavailable" for a while and ssh exits 255: retry for up to 60 s while the error says 503. Any other failure,
// or a 503 that lasts, stays on screen until Enter, so the tab never closes before the error can be read.
const SSH_SCRIPT = `vm=$1; shift
end=$(( $(date +%s) + 60 )); err=$(mktemp); told=
while :; do
  start=$(date +%s)
  "$@" 2> >(tee "$err" >&2); code=$?
  sleep 0.3
  [ "$code" -eq 0 ] && { unlink "$err"; exit 0; }
  if [ "$code" -eq 255 ] && grep -q "503 Service Unavailable" "$err" && [ "$(date +%s)" -lt "$end" ]; then
    [ -z "$told" ] && printf 'Waiting for SSH on %s…\\n' "$vm"; told=1
    sleep 3; continue
  fi
  break
done
unlink "$err"
if [ "$code" -eq 255 ] || [ $(( $(date +%s) - start )) -lt 5 ]; then
  printf '\\nSSH to %s failed (exit %s). Press Enter to close.\\n' "$vm" "$code"; read -r _
fi
exit "$code"`;
export const sshCommand = (row, argv) => ["bash", "-c", SSH_SCRIPT, "homemade-ssh", row.name, ...argv];

// A Herdr terminal that runs `homemade ssh`, started the way Herdr's own docs show (herdr-app --skill): `hc run --keep` with the
// labels herdr.space and herdr.tab, so it shows in that space like any terminal and survives a Herdr restart. An unknown tab id
// makes a new tab; the focused tab's id adds a pane beside the focused one. homemade.vm ties the terminal to the VM.
async function openTerminal(row, settings, mode, at) {
  const target = at ?? here();
  const argv = sshCommand(row, cliArgv(settings, ["ssh", row.slug, ...scopeFlags(row, settings)]));
  if (!target) { // a remote machine or no window: the plain Herdr command
    run(mode === "split" ? "terminal.open" : "tab.new", { name: row.name, argv, ...(mode === "split" ? { place: "right" } : {}) });
    return;
  }
  const tab = mode === "split" ? target.tab : `tb${hex32()}`;
  const r = await hc(["run", "--bg", "--keep", "--label", `herdr.space=${target.space}`, "--label", `herdr.tab=${tab}`, "--label", `homemade.vm=${row.id}`, "--", ...argv]);
  if (r.code !== 0) { notify({ title: `Couldn't open ${row.name}`, body: (r.stderr || r.stdout || "hc run failed").trim().split("\n")[0], level: "error" }); return; }
  if (mode === "split") return;
  // Herdr makes the tab a moment after hc answers: name it, then show it.
  for (let i = 0; i < 20; i++) {
    const found = spaces().flatMap((s) => s.tabs).find((t) => local(t.id) === tab);
    if (found) { run("tab.rename", { id: found.id, name: row.name }); run("tab.select", { id: found.id }); return; }
    await exec("sleep", ["0.15"]);
  }
}

/** Click: SSH in a new tab. An asleep VM wakes first (the row shows "waking…"), then the tab opens. */
export function sshTab(row, settings, at) { ssh(row, settings, "tab", at); }
/** Cmd-click: SSH in a split beside the focused pane. */
export function sshSplit(row, settings, at) { ssh(row, settings, "split", at); }
// `at` ({ space, tab }) is a test hook: open there instead of where the person is.
function ssh(row, settings, mode, at) {
  const fail = (e) => notify({ title: `Couldn't open ${row.name}`, body: String(e?.message ?? e), level: "error" });
  try {
    if (!canSsh(row)) { notify({ title: `Can't open ${row.name}`, body: `It is ${row.state.replace("_", " ")}. SSH works on a running or sleeping VM.`, level: "info" }); return; }
    if (isAsleep(row)) { notify({ title: `Waking ${row.name}`, body: "The terminal opens once it runs.", level: "info", timeout: 3000 }); enqueue("wake-ssh", row.key, { mode, at: at ?? here() }); }
    else openTerminal(row, settings, mode, at ?? null).catch(fail);
  } catch (e) { fail(e); }
}
export function openUrl(url) { exec("open", [url]).catch(() => {}); }
export function newVm() { stub("New VM"); }
export function newSandbox() { stub("New sandbox"); }

/** Puts a CLI action on the queue; the panel runs it within a second. */
export function enqueue(kind, key, extra = {}) {
  setShared(QUEUE, [...(shared(QUEUE) ?? []), { id: `${Date.now()}-${nextId++}`, kind, key, ...extra }]);
}

const LABEL = { extend: "extend", sleep: "sleep", wake: "wake", "wake-ssh": "wake", delete: "delete", editor: "open in the editor" };
const PENDING = { extend: "extending", sleep: "sleeping", wake: "waking", "wake-ssh": "waking", delete: "deleting" };

// A delete runs only when the queue entry carries the name that was typed in the confirm dialog and it still matches the row.
function cliCall(a, row, settings) {
  const flags = scopeFlags(row, settings);
  if (a.kind === "sleep") return ["vm", "sleep", row.slug, ...flags];
  if (a.kind === "wake" || a.kind === "wake-ssh") return ["vm", "wake", row.slug, ...flags];
  if (a.kind === "editor") return ["open", row.slug, ...flags];
  // Extend sets the time from now. Only a sandbox, and only one of the offered lengths; anything else never runs.
  if (a.kind === "extend") return row.kind === "sb" && validExtend(a.minutes) ? ["sandbox", "extend", row.slug, "--ttl-minutes", String(a.minutes), ...flags] : null;
  if (a.kind !== "delete" || a.confirmed !== row.name) return null; // an unknown action, or a delete nobody confirmed, never runs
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
    if (!row) { notify({ title: "That VM is gone", body: "The list changed before the action could run.", level: "error" }); continue; }
    if (!cliCall(a, row, settings)) { notify({ title: "Homemade", body: a.kind === "delete" ? `Delete of ${row.name} was not confirmed, nothing was deleted.` : `Unknown action ${a.kind}`, level: "error" }); continue; }
    if (a.kind === "delete" && row.kind === "sb") intendDelete(row.id);
    const mark = PENDING[a.kind];
    if (mark) pending.set(a.key, mark);
    cx.notify();
    cx.spawn(async (cx) => {
      try {
      const r = await homemade(cliCall(a, row, settings), settings, { timeout: a.kind === "wake-ssh" ? 180000 : 60000 });
      pending.delete(a.key);
      if (!r.ok) notify({ title: `Couldn't ${LABEL[a.kind]} ${row.name}`, body: r.error.message, level: "error" });
      else if (a.kind === "wake-ssh") await openTerminal(row, settings, a.mode, a.at);
      else if (a.kind === "extend") notify({ title: `${row.name} extended`, body: r.data?.sandbox?.expiresAt ? `It now ends at ${new Date(r.data.sandbox.expiresAt).toTimeString().slice(0, 5)}.` : "The time was set from now.", level: "success", timeout: 3000 });
      } catch (e) { pending.delete(a.key); notify({ title: `Couldn't ${LABEL[a.kind]} ${row.name}`, body: String(e?.message ?? e), level: "error" }); }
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
  if (row.kind === "sb") out.push({ id: "extend", label: "Extend…", icon: "clock", hint: "E", sub: "extend", sep: true });
  out.push({ id: "delete", label: row.kind === "sb" ? "Delete now…" : "Delete…", icon: "trash", danger: true, sep: true });
  return out;
}

/** The page the E key opens on a sandbox: the lengths, then Delete now (which still asks for the name). */
export function extendItems() {
  return [
    ...EXTEND_CHOICES.map((c) => ({ id: `extend:${c.minutes}`, label: `Keep ${c.label}`, icon: "clock" })),
    { id: "delete", label: "Delete now…", icon: "trash", danger: true, sep: true },
  ];
}

/** The popup's height: it can't grow after it opens, so leave room for the longest page. */
export function menuHeight(row) {
  const items = menuItems(row);
  const page = Math.max(items.length, previews(row).length + 1, row.kind === "sb" ? extendItems().length + 1 : 0);
  return page * 31 + Math.max(items.filter((i) => i.sep).length, row.kind === "sb" ? 1 : 0) * 9 + 14;
}
