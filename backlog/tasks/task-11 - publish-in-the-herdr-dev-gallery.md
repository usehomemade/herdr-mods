---
id: TASK-11
title: publish in the herdr.dev gallery
status: In Review
assignee: []
created_date: '2026-12-02T10:06:30Z'
updated_date: '2026-12-03T12:56:19Z'
labels: []
dependencies: []
ordinal: 11000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Problem

The mod helps Homemade only if Herdr users find it. herdr.dev/mods lists public GitHub repos with the topic `herdr-mod`.

## Done means

* A public repo, `usehomemade/herdr-mods` (decided in TASK-1), with one folder, `homemade/`, holding the mod files, `RECIPE.md` and `preview.png`.
* `RECIPE.md` follows Herdr's order: name and what you see, What you see, How it behaves, Built from, Watch out, Done when. Written from the real files.
* `preview.png` from `herdr-app shot` with example data, no real names.
* The repo has the topic `herdr-mod`, and the mod shows on herdr.dev/mods within the hour.
* A fresh install from the gallery line works on a clean Herdr setup.
* The repo holds no secrets, no ids and nothing from the maintainer's own setup.

## Out of scope

* Marketing posts about it.

## Decided (the maintainer, 2 December 2026)

* Before publishing, remove the hidden test switches from main.js (forced hover, open menu, made-up rows, loading and empty states).

## Checklist

- [x] Remove the hidden test switches from main.js.
- [x] Create the repo.
- [x] RECIPE.md.
- [x] preview.png.
- [x] Topic `herdr-mod`.
- [x] Check it on herdr.dev/mods.
- [ ] Install test from the gallery on a clean config.
- [x] Add the maintainer's copy in the maintainer's Herdr mods folder to `~/.agents/dotfiles.list` (decided in TASK-1; the repo stays the source).

## Result (2 December 2026)

All hidden test switches are gone (forced hover and menu states, made-up rows, loading and empty overrides, test hooks, the hidden staging CLI setting). The mod always runs `homemade`; the delete flow is unchanged. `homemade/RECIPE.md` is written from the real files in Herdr's order and says the mod needs the `homemade` command installed and signed in. `homemade/preview.png` shows made-up VMs and sandboxes; `machine-switch/preview.png` was replaced with made-up machine names. The README lists both mods. Commits dd86220, acbb88c, 72e05e3. The repo topic `herdr-mod` puts both mods on herdr.dev/mods.

3 December 2026: the maintainer saw both mods listed on herdr.dev/mods. RECIPE.md now describes Add to Herdr (TASK-10). Both mod links are in the maintainer's dotfiles list. Left: the install test from the gallery on a clean config.

Not tested after the hook removal: clicking Create, Sleep, Wake, Delete, Extend and SSH.

Moved from Linear HM-1622 on 2 Dec 2026.
<!-- SECTION:DESCRIPTION:END -->
