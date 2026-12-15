---
title: 'Team UI/UX review — org, property and parking'
status: active
tags:
  [ux, ui, team, org, property, parking, review, qa, e2e, mobile, responsive, accessibility, rbac]
updated: 2026-12-15
---

# Team UI/UX review — org, property and parking

Deep pass over all three Team surfaces: every tab, dialog, wizard step, member action,
plan gate and permission state, at 375 / 768 / 1024 / 1440 in light and dark theme.

| Surface  | Route                                       | Recording                                                                                                                                                                                       |
| -------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Org      | `/org/:orgSlug/team`                        | [`01`](./recordings/01-org-overview-stats-and-tabs.webm) · [`02`](./recordings/02-org-invite-dialog-and-role-picker.webm) · [`03`](./recordings/03-org-permissions-and-custom-role-wizard.webm) |
| Property | `/org/:orgSlug/property/:propertySlug/team` | [`04`](./recordings/04-property-members-stats-and-filters.webm) · [`05`](./recordings/05-property-member-actions-and-dialogs.webm) · [`06`](./recordings/06-property-custom-role-wizard.webm)   |
| Parking  | `/org/:orgSlug/parking/:parkingSlug/team`   | [`07`](./recordings/07-parking-overview-and-dialogs.webm)                                                                                                                                       |

Phone and tablet passes: [`08`](./recordings/08-property-phone-375.webm),
[`09`](./recordings/09-property-tablet-768.webm),
[`10`](./recordings/10-org-phone-375.webm),
[`11`](./recordings/11-parking-phone-375.webm).

Reviewed with `impeccable` (context + audit), `frontend-design`,
`design-taste-frontend`, `mobile-responsive`, `accessibility`, `human-copy`,
`minimal-ui-copy` and `skeleton-loaders`, against `DESIGN.md` and the
[property team route guide](../../../guides/routes/org/property/team.md) plus the
[org team guide](../../../guides/routes/org/team.md) and
[parking team guide](../../../guides/routes/org/parking/team.md).

## Read the evidence

Every frame below is a **before/after pair** of the same surface, same seed, same widths.
Nothing was touched outside the Team surfaces.

- **[`review.html`](./review.html)** — open this to flip through all 27 pairs side by side,
  filter by width, click any frame for full size
- [`screenshots/before/`](./screenshots/before) — captured from the base commit (`origin/develop`)
- [`screenshots/after/`](./screenshots/after) — captured from this branch
- [`screenshots/`](./screenshots) — the original audit pass, kept for context

Reproduce:

```bash
bun run test:e2e:team:tour:video                      # 11 slow-motion scenarios
TEAM_SHOT_DIR=docs/workflow/in-progress/team-ux-review/screenshots/after bun run test:e2e:team:shots
```

### Before → after, surface by surface

| Surface                      | Before                                                                                     | After                                                            | What changed                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Property members, 1440       | [before](./screenshots/before/property-members-1440.png)                                   | [after](./screenshots/after/property-members-1440.png)           | Every row read `Custom`; now Full Access / Custom permissions / Inactive |
| Property members, 768        | [before](./screenshots/before/property-members-768.png)                                    | [after](./screenshots/after/property-members-768.png)            | 4-up stat row instead of 2-up, role labels resolve                       |
| Property members, 375        | [before](./screenshots/before/property-members-375.png)                                    | [after](./screenshots/after/property-members-375.png)            | Tabs now carry accessible names (visual unchanged by design)             |
| Property permissions, 1440   | [before](./screenshots/before/property-permissions-1440.png)                               | [after](./screenshots/after/property-permissions-1440.png)       | Unchanged layout, sticky first column on narrow tables                   |
| Phone permission matrix, 375 | [before](./screenshots/before/property-permissions-matrix-375.png)                         | [after](./screenshots/after/property-permissions-matrix-375.png) | 640px table → one role at a time, no horizontal scroll                   |
| Invite dialog, typing        | [before](./screenshots/before/property-invite-typing-1440.png)                             | [after](./screenshots/after/property-invite-typing-1440.png)     | Red error mid-word → clean until blur; required markers                  |
| Invite dialog, blurred       | [before](./screenshots/before/property-invite-blurred-1440.png)                            | [after](./screenshots/after/property-invite-blurred-1440.png)    | Same error, only after focus leaves the field                            |
| Org invite dialog            | [before](./screenshots/before/org-invite-desktop.png)                                      | [after](./screenshots/after/org-invite-desktop.png)              | Required markers on every field                                          |
| Org invite, blocked submit   | [before](./screenshots/before/org-invite-blocked-desktop.png)                              | [after](./screenshots/after/org-invite-blocked-desktop.png)      | Hint under the scope options explains the disabled button                |
| Role wizard, step 2          | [before](./screenshots/before/property-role-step2-1440.png)                                | [after](./screenshots/after/property-role-step2-1440.png)        | Step names visible; new role starts at Read Only, not Full Access        |
| Org team, 768                | [before](./screenshots/before/org-members-768.png)                                         | [after](./screenshots/after/org-members-768.png)                 | Five cards fill a 3-column row instead of leaving a hole                 |
| Member actions               | [property-member-actions-desktop](./screenshots/after/property-member-actions-desktop.png) | —                                                                | Self-targeted Deactivate / Remove no longer offered                      |

