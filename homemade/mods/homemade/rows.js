// What the panel shows, worked out from the shared list: rows, groups, the words on the right.
// No Herdr calls here, so the status bar and the menus read the same thing.

import { TRANSITIONAL } from "./store.js";

const pad = (n) => String(n).padStart(2, "0");
export const clock = (ms) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

/** "38m left", "2h left", "ending". */
export const timeLeft = (iso, now) => {
  const m = Math.ceil((Date.parse(iso) - now) / 60000);
  return m <= 0 ? "ending" : m >= 60 ? `${Math.floor(m / 60)}h left` : `${m}m left`;
};

/** The state as one of: running, starting, asleep, deep, failed, other. */
export function stateKind(state) {
  if (state === "running") return "running";
  if (state === "failed") return "failed";
  if (state === "asleep") return "asleep";
  if (state === "deep_sleeping" || state === "deep_asleep") return "deep";
  if (TRANSITIONAL.has(state)) return "starting";
  return "other";
}

export const STATE_TEXT = { starting: "starting", asleep: "asleep", deep: "deep sleep", failed: "failed" };

/** One row per VM and sandbox: { key, kind, id, name, slug, org, project, state, urls, expiresAt, raw }. */
export function toRow(kind, r) {
  const urls = r.urls && typeof r.urls === "object" ? r.urls : {};
  if (kind === "vm") return { key: `vm:${r.id}`, kind, id: r.id, name: r.name ?? r.slug, slug: r.slug ?? r.name, org: r.orgSlug ?? null, project: r.projectSlug ?? null, projectName: r.projectName ?? r.projectSlug ?? "Other", state: r.state, urls, expiresAt: null, raw: r };
  return { key: `sb:${r.id}`, kind, id: r.id, name: `sbx-${r.id.slice(0, 6)}`, slug: r.id, org: null, project: r.projectSlug ?? null, projectName: r.projectName ?? null, state: r.state, urls, expiresAt: r.expiresAt ?? null, raw: r };
}

export const findRow = (l, key) => [...l.vms.map((v) => toRow("vm", v)), ...l.sandboxes.map((s) => toRow("sb", s))].find((r) => r.key === key) ?? null;

/** Groups for the panel: VMs by team and project, then Sandboxes. The list may hold several teams (HM-1630): name the team only then. */
export function groups(l) {
  const vms = l.vms.map((v) => toRow("vm", v));
  const orgs = new Set(vms.map((r) => r.org));
  const by = new Map();
  for (const r of vms) {
    const k = `${r.org}/${r.project}`;
    if (!by.has(k)) by.set(k, { id: k, title: orgs.size > 1 ? `${r.projectName} · ${r.org}` : r.projectName, rows: [] });
    by.get(k).rows.push(r);
  }
  const out = [...by.values()];
  if (l.sandboxes.length) out.push({ id: "sandboxes", title: "Sandboxes", rows: l.sandboxes.map((s) => toRow("sb", s)) });
  return out;
}

/** The single team of the list, for the header, or null when there are several. */
export function teamOf(l) {
  const orgs = new Set(l.vms.map((v) => v.orgSlug).filter(Boolean));
  return orgs.size === 1 ? [...orgs][0] : null;
}

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const countsText = (l) => `${plural(l.vms.length, "VM")}, ${plural(l.sandboxes.length, "sandbox", "sandboxes")}`;

/** Preview links by port, lowest port first: [{ port, url }]. */
export const previews = (row) => Object.entries(row.urls).map(([port, url]) => ({ port, url })).sort((a, b) => Number(a.port) - Number(b.port));
export const host = (url) => url.replace(/^https?:\/\//, "");
