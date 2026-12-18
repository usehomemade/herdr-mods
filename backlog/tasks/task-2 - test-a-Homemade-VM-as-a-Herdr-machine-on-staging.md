---
id: TASK-2
title: "test a Homemade VM as a Herdr machine on staging"
status: Done
assignee: []
created_date: '2026-12-02T10:06:19Z'
updated_date: '2026-12-02T20:30:00Z'
labels: []
dependencies: []
ordinal: 2000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Problem

Herdr shows an agent's status (working, blocked, done) only for agents on machines Herdr knows. An agent started inside a Homemade VM over SSH shows as one plain terminal, with no status. Herdr can add a machine through any command with `hc machine add --via`. Nobody had tried this with `homemade ssh`.

## Done means

* A written answer: works, works with changes, or does not work.
* Timings: time to add the machine, time to reconnect after the VM sleeps and wakes.
* Each problem with its exact error, and a follow-up ticket for each change Homemade or the mod needs (after the maintainer agrees to each ticket).
* The test VM and the Herdr machine entry are removed.

## Out of scope

* Building the "Add to Herdr" feature (TASK-10).

## Result (2 December 2026): it works on staging

A Homemade VM works as a Herdr machine once a Linux hc is in the VM. Agents in the VM show live status rings in Herdr. Tested on the Homemade staging environment.

| Step | Result |
| -- | -- |
| Create VM (--wait) | running in 3.4 s |
| Install hc by hand | official build releases.herdr.dev/core/0.1.23/herdr-core-linux-x86_64.tar.gz, sha256 checked, 1.5 s |
| hc machine add --via 'homemade ssh <vm> --org <team> --project <project> --no-input --' | 1.4 s, connected within about 3 s |
| Status ring | state=working shows the spinning ring; state=blocked:kind=permission shows "Needs you", a pop-up and the bottom-bar count |
| Sleep | machine "unreachable" after 4 to 8 s (ssh-proxy 503) |
| Wake after about 75 s asleep | reconnected by itself after 25.6 s |
| Wake after about 10 s asleep | reconnected after 7.3 s |
| Terminal across sleep | survived: same process, screen history kept |

Status format Herdr reads: ESC \] 7501 ; state=<idle|working|done|blocked|error>\[:kind=permission|question|auth\]\[:msg=…\] BEL.

Problems found:

* While asleep, the agent row keeps its last status, which is out of date.
* hc retries slower the longer a machine is gone, so reconnect after a wake can take about 25 s.
* Claude and Codex in the VM have no login, so real agents were not tested; the status was faked.
* hc warns "no systemd user manager here"; no harm seen.

Cleanup: machine removed, test VM deleted, `hc machine ls` empty. Follow-ups: hc in the VM image (Homemade platform work), TASK-10 (Add to Herdr), a stalled large stdin copy over `homemade ssh` (Homemade platform work).

## Notes from the run

* VM created with `--wait`: running after 3.2 s.
* `homemade ssh <vm> --no-input -- <cmd>` passes bytes cleanly both ways, with no banner. Raw bytes \\001\\002\\377 arrive intact; piped stdin reaches the remote command. The `--via` form works as written.
* VM: Linux x86_64, Ubuntu 26.04.1, user `homemade` with sudo and docker. `claude` and `codex` are in `/opt/homemade/tools-bin/`. No hc.
* `hc machine add --via ... --install` hung with no output for 4 min 46 s and was killed. Cause not found. A rerun on 18 Dec 2026 (HM-1625) took 7.6 s: `--install` copies an x86_64 Linux hc, not the Mac's arm64 one, and large stdin pipes over `homemade ssh` work up to 50 MB.
* Herdr's docs name the agent states but not the exact OSC 7501 byte format.

## Checklist

- [X] Create a test VM.
- [X] Check `homemade ssh` passes output cleanly.
- [X] Add the VM as a Herdr machine.
- [X] Check the status ring in Herdr.
- [X] Sleep and wake; check reconnect.
- [X] Remove the test VM and the machine entry.

Moved from Linear HM-1613 on 2 Dec 2026.
<!-- SECTION:DESCRIPTION:END -->
