# Homemade

Your Homemade VMs and sandboxes in the Herdr sidebar. Each one is a row with a state dot and its state. Click a row to SSH into it in a new tab, right-click for sleep, wake, preview links and delete, and open a VM's own page to see its services, terminals and events. It also adds palette entries to create a VM or sandbox, SSH, open a preview, wake, and switch team or project. "Add to Herdr" turns a VM or sandbox into a Herdr machine, so agents you run inside it show their status in Agents.

![Homemade](preview.png)

This mod runs the `homemade` command-line tool (through `exec`) for everything it shows and does. It needs the tool installed and signed in. Without it, the panel shows how to install it.

## What you see

**The panel** (a block in your layout, `place: "none"`, so you put it where you want it). `chrome` background, a 1px `border` line on top, the same header and top line as the Spaces and Agents lists.

- Header, 41px tall: "Homemade" in 11.5px medium `dim` text on the left, a 22px "+" icon button on the right. The "+" opens a small popup (190px wide) with "New VM" and "New sandbox".
- Below it a scrolling list with 8px side padding. Group titles are 11px semibold `dim` text: one per project (VMs), then "Sandboxes". When the list holds VMs from more than one team, a title reads "Project · team".
- Rows are 28px tall, 8px side padding, 8px gap, 8px corners. Left to right: a state dot, the name (13px, `foreground`; `muted` when asleep), and on the right a 12px state word.
- The dot is 8px: `ansi2` (green) running, `blocked` failed, `dim` asleep or in deep sleep. A starting row, or one with an action in flight, shows a 10px spinner in `working` color instead (one turn every 900ms). Dots are filled, never rings: rings belong to agents.
- Right-hand words: nothing for a running VM (or "in Herdr", "connecting…" or "needs login" once it was added to Herdr), then "starting", "asleep", "deep sleep" and "failed" (`blocked`). A sandbox shows its time left ("38m left", "2h left", "ending"), in `working` color at 10 minutes or less. While an action runs the word is "sleeping…", "waking…", "extending…" or "deleting…".
- Hovering a row swaps the right-hand word for 22px icon buttons: terminal (SSH), external link (open the preview; a VM that is running and has links), ellipsis (the menu). The row takes the `hover` color; the row the keyboard is on takes `selected`.
- A sandbox that just left the list stays one minute as a dim row that cannot be clicked: "ended: deleted", "ended: expired" or "ended: failed".
- Loading: three pulsing bars (140, 100 and 120px wide, 12px tall, `input` color).
- Empty: "No VMs yet", two lines saying what a VM and a sandbox are, and two buttons, "New VM" (`solid`) and "New sandbox".
- Error: a banner over the list. It reads "Can't reach Homemade.", "<message>. Run homemade use <team>." or "Homemade failed: <message>.", then "Trying again in 30s." with a "Retry now" button and "as of HH:MM". The old list stays under it at half opacity.
- Not installed: a card "Install the Homemade command" with "Show how" (two copyable lines: the Homebrew install and the install script) and "Check again". Signed out: a card "Sign in to Homemade" with a "Sign in" button that opens a tab named "Homemade sign in" running `homemade login`.

**The status bar copy** (same mod, props `{ "status": true }`, one block about 150px wide): "2 VMs, 3 sandboxes" in 11.8px `muted` text, with " (old)" after an error, or "Homemade not installed" / "Homemade signed out". While the space you look at lives on a VM that was added to Herdr and is asleep, it shows a `dim` dot, "<name> is asleep" and a "Wake" button instead ("Waking <name>…" while it wakes).

**The VM page** (opens in a split beside the focused pane, or in a new tab): a `background` page, content at most 840px wide, 24px padding, 26px between sections.

- Header: the dot, the VM name (17px semibold), its state, then buttons on the right: "SSH" (`solid`), "Open in editor", "Sleep" or "Wake", "More". Under it, one 12px `muted` line: project, branch, vCPU and memory, region.
- A card below the header depends on the state. Starting: five steps as bars (Queued, Placing, Booting, Setting up, Running), the current one pulsing, and "Usually takes about N seconds." when known. Asleep or in deep sleep: when it went to sleep, how long a wake takes, and "Wake" and "Wake and SSH". Failed: "This VM failed", the reason, and "Open events".
- "Services": one row per service with a health dot, its name, :port, the host name, who can open it ("Public", "Team" or "Only you") and an external-link icon. Click opens the link, right-click copies it. A failed service shows the last line of its log.
- "Terminals in this VM": the Herdr terminals this mod opened for that VM, with the agent status of each; click focuses one. "None open. SSH opens one in this tab." when there are none.
- "Recent events": the newest 8 in plain words ("Woke up and is running", "Went to sleep (idle too long)"), with "Show all".

**Popups and dialogs.** Menu (244px wide): rows of 31px with an icon, a label and a key hint. New VM (500px) and New sandbox (500px). Picker (520px). Delete confirmation (400px). Sandbox details (460px). Sandbox ending warning (a 344 by 124 window). All use the `popover` color, 8px corners and 15px semibold titles with "Esc" in `dim` on the right.

