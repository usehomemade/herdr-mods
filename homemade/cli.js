// The only place that runs the `homemade` command. Every call goes through homemade():
// it adds --json --no-input, applies a timeout, and answers with parsed JSON or a typed
// error. No HTTP and no token live in this mod: the CLI owns both.

import { exec } from "herdr";

export const TIMEOUT_MS = 20000;

// Error kinds the views know how to show:
//   noCli      the command is not installed (or not on Herdr's PATH)
//   signedOut  the CLI has no valid session
//   offline    the API could not be reached (or the call timed out)
//   context    the CLI's default team or project (`homemade use`) does not exist
//   other      anything else; `message` says what
export const KINDS = ["noCli", "signedOut", "offline", "context", "other"];

// Hidden settings, for testing only: { cli: "homemade-next", org, project, env: { NAME: "value" }, ignoreHidden: true (poll even when Herdr is hidden: tests only) }.
// Read from shared state "homemade.settings", or from the pane's props (props wins).
export function settingsFrom(shared, props) {
  const s = { ...(shared("homemade.settings") ?? {}), ...(props()?.settings ?? {}) };
  return { cli: s.cli || "homemade", org: s.org || null, project: s.project || null, env: s.env && typeof s.env === "object" ? s.env : {}, ignoreHidden: Boolean(s.ignoreHidden) };
}

function parseJson(text) {
  const t = (text ?? "").trim();
  if (!t) return undefined;
  try { return JSON.parse(t); } catch { /* fall through to the last line */ }
  const last = t.split("\n").filter(Boolean).pop();
  try { return JSON.parse(last); } catch { return undefined; }
}

const fail = (kind, message, code = null) => ({ ok: false, error: { kind, message, code } });

// Turns a finished (non-zero) CLI run into a typed error.
function classify(res) {
  const body = parseJson(res.stdout) ?? parseJson(res.stderr);
  const code = body?.error?.code ?? null;
  const message = body?.error?.message ?? (res.stderr || res.stdout || `exit ${res.code}`).trim().split("\n")[0];
  if (res.code === 127 || res.code === 126 || /No such file or directory|command not found/i.test(res.stderr ?? "") && !code) return fail("noCli", message, code);
  if (code === "not_signed_in" || code === "unauthorized" || res.code === 3) return fail("signedOut", message, code);
  if (code === "network") return fail("offline", message, code);
  if (code === "not_found" && /\b(team|project)\b/i.test(message)) return fail("context", message, code);
  return fail("other", message, code);
}

// homemade(["vm", "list"], settings, { scope: ["project"], timeout }) -> { ok: true, data } | { ok: false, error }
// scope says which of the hidden org/project settings this command takes as flags; with none set the
// CLI uses its own `homemade use` default.
export async function homemade(args, settings, { scope = [], timeout = TIMEOUT_MS } = {}) {
  const flags = [];
  if (scope.includes("org") && settings.org) flags.push("--org", settings.org);
  if (scope.includes("project") && settings.project) flags.push("--project", settings.project);
  const argv = [...flags, ...args, "--json", "--no-input"];
  const env = Object.entries(settings.env).map(([k, v]) => `${k}=${v}`);
  let res;
  try {
    // `env` only to give a test its own environment; a normal call runs the CLI directly.
    res = env.length ? await exec("env", [...env, settings.cli, ...argv], { timeout }) : await exec(settings.cli, argv, { timeout });
  } catch (e) {
    const message = String(e?.message ?? e);
    return /time(d)? ?out/i.test(message) ? fail("offline", `The command took longer than ${Math.round(timeout / 1000)}s`, "timeout") : fail("noCli", message, "spawn");
  }
  if (res.code !== 0) return classify(res);
  const data = parseJson(res.stdout);
  return data === undefined ? fail("other", "The command did not answer with JSON", "bad_json") : { ok: true, data };
}
