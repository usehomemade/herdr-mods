---
id: TASK-6
title: VM pane with services, terminals and events
status: In Review
assignee: []
created_date: '2026-12-02T10:06:24Z'
updated_date: '2026-12-02T20:42:52Z'
labels: []
dependencies: []
ordinal: 6000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Problem

To use a VM you need its preview links, whether its services are healthy, and what went wrong if it failed. That doesn't fit in a sidebar row.

## Done means

* A mod pane opened with `props: { vm }` (double-click or Space on a row). It splits, zooms and closes like any pane and stays with its tab.
* Header: name, state, project, branch, size, region; buttons SSH, Open in editor, Sleep or Wake, More.
* Services: each port with health, its preview link and its share level (public, team, only you). Click opens, right-click copies. A failed service shows its last log line.
* "Terminals in this VM": Herdr terminals with the `homemade.vm` label, with agent status when known.
* Recent events from `homemade vm get --json`.
* Starting: a 5-step bar (queued, placing, booting, setting up, running). Asleep: Wake and "Wake and SSH". Failed: the reason from the newest event and "Open events", no retry button.

## Out of scope

* Changing services live (`homemade services apply`).

## Checklist

- [ ] Pane mod with props.
- [ ] Header and actions.
- [ ] Services list with `homemade services health`.
- [ ] Terminals in this VM.
- [ ] Events.
- [ ] Running, starting, asleep and failed states, each with a screenshot.

## Result (2 December 2026)

Space on a VM row, or "Show details" in its menu, opens the VM as a pane next to the terminals. It splits, zooms and closes like any pane. The top shows name, state, project, branch, size and region, with SSH, Open in editor, Sleep or Wake, and More. Below: services with health, preview link and share level (a failed service shows its last log line), the Herdr terminals in this VM, and recent events. Starting shows a 5-step bar, asleep shows Wake and "Wake and SSH", failed shows the reason and "Open events", no retry. Sandboxes keep the details dialog. Tested on staging in a test copy (commit 4475ca4).

Not tested: opening it from the panel with the keyboard in the real window, mouse clicks on the buttons, link click and right-click copy, the agent status ring on terminal rows.

Open: double-click is not wired, because a single click already opens SSH.

Moved from Linear HM-1617 on 2 Dec 2026.
<!-- SECTION:DESCRIPTION:END -->