## How it behaves

- **Refresh.** One shared list (`homemade vm list` and `homemade sandbox list`) read every 15 seconds while the Herdr window is shown, every 3 seconds while any row is starting or going to sleep, every 30 seconds after an error (every 4 seconds for two minutes after "Sign in"). Nothing runs while the window is hidden. Every copy of the mod (panel, status bar, pages) shares the one read.
- **Click a row**: SSH in a new tab. Cmd-click: SSH in a split beside the focused pane. A sleeping VM is woken first: a toast says "Waking <name>", the row shows "waking…", and the terminal opens when it runs. A sandbox that is not running opens its details instead.
- **SSH terminals** run `homemade ssh <vm>` through a small bash wrapper. After a wake from deep sleep the proxy answers "503 Service Unavailable" for a while; the wrapper retries for up to 60 seconds and prints "Waiting for SSH on <vm>…". If ssh fails for another reason, the tab stays open until Enter so the error can be read.
- **Keys with the panel focused**: Down and Up move, Enter opens SSH, Cmd-Enter opens a split, Space opens the VM page (details for a sandbox), E on a sandbox opens the extend choices.
- **Right-click or "…"**: SSH in a new tab (↵), SSH in a split (⌘↵), Show details (Space), Open in editor (VMs; runs `homemade open <vm>`), Open preview and Copy preview link (a list of ports opens when there is more than one; Right opens it, Left goes back), Sleep or Wake (VMs), Extend… (sandboxes: keep 1 hour, 4 hours or 24 hours from now), Add to Herdr or Remove from Herdr (after a line), Delete… (VMs) or Delete now… (sandboxes). Up and Down move, Enter runs, Esc closes.
- **Delete is the only dangerous action and it takes work.** The dialog starts with an empty field that has the keyboard. The name of the VM (or "sbx-" and the first 6 characters of the sandbox id) must be typed exactly. Until then the Delete button is faded and does nothing. Enter never confirms; only a click on the enabled button queues the delete. The queue refuses a delete that does not carry the typed name matching the row. It says how many open Herdr terminals will end too. Nothing else in the mod can reach `vm delete` or `sandbox delete`.
- **Add to Herdr** runs `hc machine add --via '<cli> ssh <vm> --org <team> --project <project> --no-input --' --name <vm>` (no `--install`, no `--temp`), then opens a space on that machine named after the VM. Agents started in that space show their status in Agents. An asleep VM is woken first and added once it runs. A name Herdr already uses is refused, never replaced. After a wake, the mod runs `hc machine login` once so Herdr reconnects in seconds instead of waiting out its own retry delay.
- **Asleep VMs in Herdr.** Opening the space of a sleeping VM does not wake it. A toast says "<name> is asleep" once per sleep (click it to wake), and the status bar shows "Wake".
- **Leaving Herdr.** "Remove from Herdr" runs `hc machine rm` and leaves the VM alone; its terminals keep running in the VM. When a VM is deleted or a sandbox ends, its machine leaves Herdr by itself, but only after `homemade vm get` (or `sandbox get`) answers not found. The mod removes only machines it added, and only while Herdr still lists them with the same id and `--via` line. It keeps that list in the shared key `homemade.herdr`.
- **Sandbox ending warning.** When a sandbox has 10 minutes or less left, a small window says "<name> ends in N minutes" with "Keep 1 more hour" and "Let it end". It shows once per ending time, closes itself when the sandbox is gone or extended, and "Let it end" only closes it.
- **New VM and New sandbox** collect choices (project chips, size nano to large, region Auto, EU or US; VMs also a name, a branch and what happens when it is ready: Open SSH, Open the VM page, Nothing; sandboxes a lifetime of 1, 4, 8 or 24 hours) and queue `homemade vm create` or `homemade sandbox create`. The dialog closes at once. The new row shows "starting", then a toast "<name> is ready" (click it to open SSH) or "<name> failed to start" (click for details).
- **Palette entries**: "New VM", "New sandbox", "SSH into a VM…", "Open a preview…" (opens the link; a sleeping VM wakes first), "Wake a VM…", "Switch team or project…" (runs `homemade use <team>` or `<team>/<project>`), "Show Homemade panel", "Hide Homemade panel". The pickers filter as you type; Up and Down move, Enter picks, Esc closes.
- Every call adds `--json --no-input` and times out after 20 seconds (60 for actions and creates, 180 for a wake that is followed by SSH). Errors are sorted into: command missing, signed out, can't reach Homemade, wrong team or project, other.

## Built from

