---
id: TASK-10
title: agents in VMs ("Add to Herdr")
status: In Review
assignee: []
created_date: '2026-12-02T10:06:28Z'
updated_date: '2026-12-02T23:57:40Z'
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

## Result (3 December 2026)

Any VM or sandbox can be added to Herdr from its menu in the Homemade panel ("Add to Herdr"). It opens as its own space, and agents started there show their status in Agents. A sleeping VM says "asleep" with a Wake button, and opening its space does not wake it. After a wake it reconnects in about 3 s (hc alone takes 11 to 31 s). When a VM is deleted or a sandbox ends, its machine leaves Herdr by itself. The mod only removes machines it added. "Remove from Herdr" takes a machine out without touching the VM. Tested on staging with 2 VMs and a sandbox in a test copy (commits on main after 8fb6225).

Not tested: delete from the panel's confirm dialog, adding an asleep VM, real Claude or Codex agents in the VM, the panel in the real sidebar.

Open: Herdr's own Spaces list still says "unreachable" for a sleeping VM, and agent rows keep their last status while the VM sleeps; both are in Herdr, not this mod. The staging wake failures seen during the test are Homemade's (HM-1634), and so is the CLI's update notice under --no-input (HM-1635).

Moved from Linear HM-1621 on 2 Dec 2026.
<!-- SECTION:DESCRIPTION:END -->
