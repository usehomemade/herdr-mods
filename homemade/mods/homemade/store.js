// One shared, cached list of VMs and sandboxes. Every view reads list() and calls poll();
// all copies of the mod share the data (Herdr shared state, so it also survives a restart) and
// share one in-flight fetch, so a panel and a pane never double the calls.

import { shared, setShared, window, checking } from "herdr";
import { homemade } from "./cli.js";
import { noteList } from "./ended.js";

const KEY = "homemade.list";
export const VISIBLE_MS = 15000; // refresh while the window shows
export const BUSY_MS = 3000; // ...while any row is starting or going to sleep
export const RETRY_MS = 30000; // after an error
export const SIGN_IN_RETRY_MS = 4000; // right after "Sign in" was clicked

// VM and sandbox states that end by themselves in a few seconds.
export const TRANSITIONAL = new Set(["queued", "placing", "booting", "injecting", "deep_sleeping"]);

const EMPTY = { vms: [], sandboxes: [], loaded: false, okAt: null, error: null, retryAt: null };

// Shared by every copy (the module is loaded once per source version).
let inflightAt = 0;
let lastOkAt = 0;
let lastTryAt = 0;
let fastRetryUntil = 0;

/** What the views draw. `loaded` is false until a first list has ever arrived. */
export const list = () => ({ ...EMPTY, ...(shared(KEY) ?? {}) });
export const isBusy = (l) => [...l.vms, ...l.sandboxes].some((r) => TRANSITIONAL.has(r.state));

/** After the person clicked "Sign in": check every few seconds for two minutes. */
export function expectSignIn() { fastRetryUntil = Date.now() + 120000; }

function wantedGap(l, now) {
  if (l.error) return now < fastRetryUntil && l.error.kind === "signedOut" ? SIGN_IN_RETRY_MS : RETRY_MS;
  return isBusy(l) ? BUSY_MS : VISIBLE_MS;
}

// The team comes from the CLI's own `homemade use` default unless a hidden setting says otherwise.
// A sandbox list needs a valid team; a VM list takes the project if one is set.
async function fetchAll(settings) {
  const [vms, sandboxes] = await Promise.all([
    homemade(["vm", "list"], settings, { scope: ["org", "project"] }),
    homemade(["sandbox", "list"], settings, { scope: ["org"] }),
  ]);
  if (!vms.ok) return vms;
  if (!sandboxes.ok) return sandboxes;
  return { ok: true, vms: vms.data?.vms ?? [], sandboxes: sandboxes.data?.sandboxes ?? [] };
}

/** One fetch now (force) or when due. Safe to call every second from every copy. */
export function poll(cx, settings, { force = false } = {}) {
  if (checking()) return; // herdr-app check runs init() for real: no commands then
  const now = Date.now();
  if (window()?.visible === false && !settings.ignoreHidden) return; // hidden: no calls; the first tick after it shows catches up
  if (inflightAt && now - inflightAt < 45000) return;
  if (!force && now - lastTryAt < wantedGap(list(), now) - 200) return;
  inflightAt = now;
  lastTryAt = now;
  cx.spawn(async (cx) => {
    const r = await fetchAll(settings);
    inflightAt = 0;
    const at = Date.now();
    const cur = list();
    if (r.ok) {
      lastOkAt = at;
      noteList(cur, r, at); // sandboxes that left the list become "ended" rows for a minute
      const same = cur.loaded && !cur.error && JSON.stringify(cur.vms) === JSON.stringify(r.vms) && JSON.stringify(cur.sandboxes) === JSON.stringify(r.sandboxes);
      if (!same) setShared(KEY, { vms: r.vms, sandboxes: r.sandboxes, loaded: true, okAt: at, error: null, retryAt: null });
    } else {
      // Keep the last list so the views can show it dimmed, and when it was read.
      const okAt = lastOkAt || cur.okAt;
      setShared(KEY, { ...cur, okAt, error: { ...r.error, at }, retryAt: at + (at < fastRetryUntil && r.error.kind === "signedOut" ? SIGN_IN_RETRY_MS : RETRY_MS) });
    }
    cx.notify();
  });
}
