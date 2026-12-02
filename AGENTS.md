# AGENTS.md

Herdr mods made by Homemade, one top-level folder per mod in the herdr.dev gallery layout: `<mod>/mods/<mod>/` holds the files, `<mod>/RECIPE.md` and `<mod>/preview.png` sit beside it. `machine-switch` is an on/off switch per machine (moved here from usehomemade/herdr-machine-switch on 2 Dec 2026, history kept). `homemade` is the Homemade mod: VMs and sandboxes in the Herdr sidebar, SSH tabs, preview links. It calls the `homemade` CLI and nothing else.

## Tasks

backlog.md in `backlog/` (`backlog task list --plain`). TASK-1 to TASK-11 moved here from Linear (HM-1611, HM-1613 to HM-1622) on 2 Dec 2026. Work for the Homemade platform itself (for example hc in VMs, HM-1623) stays in Linear, team HM.

Release flow: main-only. In Review = pushed to `main`, not yet checked in the maintainer's Herdr. Done = checked.

## Rules

- The maintainer's Herdr loads the mod folders from this repo live, through links in its mods folder. Never edit it in place. Work in a git worktree, test it as a separate mod name (for example `homemade-test`) whose copy of `settingsFrom()` in cli.js returns `homemade-next` (staging); the shipped mod always runs `homemade`, and let only the main agent bring a whole commit back here.
- The default CLI is `homemade`, which is production. Destructive actions are explicit in code: no default or fall-through path ever reaches `vm delete`.
- Check: `herdr-app check homemade/mods/homemade` and `herdr-app check machine-switch/mods/machine-switch` before every commit.
- Herdr may not reload a file changed by git. Reload with `herdr-app do layout.switch '{"name":"main"}'`, then back to `main-homemade`.
