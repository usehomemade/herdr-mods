---
id: TASK-11
title: publish in the herdr.dev gallery
status: In Progress
assignee: []
created_date: '2026-12-02T10:06:30Z'
updated_date: '2026-12-02T20:47:45Z'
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

- [ ] Remove the hidden test switches from main.js.
- [ ] Create the repo.
- [ ] RECIPE.md.
- [ ] preview.png.
- [ ] Topic `herdr-mod`.
- [ ] Check it on herdr.dev/mods.
- [ ] Install test from the gallery on a clean config.
- [ ] Add the maintainer's copy in the maintainer's Herdr mods folder to `~/.agents/dotfiles.list` (decided in TASK-1; the repo stays the source).

Moved from Linear HM-1622 on 2 Dec 2026.
<!-- SECTION:DESCRIPTION:END -->
