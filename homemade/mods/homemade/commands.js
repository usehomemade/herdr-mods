// The mod's own commands: what the palette entries in mod.json and keys bound to "homemade:<command>" send to nextCommand().
// "ssh:<row key>" and "details:<row key>" come from toasts (click to SSH into a new VM, click for the details of a failed one).

import { openNewVm, openNewSandbox } from "./newdialog.js";
import { openPicker } from "./picker.js";
import { sshTab, enqueue } from "./actions.js";
import { findRow } from "./rows.js";
import { list } from "./store.js";

// Every shown copy of the mod (the panel and the status bar) hears a command; only one may act.
let last = { c: "", at: 0 };
const claim = (c) => {
  const now = Date.now();
  if (last.c === c && now - last.at < 1500) return false;
  last = { c, at: now };
  return true;
};

const PICKERS = { ssh: "ssh", preview: "preview", wake: "wake", switch: "switch" };

/** Runs a command; true when it was one of ours. */
export function handleCommand(c, view) {
  if (typeof c !== "string") return false;
  const s = view.settings;
  if (c === "new-vm") { if (claim(c)) openNewVm(s); return true; }
  if (c === "new-sandbox") { if (claim(c)) openNewSandbox(s); return true; }
  if (PICKERS[c]) { if (claim(c)) openPicker(PICKERS[c], s); return true; }
  const [verb, ...rest] = c.split(":");
  if (verb === "wake") { // the "is asleep" toast of a VM added to Herdr
    const row = claim(c) ? findRow(list(), rest.join(":")) : null;
    if (row) enqueue("wake", row.key);
    return true;
  }
  if (verb === "ssh" || verb === "details") {
    if (!claim(c)) return true;
    const row = findRow(list(), rest.join(":"));
    if (!row) return true;
    if (verb === "ssh") sshTab(row, s);
    else view.openVm(row); // the VM pane for a VM, the details dialog for a sandbox
    return true;
  }
  return false;
}
