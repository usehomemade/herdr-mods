# Machines on/off

A small window with one on/off switch per saved machine. Turn a machine off and it leaves your sidebar and agents list, but its terminals and agents keep running on it. Turn it on and it comes back with the same settings. Open it from the command palette: "Machines on/off".

![Machines on/off](preview.png)

## What you see

- A dialog, 420px wide, on the `popover` theme color with 12px padding.
- A "Machines" title in semibold foreground text.
- One row per machine, sorted by name: the name, then its state under it in 11.5px `dim` text ("connected", "offline", "off", "Turning off…", "Turning on…").
- A switch on the right of each row: a 34×20px pill with a 16px knob. On: `accent` pill, `accent_foreground` knob on the right. Off: `input` pill, `surface` knob on the left. Half opacity while it works.
- A footer line in `dim`: "Off hides a machine here. Its terminals keep running on it."
- An error under a row, in `blocked` color, when a switch fails.

## How it behaves

- Off: saves the machine's name, target, session, `--via` and `--temp` to the mod's `localStorage` first, then runs `hc machine rm <name>`. If `rm` fails, it forgets the saved entry and shows the error. Shows a toast "<name> is off".
- On: runs `hc machine add <target> --name <name> [--session s] [--temp]`, or `--via <target>` for machines added with a command. On success it drops the saved entry and shows a toast "<name> is on". If ssh needs an answer (password, host key), the row shows the `hc machine add` command to run in a terminal.
- The list is the machines from `hc machine ls --json` plus the saved off ones. While it loads the dialog says "Loading…"; with no machines it says "No machines added yet."
- The saved off machines live in the mod's `localStorage` under the key `machine-switch.off`.

## Built from

- `mods/machine-switch/main.js`: one `View`. `mod.json`: `place: "none"`, a dialog overlay, and a `palette` entry that runs `mod.open {name: "machine-switch"}`.
- `herdr` functions: `hc`, `theme`, `checking`, `notify`. No network, no files outside its own `localStorage`.
- Runs `hc machine ls`, `hc machine rm` and `hc machine add`.

## Watch out

- Spaces live in each machine's own core, so they come back when the machine is on again. Off machines' agents leave the agents list while off.
- Machines are matched by name. Renaming a machine while it's off isn't possible (hc doesn't know it then).
- On needs ssh to log in with no prompt (a key the other machine trusts). A machine first added by typing a password stays reachable only while that connection is open: after Off, On asks for the password again. Add this machine's public key to the other machine's `~/.ssh/authorized_keys` to fix it.
- `init()` skips `hc` during `herdr-app check`.

## Done when

- `herdr-app check mods/machine-switch` passes (run from `~/.config/herdr-app`, after copying the folder there).
- The palette shows "Machines on/off" and opens the dialog with every saved machine.
- Off removes the machine from the sidebar and from `hc machine ls`. Its terminals still run there (`ssh <host> hc ls`).
- On brings it back as "connected", with its spaces.
