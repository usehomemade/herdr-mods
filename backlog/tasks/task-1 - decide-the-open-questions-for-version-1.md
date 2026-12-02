---
id: TASK-1
title: "decide the open questions for version 1"
status: Done
assignee: []
created_date: '2026-12-02T10:06:19Z'
updated_date: '2026-12-02T20:30:00Z'
labels: []
dependencies: []
ordinal: 1000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Problem

The design leaves 9 questions open. Building on a guess means rework, so each needs the maintainer's answer first.

## Answer (the maintainer, 2 December 2026)

Yes to every suggested answer below. The design page shows them as decided.

## Done means

* Every question below has the maintainer's answer written next to it in this ticket.
* The design page is updated to match.
* The build tickets are updated where an answer changes them.

## Out of scope

* Link handler (decided 2 December 2026: no).
* Agents in VMs (decided 2 December 2026: yes, see the staging test ticket).

## Checklist

- [X] One mod folder or several? Suggested: one, `mods/homemade/`, with views picked by props.
- [X] Where does the panel go? Suggested: in the sidebar, between Spaces and Agents.
- [X] Which VMs does it list? Suggested: everything `homemade vm list` returns for the current team, grouped by project.
- [X] Where does SSH open? Suggested: a new tab in the current space; ⌘-click opens a split.
- [X] Plain SSH, or `homemade shell` sessions that survive a disconnect? Suggested: plain SSH first.
- [X] When does the sandbox warning show? Suggested: 10 minutes before it ends.
- [X] Production or staging CLI? Suggested: whatever `homemade` points at; `homemade-next` only as a hidden setting for testing.
- [X] Where is it published? Suggested: a new public repo, `usehomemade/herdr-mods`.
- [X] Bind any keys by default? Suggested: no; the recipe lists suggested keys.
- [X] Back up the maintainer's own copy in the maintainer's Herdr mods folder with dot-sync? Suggested: yes, once the repo exists the repo is the source and the folder is a copy.

Moved from Linear HM-1611 on 2 Dec 2026.
<!-- SECTION:DESCRIPTION:END -->
