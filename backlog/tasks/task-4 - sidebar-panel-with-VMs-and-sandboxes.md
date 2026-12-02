---
id: TASK-4
title: "sidebar panel with VMs and sandboxes"
status: In Progress
assignee: []
created_date: '2026-12-02T10:06:21Z'
updated_date: '2026-12-02T20:30:00Z'
labels: []
dependencies: []
ordinal: 4000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Problem

A Herdr user can't see their Homemade VMs without leaving Herdr. The panel lists them where the person already looks: the sidebar.

## Done means

* The panel shows VMs grouped by project, then a Sandboxes group.
* Each row has a state dot (running, starting, asleep, deep sleep, failed) and short text on the right. Dots, not rings, so VMs never look like agents.
* Empty state: one sentence each for VM and sandbox, plus "New VM" and "New sandbox" buttons.
* Loading state: gray bars on first load only; the panel never blanks out after that.
* Hover shows SSH, Open preview and More. Right-click opens a menu: SSH in a new tab, SSH in a split, Show details, Open in editor, Open preview (one entry per service port), Copy preview link, Sleep, Delete.
* Delete asks first and says how many Herdr terminals are connected. Sleep and wake never ask.
* Keyboard when the panel has focus: arrows and Enter, Space for details, Delete.
* The status bar shows the counts, for example "4 VMs, 2 sandboxes".
* Looks right in the main layout in light and dark.

## Out of scope

* SSH tab mechanics (own ticket).
* The VM pane (own ticket).

## Result (2 December 2026)

Commit 9bc6462. `herdr-app check` passes. The panel is in the maintainer's real sidebar through a cloned layout `main-homemade` (Herdr's shipped `main` layout can't be changed; go back with `herdr-app do layout.switch '{"name":"main"}'`).

* Works and seen on staging: groups by team and project, Sandboxes group, state dots, "deep sleep" and "6m left" text, empty and loading states, right-click menu, details dialog, delete confirm with "1 Herdr terminal is connected to it", status bar "4 VMs, 2 sandboxes" (a separate block at the right end; Herdr's status bar mod can't be extended).
* SSH in a new tab and in a split tested live; an asleep VM wakes first.
* Not tested by the agent (it must not drive the maintainer's display): real right-click and hover clicks, keyboard, Open in editor, Open preview, Copy preview link.
* New VM and New sandbox buttons show a "comes in a later step" toast (TASK-7).
* References: Mobbin (Plane, Sprig, Spellbook, Productboard), Apple HIG on sidebars, context menus and alerts.

Decided (the maintainer, 2 December 2026): Enter confirms Delete in the dialog, the same as Herdr's own dialogs.

Left for Done: the maintainer tries the real clicks and keys.

The maintainer's test (2 December 2026): right-click on a production VM (deep asleep), then "SSH in a new tab": nothing happened. No tab, no "waking…", no error, and no VM woke. The TASK-5 build agent is fixing it, with a toast for every failure.

## Decided (2 December 2026)

* The panel keeps Delete, also for production VMs.
* No keyboard shortcut opens Delete (Backspace and Delete keys removed). Enter never confirms a delete. The dialog asks you to type the VM name (or sandbox id), like `project delete`; only then is Delete enabled. This replaces the earlier "Enter confirms, like Herdr".
* After a wake, SSH retries for up to 60 s while the ssh-proxy answers 503. If it still fails, the tab stays open and shows the error instead of closing.

## Checklist

- [X] Rows, groups and state dots.
- [X] Empty and loading states.
- [X] Hover actions and right-click menu.
- [X] Delete confirmation.
- [X] Keyboard (`focusable: true`).
- [X] Status bar item.
- [X] Screenshots in light and dark.

## Decisions

2 Dec 2026, the maintainer: the panel stays between Spaces and Agents, resized by dragging the line like Agents, with the same small grey header as Spaces and Agents (commit f022b1c). No show/hide key; hide with layout.toggle homemade.
2 Dec 2026, the maintainer: show and hide the panel from the command palette (cmd-shift-p): "Show Homemade panel" and "Hide Homemade panel" (commit 0b6889e).

Moved from Linear HM-1615 on 2 Dec 2026.
<!-- SECTION:DESCRIPTION:END -->
