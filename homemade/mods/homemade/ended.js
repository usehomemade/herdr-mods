// Ended sandboxes (TASK-8): a sandbox that leaves the list stays one minute as an "ended" row with its reason.
// The list read by store.js calls noteList() when a new list arrives. Reasons: deleted (the person deleted it here,
// or it vanished early), expired (its time ran out), failed (it was failed when it left).

import { shared, setShared } from "herdr";

export const ENDED_MS = 60000;
const KEY = "homemade.ended";
const INTENT = "homemade.intent"; // sandbox id -> "deleted", set by a confirmed delete from this panel

/** Remembers that the person deleted this sandbox here, so its row says "deleted" and not "expired". */
export function intendDelete(id) { setShared(INTENT, { ...(shared(INTENT) ?? {}), [id]: "deleted" }); }

export const REASON_TEXT = { deleted: "deleted", expired: "expired", failed: "failed" };

/** Ended rows still within their minute: [{ id, name, projectName, reason, at }]. */
export const endedRows = (now) => (shared(KEY) ?? []).filter((e) => now - e.at < ENDED_MS);

function reasonFor(prev, now, intent) {
  if (intent[prev.id]) return intent[prev.id];
  if (prev.state === "failed") return "failed";
  // The list is read every 15 s, so a sandbox whose time ran out leaves up to a poll gap later; allow two minutes.
  if (prev.expiresAt && Date.parse(prev.expiresAt) - now <= 120000) return "expired";
  return "deleted";
}

/** Called by store.js after each good read: sandboxes that were in the old list and are not in the new one become ended rows. */
export function noteList(prev, next, now) {
  if (!prev.loaded) return;
  const gone = new Set(next.sandboxes.map((s) => s.id));
  const intent = shared(INTENT) ?? {};
  const kept = endedRows(now);
  const added = [];
  for (const s of prev.sandboxes) {
    if (gone.has(s.id) || kept.some((e) => e.id === s.id)) continue;
    added.push({ id: s.id, name: `sbx-${s.id.slice(0, 6)}`, projectName: s.projectName ?? null, reason: reasonFor(s, now, intent), at: now });
  }
  if (added.length || kept.length !== (shared(KEY) ?? []).length) setShared(KEY, [...kept, ...added]);
  const rest = { ...intent };
  for (const id of Object.keys(rest)) if (!prev.sandboxes.some((s) => s.id === id) || gone.has(id)) delete rest[id];
  if (Object.keys(rest).length !== Object.keys(intent).length) setShared(INTENT, rest);
}
