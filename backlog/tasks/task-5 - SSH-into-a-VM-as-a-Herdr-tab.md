---
id: TASK-5
title: "SSH into a VM as a Herdr tab"
status: In Review
assignee: []
created_date: '2026-12-02T10:06:23Z'
updated_date: '2026-12-02T20:30:00Z'
labels: []
dependencies: []
ordinal: 5000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Problem

SSH into a VM should open like any other Herdr terminal, in the right space, so it can be split, zoomed and kept.

## Done means

* Click opens SSH in a new tab of the current space; ⌘-click opens it in a split beside the focused pane.
* The tab runs `hc run --keep --label herdr.space=<id> --label herdr.tab=<id> --label homemade.vm=<id> -- homemade ssh <vm>`.
* An asleep VM wakes first, then the tab opens once it runs.
* The `homemade.vm` label lets the VM pane list "Terminals in this VM" and lets Delete warn about them.

## Out of scope

* Persistent `homemade shell` sessions (TASK-1: plain SSH first).
* Agents in VMs (own ticket).

## Status (2 December 2026)

Commit 8b2d515: new tab and split through `hc run --bg --keep` with labels herdr.space, herdr.tab and homemade.vm; an asleep VM wakes first; a toast for every click and every failure; delete only for an explicit "delete". Tested with a stub harness against staging, not in the real UI. No screenshots yet. Open, close and open again, and surviving a Herdr restart, are not tested.

Not tested: dark mode (theme switch did not take), real pointer clicks (test hooks call the same code), an error toast from a failed wake, surviving a Herdr restart. Decided (the maintainer, 2 December 2026): after a wake, the new tab does not take focus when you are on another tab. The panel is back in the maintainer's sidebar (layout main-homemade) at 8b2d515.

## Decided (2 December 2026)

* The panel keeps Delete, also for production VMs.
* No keyboard shortcut opens Delete (Backspace and Delete keys removed). Enter never confirms a delete. The dialog asks you to type the VM name (or sandbox id), like `project delete`; only then is Delete enabled. This replaces the earlier "Enter confirms, like Herdr".
* After a wake, SSH retries for up to 60 s while the ssh-proxy answers 503. If it still fails, the tab stays open and shows the error instead of closing.

## Safety fix (2 December 2026)

Commit 5682fc0. Checked on staging in a test copy: the Delete button stays off until the VM name is typed exactly, Enter never confirms, the Backspace and Delete keys no longer open the dialog, and a delete without the typed name is refused with an error. SSH retries "503" for up to 60 s with "Waiting for SSH on <vm>…", and any failure stays on screen until Enter. Not tested: a real ssh-proxy 503 (the test used a stand-in), real keystrokes, and a real click on Delete.
## Checklist

- [ ] New tab and split.
- [ ] Wake first for asleep VMs.
- [ ] Labels on the terminal.
- [ ] Test: open, close, open again; tab survives a Herdr restart.

Moved from Linear HM-1616 on 2 Dec 2026.
<!-- SECTION:DESCRIPTION:END -->
