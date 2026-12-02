// Sandbox time left (TASK-8): when a sandbox is about to end, and what the person can do about it.
// Pure rules and one popup; no panel code here. The panel's timer calls warnExpiring() every second,
// the menus and the warning ask extendChoices(). Extending never deletes: "Let it end" only closes the warning.

import { shared, setShared, openOverlay, window, checking } from "herdr";

export const WARN_MIN = 10; // minutes left when the row turns amber and the warning shows (TASK-1)
export const KEEP_MIN = 60; // what the warning's "Keep 1 more hour" sets
export const MAX_MIN = 1440; // the API takes at most 24 hours

/** The lengths the menu and the E key offer. `minutes` is the value for `homemade sandbox extend --ttl-minutes`. */
export const EXTEND_CHOICES = [
  { minutes: 60, label: "1 hour" },
  { minutes: 240, label: "4 hours" },
  { minutes: 1440, label: "24 hours" },
];
export const validExtend = (n) => EXTEND_CHOICES.some((c) => c.minutes === n);

/** Whole minutes left, rounded up (the same rounding as the row text). */
export const minutesLeft = (iso, now) => Math.ceil((Date.parse(iso) - now) / 60000);
export const isExpiring = (row, now) => row.kind === "sb" && Boolean(row.expiresAt) && minutesLeft(row.expiresAt, now) <= WARN_MIN;

const KEY = "homemade.warned"; // sandbox id -> the expiresAt it was warned about; every copy of the mod shares it

/** Opens the warning for each sandbox that has WARN_MIN minutes or less left and was not warned about this expiry yet. */
export function warnExpiring(l, now, settings) {
  if (checking() || window()?.visible === false) return; // hidden: the first tick after it shows catches up
  const warned = { ...(shared(KEY) ?? {}) };
  let changed = false;
  for (const s of l.sandboxes) {
    const left = s.expiresAt ? minutesLeft(s.expiresAt, now) : null;
    if (left === null || left > WARN_MIN || left <= 0 || s.state === "failed") continue;
    if (warned[s.id] === s.expiresAt) continue;
    warned[s.id] = s.expiresAt; // marked before opening, so a second copy ticking right after does not open it twice
    changed = true;
    setShared(KEY, warned);
    openOverlay({ mod: "homemade", kind: "window", key: `homemade-expiry-${s.id}`, width: 344, height: 124, props: { expiry: { key: `sb:${s.id}` }, settings } });
  }
  // Forget sandboxes that are gone, so the table stays small.
  const live = new Set(l.sandboxes.map((s) => s.id));
  for (const id of Object.keys(warned)) if (!live.has(id)) { delete warned[id]; changed = true; }
  if (changed) setShared(KEY, warned);
}
