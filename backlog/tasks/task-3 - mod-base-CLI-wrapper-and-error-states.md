---
id: TASK-3
title: "mod base, CLI wrapper and error states"
status: In Review
assignee: []
created_date: '2026-12-02T10:06:20Z'
updated_date: '2026-12-02T20:30:00Z'
labels: []
dependencies: []
ordinal: 3000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Problem

Every part of the mod needs the same base: the folder, a safe way to call the `homemade` CLI, a shared cached list of VMs and sandboxes, and clear states when the CLI is missing, signed out or offline.

## Done means

* `mods/homemade/` with `mod.json` and `main.js` passes `herdr-app check`.
* One wrapper runs `homemade ... --json --no-input` through `exec` with a timeout and returns parsed JSON or a typed error.
* One shared list (`homemade vm list --json`, `homemade sandbox list --json`) that every view reads.
* Refresh every 15 seconds while the window shows, every 3 seconds while a row is starting or going to sleep, and not while Herdr is hidden.
* These states show and recover by themselves: no CLI ("Install the Homemade command"), signed out ("Sign in" opens a tab running `homemade login`), offline (last list dimmed, with its time, retry in 30 seconds and "Retry now").
* The CLI is `homemade` (whatever it points at). `homemade-next` is only a hidden setting for testing (TASK-1). Note: `homemade-next` also talks to production by default.

## Out of scope

* The panel rows themselves (own ticket).
* Any HTTP call or token in the mod folder.

## Result (2 December 2026)

Commit 16c5400. The maintainer's Herdr mods folder links to `homemade/` in this repo; Herdr follows the link. `herdr-app check` passes (checked again by the main agent). `mod.json` has `place: none` until TASK-4.

* `cli.js`: one wrapper, `--json --no-input`, 20 s timeout, typed errors: noCli, signedOut, offline, context (default team or project doesn't exist), other.
* `store.js`: one shared list in Herdr shared state (`homemade.list`), one fetch in flight across copies. Refresh every 15 s, every 3 s while a row is starting, every 30 s after an error, none while hidden (measured with a fake CLI).
* `main.js`: no CLI, signed out, offline (dimmed list, time, Retry now) and team-or-project-missing states, plus a plain list.
* Hidden test settings (shared `homemade.settings` or pane props): cli, org, project, env.

Not tested: the "Sign in" click (it would start a real login) and the loading bars (a cached list was always there).

Findings:

* When the CLI's default team is not a team with VMs, lists fail or come back empty until `homemade use` is set.
* `homemade vm list` with only `--org` returned no VMs on staging; it lists them only with a project. Not yet checked if this is a bug.

## Checklist

- [ ] Folder, `mod.json`, `main.js`.
- [ ] CLI wrapper with timeout and error types.
- [ ] Shared cached list and refresh timing.
- [ ] No CLI, signed out and offline states.
- [ ] `herdr-app check` passes; screenshot of each state with `herdr-app shot`.

>>> Agent notes

Herdr has no setTimeout; use the mod loop and Herdr's own spinners (AGENTS.md "Mods" and "The herdr module"). Poll gently: copies keep running while hidden.

>>>

Moved from Linear HM-1614 on 2 Dec 2026.
<!-- SECTION:DESCRIPTION:END -->
