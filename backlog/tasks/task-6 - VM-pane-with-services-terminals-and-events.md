---
id: TASK-6
title: VM pane with services, terminals and events
status: In Progress
assignee: []
created_date: '2026-12-02T10:06:24Z'
updated_date: '2026-12-02T20:35:36Z'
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

Moved from Linear HM-1617 on 2 Dec 2026.
<!-- SECTION:DESCRIPTION:END -->