- Files in `mods/homemade/`: `mod.json`; `main.js` (the panel, status bar, menu, details, delete dialog); `pane.js` (the VM page); `actions.js` (what a row can do, the action queue, the SSH wrapper); `cli.js` (the only place that runs `homemade`); `store.js` (the shared list and polling); `rows.js` (grouping, state words); `creating.js` (create queue, "ready" toasts, `homemade use`); `newdialog.js`; `picker.js`; `commands.js`; `expiry.js` and `expiry-view.js`; `ended.js`; `herdr-machine.js` (Add to Herdr, the asleep status bar); eleven icons (`clock`, `code`, `ellipsis`, `external`, `info`, `link`, `moon`, `power`, `server`, `spinner`, `trash`, all `.svg`). The panel also uses Herdr's own `mods/workspace-chrome/` icons (`terminal`, `panel-right`, `plus`, `chevron-left`, `chevron-right`, `search`).
- `mod.json`: `place: "none"`, `title: "Homemade"`, `focusable: true`, eight `palette` entries. Six run mod commands (`homemade.new-vm`, `homemade.new-sandbox`, `homemade.ssh`, `homemade.preview`, `homemade.wake`, `homemade.switch`); two run `layout.show` and `layout.hide` with `{ "id": "homemade" }`.
- One mod, several views chosen by props: none (the panel), `status`, `menu`, `newMenu`, `details`, `confirm`, `newVm`, `newSandbox`, `pick`, `expiry`, `vm`. The popups and dialogs are this same mod opened with `openOverlay` (kinds `popup`, `dialog`, `window`), so the folder must stay named `homemade`.
- `herdr` functions: `exec`, `hc`, `machines`, `run`, `notify`, `theme`, `props`, `checking`, `window`, `shared`, `setShared`, `terminals`, `spaces`, `focused`, `agents`, `nextCommand`, `openOverlay`, `closeOverlay`. Herdr commands: `tab.new`, `tab.rename`, `tab.select`, `terminal.open`, `pane.split`, `pane.focus`, `space.new`, `space.select`, `space.rename`, `layout.show`, `layout.hide`.
- Theme roles used: `chrome`, `background`, `popover`, `border`, `foreground`, `muted`, `dim`, `hover`, `selected`, `raised`, `input`, `solid`, `solid_foreground`, `accent`, `working`, `blocked`, `ansi2`, `done`, `idle`.
- Programs it runs: `homemade` (`vm list|get|create|sleep|wake|delete`, `sandbox list|create|extend|delete`, `ssh`, `open`, `use`, `org list`, `project list`, `services health`, `login`), `hc run` (to open a terminal in the right space and tab), `hc machine add|rm|ls|login` (Add to Herdr), `script` (runs `hc machine login` under a pseudo terminal), `bash` (the SSH wrapper), `open` (preview links in the browser) and `sleep`. The mod makes no network calls of its own and reads no files outside its own folder. Shared state keys start with `homemade.`.

## Watch out

- It needs the `homemade` command on the PATH Herdr sees, and signed in (`homemade login`). The team and project come from the CLI's own default (`homemade use`). The mod never talks to the Homemade API itself and holds no token.
- Keys are not bound. A suggestion for `keys.json` (add it yourself; check the keys are free first): `{ "global": { "cmd-shift-h": "homemade.ssh", "cmd-alt-n": "homemade.new-vm" } }`. That is the SSH picker and New VM.
- "Show Homemade panel" and "Hide Homemade panel" only do something when your layout has a block with `"id": "homemade"` holding `{ "mod": "homemade" }`. The panel is not placed for you.
- Popups cannot grow after they open, so their heights are worked out from the longest page they can show (`menuHeight` in `actions.js`).
- The size list in the New VM and New sandbox dialogs (nano to large, with vCPU, memory, disk) is written in `newdialog.js` and has to follow the platform's sizes. The extend choices (1, 4 and 24 hours) are fixed in `expiry.js`.
- Terminals are tied to a VM by the label `homemade.vm=<id>`, set when the mod opens them; terminals you open by hand are not counted.
- `init()` skips every `homemade` call during `herdr-app check`.
- Herdr's own Spaces list says "unreachable" for a sleeping VM, and agent rows keep their last status while it sleeps. That comes from Herdr, not this mod.
- Claude, Codex and other agents inside the VM need their own login there before they report status.
- Add to Herdr needs `hc` on the PATH Herdr sees, and a VM, team and project name made of letters, digits, `.`, `_` and `-`.
- The mod has no test switches, made-up rows or forced states.

## Done when

- `herdr-app check mods/homemade` passes.
- With the CLI installed and signed in, the panel lists your VMs under their projects and your sandboxes under "Sandboxes", each with the right dot and word.
- Clicking a running VM opens a tab running `homemade ssh <name>`; clicking a sleeping one shows "waking…" and opens the tab when it runs.
- The right-click menu shows the entries above. "Delete…" opens a dialog whose Delete button stays off until the exact name is typed, and Enter does nothing.
- "Show details" on a VM opens the VM page with its services, terminals and recent events.
- "Add to Herdr" on a running VM adds a machine with the VM's name and opens a space on it; the row then says "in Herdr". Deleting the VM removes the machine.
- The palette lists the eight "Homemade" entries; "SSH into a VM…" opens a picker that filters as you type.
- Renaming the CLI away (or running Herdr without it on the PATH) shows the install card, and "Check again" brings the list back once it is there.
