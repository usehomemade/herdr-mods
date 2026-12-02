// TASK-10: "Add to Herdr". A VM or sandbox becomes a Herdr machine through the same CLI the panel uses
// (hc machine add --via '<cli> ssh <vm> --org <team> --project <project> --no-input --' --name <vm>), so agents
// started in its Herdr spaces show their status in Agents. No --temp: Herdr's Spaces hides those.
//
// This file remembers which machines this mod added (by name, with hc's id and the --via line) and touches only
// those. A machine is removed in three cases and no other: the person picks "Remove from Herdr", or its VM or
// sandbox has left the list and the CLI then answers not_found for it. Removing a machine only makes Herdr forget
// it (hc machine rm); its terminals keep running in the VM. Nothing here deletes a VM or a sandbox.
//
// Sleep: Herdr's own Spaces says "unreachable" for a sleeping VM, so the panel row, the status bar and a toast say
// "asleep" instead, with a Wake button. Opening a sleeping VM's space does not wake it. After a wake hc can wait
// about 25 s before it tries again, so the panel nudges it (hc machine login under a pseudo terminal).

import { div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { hc, exec, machines, spaces, focused, shared, setShared, notify, run, window, checking } from "herdr";
import { homemade } from "./cli.js";
import { list } from "./store.js";
import { findRow, stateKind } from "./rows.js";
import { enqueue, pending } from "./actions.js";

const KEY = "homemade.herdr"; // machine name -> { name, id, via, key, kind, slug, org, project, at }
const SAFE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const SLOW_MS = 5000; // how often hc machine ls is read while this mod has machines
const NUDGE_MS = 15000; // at most one reconnect nudge per machine this often
const GONE_MS = 30000; // at most one "is it really gone?" check per machine this often

/** The machines this mod added, by name. */
export const added = () => shared(KEY) ?? {};
const save = (m) => setShared(KEY, m);
/** The entry for a row, or null. */
export const entryFor = (row) => Object.values(added()).find((e) => e.key === row.key) ?? null;

// Module state, shared by the panel and the status bar copies.
let hcMachines = null; // last hc machine ls: name -> { id, state, target, via }
let readAt = 0;
let reading = false;
const busy = new Set(); // machine names with an add, remove or check in flight
const nudgedAt = new Map();
const checkedAt = new Map();
const wantAdd = new Map(); // row key -> { settings, until }: "Add to Herdr" on an asleep VM, added once it runs (gives up after 5 min)
const toldAsleep = new Set(); // "<name>@<asleepAt>": the asleep toast shows once per sleep

const asleep = (row) => row?.kind === "vm" && ["asleep", "deep"].includes(stateKind(row.state));
const machineName = (row) => row.name;

/** The --via line: the mod's own CLI, then ssh with the row's team and project. Null when a part is not a plain slug. */
export function viaLine(row, settings) {
  const parts = row.kind === "vm"
    ? [settings.cli, "ssh", row.slug, "--org", row.org, "--project", row.project]
    : [settings.cli, "ssh", row.slug, ...(row.org ? ["--org", row.org] : [])];
  const values = row.kind === "vm" ? [row.slug, row.org, row.project] : [row.slug, ...(row.org ? [row.org] : [])];
  if (!/^[A-Za-z0-9._~/-]+$/.test(settings.cli ?? "") || !values.every((p) => typeof p === "string" && SAFE.test(p))) return null;
  return [...parts, "--no-input", "--"].join(" ");
}

async function readMachines() {
  const r = await hc(["machine", "ls", "--json"]);
  if (r.code !== 0) return null;
  const out = {};
  for (const m of JSON.parse(r.stdout).machines ?? []) out[m.name] = m;
  hcMachines = out;
  readAt = Date.now();
  return out;
}

/** "connected", "connecting", "unreachable", "needs_login", or null when not in Herdr (or not read yet). */
export function herdrState(row) {
  const e = entryFor(row);
  if (!e) return null;
  const layout = machines().find((m) => m.name === e.name)?.layout;
  if (layout === "ready") return "connected";
  return hcMachines?.[e.name]?.state ?? "connecting";
}

/** The word on a running row that is in Herdr; null otherwise (the row keeps its own text). */
export function herdrNote(row) {
  if (stateKind(row.state) !== "running") return null;
  const s = herdrState(row);
  if (!s) return null;
  return s === "connected" ? "in Herdr" : s === "needs_login" ? "needs login" : "connecting…";
}

/** Menu entries: Add to Herdr, or Remove from Herdr once it is in. */
export function herdrMenuItems(row) {
  const kind = stateKind(row.state);
  if (entryFor(row)) return [{ id: "herdr-rm", label: "Remove from Herdr", icon: "server", sep: true }];
  const can = row.kind === "vm" ? ["running", "asleep", "deep"].includes(kind) : kind === "running";
  return [{ id: "herdr-add", label: "Add to Herdr", icon: "server", sep: true, disabled: !can || busy.has(machineName(row)) }];
}

/** The menu's choice. True when it was ours. */
export function herdrChoose(id, row, settings) {
  if (id === "herdr-add") { addToHerdr(row, settings); return true; }
  if (id === "herdr-rm") { const e = entryFor(row); if (e) removeMachine(e, "person"); return true; }
  return false;
}

/** Adds the row as a Herdr machine and opens a space on it. An asleep VM wakes first. */
export function addToHerdr(row, settings) {
  if (entryFor(row)) { openSpace(entryFor(row).name, row); return; }
  if (asleep(row)) {
    wantAdd.set(row.key, { settings, until: Date.now() + 300000 });
    notify({ title: `Waking ${row.name}`, body: "It joins Herdr once it runs.", level: "info", timeout: 3000 });
    enqueue("wake", row.key);
    return;
  }
  doAdd(row, settings).catch((e) => notify({ title: `Couldn't add ${row.name} to Herdr`, body: String(e?.message ?? e), level: "error" }));
}

async function doAdd(row, settings) {
  const name = machineName(row);
  const via = viaLine(row, settings);
  if (!via || !SAFE.test(name)) { notify({ title: `Couldn't add ${row.name} to Herdr`, body: "Its name or team has characters Herdr's machine line can't carry.", level: "error" }); return; }
  if (busy.has(name)) return;
  busy.add(name);
  try {
    const now = await readMachines();
    if (now?.[name]) { notify({ title: `Herdr already has a machine named ${name}`, body: "Rename or remove that one in Herdr's settings first. This panel leaves it alone.", level: "error" }); return; }
    const r = await hc(["machine", "add", "--json", "--via", via, "--name", name]);
    let body = null;
    try { body = JSON.parse(r.stdout); } catch { /* the error text below */ }
    if (r.code !== 0 || !body?.id) { notify({ title: `Couldn't add ${row.name} to Herdr`, body: (body?.error?.message ?? r.stderr ?? r.stdout ?? "hc machine add failed").trim().split("\n")[0], level: "error" }); return; }
    save({ ...added(), [name]: { name, id: body.id, via, key: row.key, kind: row.kind, slug: row.slug, org: row.org, project: row.project, at: Date.now() } });
    await readMachines();
    notify({ title: `${row.name} is in Herdr`, body: "Agents you start in its space show their status in Agents.", level: "success", timeout: 4000 });
    await openSpace(name, row);
  } finally { busy.delete(name); }
}

// Shows the machine's first space, or makes one named after the VM once Herdr has read the machine's layout.
async function openSpace(name, row) {
  for (let i = 0; i < 40; i++) {
    const there = spaces().find((s) => s.machine === name);
    if (there) { run("space.select", { id: there.id }); return; }
    if (machines().find((m) => m.name === name)?.layout === "ready") { run("space.new", { machine: name, name: row.name }); break; }
    await exec("sleep", ["0.25"]);
  }
  // space.new can lose its name while the machine's layout is still settling: name it once it shows.
  for (let i = 0; i < 20; i++) {
    const made = spaces().find((s) => s.machine === name);
    if (made) { if (!made.named) run("space.rename", { id: made.id, name: row.name }); return; }
    await exec("sleep", ["0.25"]);
  }
}

// The only call to hc machine rm. It runs only for a machine this mod added, and only while hc still lists that
// name with the same id and --via line; anything else just drops the entry.
async function removeMachine(e, why) {
  if (busy.has(e.name)) return;
  busy.add(e.name);
  try {
    const now = await readMachines();
    if (!now) return; // hc did not answer: keep the entry, try again later
    const m = now[e.name];
    const ours = m && m.id === e.id && m.target === e.via;
    const rest = { ...added() };
    if (ours) {
      const r = await hc(["machine", "rm", "--json", e.name]);
      if (r.code !== 0) { notify({ title: `Couldn't remove ${e.name} from Herdr`, body: (r.stderr || r.stdout || "hc machine rm failed").trim().split("\n")[0], level: "error" }); return; }
    }
    delete rest[e.name];
    save(rest);
    await readMachines();
    if (ours && why === "gone") notify({ title: `${e.name} left Herdr`, body: e.kind === "sb" ? "The sandbox ended." : "The VM was deleted.", level: "info", timeout: 4000 });
  } finally { busy.delete(e.name); }
}

// Is it really gone? The list can miss a row for other reasons (another team picked with homemade use), so ask for it by name.
async function checkGone(e, settings) {
  if (busy.has(e.name) || Date.now() - (checkedAt.get(e.name) ?? 0) < GONE_MS) return;
  checkedAt.set(e.name, Date.now());
  const scope = e.kind === "vm" ? ["--org", e.org, "--project", e.project] : e.org ? ["--org", e.org] : [];
  const r = await homemade([e.kind === "vm" ? "vm" : "sandbox", "get", e.slug, ...scope], settings);
  if (!r.ok && r.error.code === "not_found") await removeMachine(e, "gone");
}

// Reconnect now instead of waiting out hc's backoff. hc machine login needs a terminal, so it runs under script(1).
async function nudge(name) {
  if (!SAFE.test(name) || Date.now() - (nudgedAt.get(name) ?? 0) < NUDGE_MS) return;
  nudgedAt.set(name, Date.now());
  const p = window()?.platform;
  if (p === "windows") return;
  const args = p === "linux" ? ["-qec", `hc machine login ${name}`, "/dev/null"] : ["-q", "/dev/null", "hc", "machine", "login", name];
  await exec("script", args, { timeout: 20000 }).catch(() => {});
  await readMachines();
}

/** The focused space's VM when it lives on a machine this mod added and that VM is asleep: { row, name }, else null. */
export function asleepHere() {
  try {
    const f = focused();
    const s = spaces().find((x) => x.id === f?.space) ?? spaces().find((x) => x.active);
    const e = s?.machine ? added()[s.machine] : null;
    const row = e ? findRow(list(), e.key) : null;
    return asleep(row) ? { row, name: e.name } : null;
  } catch { return null; }
}

/** Called every second by the panel and the status bar. Reads hc at most every few seconds, and only while this mod has machines. */
export function syncHerdr(cx, settings) {
  if (checking()) return;
  const l = list();
  // An "Add to Herdr" that waited for a wake.
  for (const [key, w] of wantAdd) {
    const row = findRow(l, key);
    if (!row || Date.now() > w.until || ["failed", "other"].includes(stateKind(row.state))) { wantAdd.delete(key); continue; }
    if (stateKind(row.state) === "running" && !pending.has(key)) { wantAdd.delete(key); cx.spawn(async (cx) => { await doAdd(row, w.settings).catch(() => {}); cx.notify(); }); }
  }
  const mine = Object.values(added());
  if (!mine.length) return;
  // Asleep: say so once per sleep when the person looks at its space.
  const here = asleepHere();
  if (here) {
    const tag = `${here.name}@${here.row.raw?.asleepAt ?? ""}`;
    if (!toldAsleep.has(tag)) {
      toldAsleep.add(tag);
      notify({ title: `${here.row.name} is asleep`, body: "Its terminals come back when it wakes. Click to wake it.", level: "info", timeout: 8000, action: { name: `homemade.wake:${here.row.key}` } });
    }
  }
  if (reading || Date.now() - readAt < SLOW_MS) return;
  reading = true;
  cx.spawn(async (cx) => {
    try {
      const now = await readMachines();
      if (!now) return;
      const cur = list();
      for (const e of Object.values(added())) {
        if (busy.has(e.name)) continue;
        if (!now[e.name] || now[e.name].id !== e.id) { const rest = { ...added() }; delete rest[e.name]; save(rest); continue; } // removed or replaced in Herdr itself
        const row = findRow(cur, e.key);
        if (!row) { if (cur.loaded && !cur.error) await checkGone(e, settings); continue; }
        if (stateKind(row.state) === "running" && !pending.has(row.key) && ["unreachable", "connecting"].includes(now[e.name].state)) await nudge(e.name);
      }
    } catch { /* hc missing or a bad answer: try again next time */ }
    finally { reading = false; cx.notify(); }
  });
}

/** The status bar while the shown space is on a sleeping VM: its name, "asleep", and Wake. */
export function asleepBar(t, a) {
  const waking = pending.get(a.row.key) === "waking";
  return h_flex().size_full().px(14).gap(8).items_center().bg(t.chrome).border_t(1).border_color(t.border).text_size(11.8).text_color(t.muted)
    .child(div().size(7).rounded(4).flex_none().bg(t.dim))
    .child(div().flex_1().min_w(0).truncate().child(waking ? `Waking ${a.row.name}…` : `${a.row.name} is asleep`))
    .when(!waking, (el) => el.child(div().id("hm-wake-here").flex_none().px(8).py(1).rounded(5).cursor_pointer().bg(t.raised).text_color(t.foreground).font_medium()
      .hover((s) => s.bg(t.hover)).on_click(() => enqueue("wake", a.row.key)).child("Wake")));
}