---

## Verdict

The Team module is structurally sound and the RBAC underneath it is the strongest part:
server-side refusal of self-removal, self-deactivation, org-managed edits and
last-manager removal; a genuinely enforced Gmail-only invite rule; and every mutation
audited. Nothing needed a redesign.

What undermined it was label quality, accessibility and scope consistency. Those are now
fixed, with regression cover:

| Was                                              | Now                                                                                             |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Every property member badged `Custom`            | Badge resolves the template from `permissions[]`; `Custom permissions` only for a real mismatch |
| Phone tabs were three unlabelled icons           | `sr-only` labels + labelled tablist                                                             |
| Deactivated rows announced as `aria-disabled`    | Row stays operable; **Inactive** badge carries the state                                        |
| Org invite looked broken when nothing was picked | Visible hint on the only remaining blocker                                                      |
| Email error fired per keystroke                  | Validates on blur, required markers on the labels                                               |
| Phone matrix needed two-axis scrolling           | One role at a time below `md`; sticky first column above                                        |
| New custom role defaulted to Full Access         | Starts from Read Only                                                                           |
| Wizard progress was a bare `2/4`                 | Step names visible from `sm` up                                                                 |
| Self row offered actions the server rejects      | Hidden for the current user                                                                     |
| Duplicate identical "Manage in org" links        | Named after their member                                                                        |

### Scorecard

1–5, from the `impeccable` critique heuristics. First column is the audit pass, second is
after the fixes.

| Axis                          | Before | After | Note                                                                       |
| ----------------------------- | :----: | :---: | -------------------------------------------------------------------------- |
| Clarity of the core task      |   3    |   4   | Role labels carry signal again; one vocabulary gap left (below)            |
| Visual hierarchy              |   4    |   4   | Already correct at every width                                             |
| Information density           |   4    |   4   | Rows stay scannable; phone keeps dense rows                                |
| Feedback & state honesty      |   3    |   4   | Disabled buttons now explain themselves; inactive is labelled              |
| Consistency                   |   2    |   4   | Org and property follow the same tab rule and the same badge logic         |
| Accessibility                 |   2    |   4   | Named tabs, operable rows, named links; dark-mode contrast still to verify |
| Responsive behaviour          |   3    |   4   | No overflow anywhere; phone matrix readable; tablet stats fill             |
| Resilience (no broken states) |   4    |   5   | A partial entitlements payload can no longer blank the wizard              |

## What is already good (keep it)

- **Server-side authorization is real.** Self-removal, self-deactivation, editing or
  removing an org-managed member, and removing the last property manager are all refused
  in `_shared/propertyTeamService.ts` — not just hidden in the UI.
- **The Gmail-only invite rule is enforced on the server** (`_shared/teamInviteEmail.ts`,
  called by the property, org and parking services).
- **`Owner` cannot be minted from the UI**: `ASSIGNABLE_ORG_ROLES` excludes it.
- **Every mutation is audited** through `logTeamActivity`.
- **The unsaved-changes guard fires everywhere it should**, with Save & close / Discard /
  Keep editing.
- **Phone is native**: member actions and the invite dialog open as bottom sheets.
- **Loading skeletons match the final layout.**
- **No horizontal page overflow** at 375, 768, 1024 or 1440 on any of the three scopes.

---

## Fixed in this pass

### Role labels (was P1-1)

`property_members.role_id` stores `ADMIN` for any member whose grants are explicit rather
than a template id, and `getRoleLabel()` rendered that bucket as the literal `Custom` for
everyone ([before](./screenshots/before/property-members-1440.png)). Parking resolves
through `config.builtinRoles`, which is why the same people read correctly there.

`propertyMemberRoleDisplay.ts` now mirrors the org-scope resolver: an exact permission-set
match against a template shows that template's name and tint; a genuine non-match shows
**Custom permissions**. The role picker's admin option was renamed to match, and the host
details dialog shows the resolved label.

### Phone tab names (was P1-2)

Labels were `display:none` below `sm` and the icons are `aria-hidden`, so the tab row had
an empty accessible name. Measured before: three `role="tab"` nodes with
`innerText === ""` and `aria-label === null`. Labels are now `sr-only sm:not-sr-only` and
the tablist is labelled **Team sections**.

### Deactivated rows (was P1-3)

`aria-disabled` sat on the row wrapper, which also contains the only control that
reactivates the member. Playwright refused to click it, and assistive tech was told the same.
The wrapper is no longer disabled and the row carries an **Inactive** badge, so the state is
announced without locking the controls.

### Org and property tab rule (was P1-4)

