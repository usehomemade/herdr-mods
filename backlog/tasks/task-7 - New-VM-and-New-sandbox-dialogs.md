---
id: TASK-7
title: New VM and New sandbox dialogs
status: In Progress
assignee: []
created_date: '2026-12-02T10:06:25Z'
updated_date: '2026-12-02T20:35:36Z'
labels: []
dependencies: []
ordinal: 7000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Problem

Creating a VM today means switching to a terminal or the dashboard. A Herdr user should do it from Herdr.

## Done means

* "New VM" dialog: project, name, branch, size, region, and "When it's ready" (open SSH, open the VM pane, or nothing). Maps to `homemade vm create --project --name --branch --size --region`.
* "New sandbox" dialog: start from the plain base image or a project's image, lifetime (1, 4, 8 or 24 hours), size, region. Maps to `homemade sandbox create --project-id --ttl-minutes --size --region`. Default lifetime 1 hour, like the API.
* The project starts as the `homemade use` default. The name field has the keyboard. Enter creates, Esc cancels.
* The dialog closes at once; the new row shows "starting".
* A toast says when it is ready (with SSH and Open preview) or failed (with Show details).

## Out of scope

* Template parameters (`--parameter-values`) beyond what the dialog shows.

## Checklist

- [ ] New VM dialog.
- [ ] New sandbox dialog.
- [ ] Ready and failed toasts.
- [ ] Test both on staging with `homemade-next`.

Moved from Linear HM-1618 on 2 Dec 2026.
<!-- SECTION:DESCRIPTION:END -->
