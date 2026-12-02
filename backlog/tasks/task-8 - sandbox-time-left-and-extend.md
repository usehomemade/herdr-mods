---
id: TASK-8
title: sandbox time left and extend
status: In Progress
assignee: []
created_date: '2026-12-02T10:06:26Z'
updated_date: '2026-12-02T20:35:36Z'
labels: []
dependencies: []
ordinal: 8000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Problem

A sandbox deletes itself when its time runs out. Losing one by surprise loses work.

## Done means

* Each sandbox row shows minutes left, worked out from its expiry time once a minute.
* At 10 minutes (decided in TASK-1) the row turns amber and a toast offers "Keep 1 more hour" and "Let it end".
* The row menu and the E key offer 1 hour, 4 hours, 24 hours and "Delete now". Extending sets the time from now, up to 24 hours (`homemade sandbox extend <id> --ttl-minutes <n>`).
* An ended sandbox stays one minute as "ended" with its reason (deleted, expired or failed), then leaves.

## Out of scope

* "Show ended" for the last 24 hours, unless asked for.

## Checklist

- [ ] Countdown on rows.
- [ ] Warning toast.
- [ ] Extend menu and E key.
- [ ] Ended row.
- [ ] Test with a 15-minute staging sandbox.

Moved from Linear HM-1619 on 2 Dec 2026.
<!-- SECTION:DESCRIPTION:END -->
