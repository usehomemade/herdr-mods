---
id: TASK-10
title: agents in VMs ("Add to Herdr")
status: In Progress
assignee: []
created_date: '2026-12-02T10:06:28Z'
updated_date: '2026-12-02T23:01:51Z'
labels: []
dependencies: []
ordinal: 10000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Problem

Agents running inside a VM have no status in Herdr. With the VM added as a Herdr machine, they show in the Agents list with working, blocked and done rings, like agents on a remote machine do now. This is the part people would share.

## Done means

* A row action "Add to Herdr" adds the VM as a Herdr machine through `homemade ssh`, the way the staging test proved.
* Agents inside the VM show in Herdr's Agents list with their real status, and the VM shows as a machine in Spaces.
* Deleting a VM, or a sandbox ending, removes its machine (`hc machine rm`).
* Sleep and wake behave as the test showed; the panel says what the person sees while a VM sleeps.
* Works for sandboxes too, without `--temp` (Herdr hides those).

## Out of scope

* Changes to Homemade itself; those get their own tickets from the staging test.

## From the TASK-2 test (2 December 2026)

* Command: hc machine add --via 'homemade ssh <vm> --org <team> --project <project> --no-input --' --name <vm>. No --install, no --temp.
* After a wake, make hc reconnect at once; otherwise it can take about 25 s.
* Show an asleep VM as asleep, not as "unreachable" (the ssh-proxy 503 is the only signal today).
* Grey out an agent's last status while its machine is unreachable.
* Claude and Codex in the VM need their own login before real agents show status.

## Decided (the maintainer, 2 December 2026)

* Opening a sleeping VM's space does not wake it. Herdr shows the VM as asleep, with a Wake button.

## Checklist

- [ ] Final design from the staging test result.
- [ ] Add to Herdr action.
- [ ] Remove on delete or end.
- [ ] Sleep and wake handling.
- [ ] Test with 2 VMs and a sandbox, each running an agent.

Moved from Linear HM-1621 on 2 Dec 2026.
<!-- SECTION:DESCRIPTION:END -->
