---
id: TASK-7
title: New VM and New sandbox dialogs
status: In Review
assignee: []
created_date: '2026-12-02T10:06:25Z'
updated_date: '2026-12-02T20:47:29Z'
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

## Result (2 December 2026)

New VM and New sandbox dialogs open from the + menu, the empty panel and the command palette. The VM dialog asks for project, name, branch, size, region and what to do when it is ready (open SSH, open the VM pane, or nothing; default nothing). The sandbox dialog asks for the project image, lifetime (1, 4, 8 or 24 hours, default 1 hour), size and region. Enter creates, Esc cancels. The dialog closes at once and the new row shows "starting". A toast says when it is ready (click opens SSH) or failed (click opens the VM pane). Tested on staging in a test copy (commits c45b759, 59c0bc0).

Not tested: typing in the fields, Tab between fields, clicking the choice chips.

Open:
- The CLI has no flag for the plain base image when a default project is set, so the sandbox dialog offers "Default" and each project.
- The CLI cannot read the `homemade use` default project, so the project starts as "Default".
- A toast holds one click action, so the ready toast opens SSH and names the preview host in its text.

Moved from Linear HM-1618 on 2 Dec 2026.
<!-- SECTION:DESCRIPTION:END -->
