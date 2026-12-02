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

// The command every view runs. The CLI decides the team and project (`homemade use`) and the server it talks to.
export const settingsFrom = () => ({ cli: "homemade" });

function parseJson(text) {
  const t = (text ?? "").trim();
  if (!t) return undefined;
  try { return JSON.parse(t); } catch { /* fall through to single lines */ }
  // The CLI can add a line of its own (like "A newer Homemade CLI is out") after the JSON: use the last line that parses.
  for (const line of t.split("\n").filter(Boolean).reverse()) {
    try { return JSON.parse(line); } catch { /* try the line before */ }
  }
  return undefined;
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

// homemade(["vm", "list"], settings, { timeout }) -> { ok: true, data } | { ok: false, error }
export async function homemade(args, settings, { timeout = TIMEOUT_MS } = {}) {
  const argv = [...args, "--json", "--no-input"];
  let res;
  try {
    res = await exec(settings.cli, argv, { timeout });
  } catch (e) {
    const message = String(e?.message ?? e);
    return /time(d)? ?out/i.test(message) ? fail("offline", `The command took longer than ${Math.round(timeout / 1000)}s`, "timeout") : fail("noCli", message, "spawn");
  }
  if (res.code !== 0) return classify(res);
  const data = parseJson(res.stdout);
  return data === undefined ? fail("other", "The command did not answer with JSON", "bad_json") : { ok: true, data };
}
