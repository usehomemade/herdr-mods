---
id: TASK-9
title: command palette entries and pickers
status: In Review
assignee: []
created_date: '2026-12-02T10:06:27Z'
updated_date: '2026-12-02T20:47:29Z'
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

## Result (2 December 2026)

The command palette has a "Homemade" group: New VM, New sandbox, SSH into a VM…, Open a preview…, Wake a VM…, Switch team or project…, plus Show and Hide Homemade panel. The pickers filter as you type, list running VMs first, and wake an asleep VM before using it. The same actions are mod commands (`homemade:new-vm`, `homemade:new-sandbox`, `homemade:ssh`, `homemade:preview`, `homemade:wake`, `homemade:switch`) for people who bind keys. No keys are bound by default. Tested on staging in a test copy (commit c45b759).

Not tested: the palette group on screen, a VM with several ports in the preview picker, "Open a preview" on an asleep VM.

The suggested keys (⌘⇧H for the SSH picker, ⌘⌥N for New VM) go into RECIPE.md with TASK-11.

Moved from Linear HM-1620 on 2 Dec 2026.
<!-- SECTION:DESCRIPTION:END -->