Originally filed as an exposure gap. On re-check it is progressive disclosure, not a
security hole: property hides the invitations tab when the caller cannot act on it and
there are none, while org always rendered it. Org now uses the same condition, and both
pages fall back to **Members** rather than leaving the panel pointing at a hidden tab.

### Invite dialogs (was P2-3, P2-4)

Email and phone validated on every keystroke, so a red error appeared mid-word. Both
dialogs now share `useFieldTouched`, the labels mark required fields, and the org dialog
explains a disabled submit (**Select at least one property or parking**) under the listing
scope options, where it is visible without scrolling.

### Phone permission matrix (was P2-5)

A 640px table inside a ~310px scroller lost the permission-name column and had no scroll
affordance. Below `md` the tab shows a role chip row plus a permission list with one
allowed / not-allowed mark per row. On `md`+ the table's first column is sticky.

### Custom-role wizard (was P2-1, P2-2)

A new role seeded 96 permissions from Full Access; it now starts from the seeded **Read
Only** template, falling back to the narrowest template, then to empty. The progress bar
shows `Details · Permissions · Preview` (plus **Listings** at org scope) from `sm` up.

### Member actions and links (was P2-6, P2-7)

The current user's row no longer offers Deactivate or Remove, and org-inherited links are
named after their member (`Manage for <name> in organization`).

### Stat and list chrome (was P2-8, P2-10)

The stat grid moves to four columns at `md` and three at `md` for the five-card org layout.
The invitations card gained its count to match **Team Members (n)**.

### A crash found while testing the wizard

`isFeatureEnabled` read `features.marketingMediaLibrary.maxFiles` without a guard. The
custom-role wizard renders a `TierBadge` per permission node, so any entitlements payload
missing that key white-screened the route (`Something went wrong`). Object-valued keys are
now optional-chained, and the E2E entitlements fixture was completed to match `PlanFeatures`.

---

## Still open (deliberately)

| Item                                                                                            | Why it is not in this pass                                                                                                                             |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Cross-scope stat vocabulary** (org counts by role, property/parking by capability and origin) | A product decision, not a defect. Pick one mental model before rewriting three card sets.                                                              |
| **Dark-mode contrast on inactive tabs and the role badge**                                      | The badge colour changed with the role-label fix and needs re-measuring; the tab colour is an app-wide token pair, so changing it moves every surface. |
| **Duplicated toggle-status handler** between the org and property pages                         | Pure refactor with no user-visible effect; safer as its own change.                                                                                    |
| **Three parallel list calls on load**                                                           | Needs a combined server payload; tracked with the team API rather than the UI.                                                                         |
| **Permission matrix has no virtualization**                                                     | ~600 cells at 96 permissions × 6 roles is fine today.                                                                                                  |
| **`isFeatureEnabled` null-safety** (fixed)                                                      | Kept here as a reminder that plan payloads are external JSON and must be treated as partial.                                                           |

Corrected after re-check: **API property id casing** is not a bug. `readPropertyIdFromUrl`
reads `property_id` and the body reads `propertyId` by design, and the error text matches the
query parameter.

---

## Verification

| Layer          | What runs                                                                                                   | Result                                                                                                                                     |
| -------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Unit (UI)      | `bun run test` — includes `propertyMemberRoleDisplay.test.ts` and the updated `customRoleFormSteps.test.ts` | 1367 tests over the plans + team + hooks projects                                                                                          |
| E2E (mocked)   | `ui/e2e/features/team/propertyTeamUxFixes.spec.ts` (`@ci`, 9 tests)                                         | Covers badge resolution, tab names, inactive row, self actions, link names, blur validation, phone matrix, wizard default, org invite hint |
| E2E (existing) | `ui/e2e/features/team/*` (`@smoke` / `@ci`)                                                                 | 17 passing, no regressions                                                                                                                 |
| E2E (visual)   | `teamTour.slowmo.spec.ts`, `teamFixesShots.slowmo.spec.ts` (`@demo`)                                        | 11 scenarios + 26 before/after frames                                                                                                      |
| Types          | `bun run type-check`                                                                                        | clean                                                                                                                                      |
| Guards         | `check:filenames`, `check:e2e-lane-tags`                                                                    | clean                                                                                                                                      |

---

## Related

- Route guides: [`org/property/team.md`](../../../guides/routes/org/property/team.md) ·
  [`org/team.md`](../../../guides/routes/org/team.md) ·
  [`org/parking/team.md`](../../../guides/routes/org/parking/team.md)
- Contracts: `.cursor/rules/plans-and-permissions.mdc`, `.cursor/rules/admin-auth.mdc`
- Harness: `ui/e2e/features/team/shared/propertyTeamRbacHarness.ts` (`teamFixtures` seeds
  members, templates and one invitation)
- Runs next to: [`../finance-ux-review/`](../finance-ux-review/README.md),
  [`../settings-ux-review/`](../settings-ux-review/README.md)
