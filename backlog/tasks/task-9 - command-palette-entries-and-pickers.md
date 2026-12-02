---
id: TASK-9
title: command palette entries and pickers
status: In Progress
assignee: []
created_date: '2026-12-02T10:06:27Z'
updated_date: '2026-12-02T20:35:36Z'
labels: []
dependencies: []
ordinal: 9000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Problem

Keyboard users want Homemade actions in Herdr's command palette (⌘⇧P), not only in the sidebar.

## Done means

* `mod.json` palette entries in one "Homemade" group: New VM, New sandbox, SSH into a VM…, Open a preview…, Wake a VM…, Switch team or project….
* Entries that need a VM open a picker with the sidebar's rows, filtered as you type, running VMs first. Picking an asleep VM wakes it first.
* No keys bound by default. The recipe suggests ⌘⇧H for the SSH picker and ⌘⌥N for New VM.

## Out of scope

* Changing the person's keys.json.

## Checklist

- [ ] Palette entries.
- [ ] Picker.
- [ ] Mod commands (`homemade.ssh`, `homemade.new-vm`) for people who bind keys.

Moved from Linear HM-1620 on 2 Dec 2026.
<!-- SECTION:DESCRIPTION:END -->
