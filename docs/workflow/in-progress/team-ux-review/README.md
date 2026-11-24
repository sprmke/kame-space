---
title: 'Team UI/UX review — org, property and parking'
status: active
tags:
  [ux, ui, team, org, property, parking, review, qa, e2e, mobile, responsive, accessibility, rbac]
updated: 2026-11-24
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

Run against the real local stack (seed `kame-homes` / `kame-home` /
`monaco-level-2-slot-27`), driven by
`ui/e2e/features/team/teamTour.slowmo.spec.ts` with `--project=chromium`, slow-mo and
video on. Reviewed with `impeccable` (context + audit), `frontend-design`,
`design-taste-frontend`, `mobile-responsive`, `accessibility`, `human-copy`,
`minimal-ui-copy` and `skeleton-loaders`, against `DESIGN.md` and the
[property team route guide](../../../guides/routes/org/property/team.md) plus the
[org team guide](../../../guides/routes/org/team.md) and
[parking team guide](../../../guides/routes/org/parking/team.md).

Re-run:

```bash
bun run test:e2e:team:tour:video   # 11 scenarios, ~2.5 min, needs ./dev.sh
```

Stills land in `test-results/team-audit/{desktop,tablet,phone}/`; the frames quoted below
are committed in [`screenshots/`](./screenshots).

---

## Verdict

The Team module is structurally sound. One model (members / invitations / roles), the same
three tabs at every scope, server-side authorization that actually refuses the bad
operations, a real unsaved-changes guard, and phone dialogs that are bottom sheets rather
than shrunken modals. The RBAC layer underneath is the strongest part of the module.

What undermines it is **label quality and scope consistency**, not layout:

- On the property team, **every single member is badged `Custom`**, including people who
  hold Full Access, Operations and Read Only. The parking team shows the same people with
  their real roles, so the property surface looks broken next to it.
- On a phone, the tab row is **three unlabelled icons with no accessible name at all**.
- The org surface **numbers its stats by role** while property and parking number theirs by
  capability and origin, so the same person is "Operations" on one page and "Team access"
  on another.
- A **deactivated member's row is announced as disabled**, including the button you need to
  reactivate them.

None of that needs a redesign. It needs the four P1 fixes below, then a short polish sweep.

### Scorecard

1–5, from the `impeccable` critique heuristics.

| Axis                          | Score | Note                                                                         |
| ----------------------------- | :---: | ---------------------------------------------------------------------------- |
| Clarity of the core task      |   3   | Three tabs, three scopes, one mental model — but role labels carry no signal |
| Visual hierarchy              |   4   | Stats → tabs → list → row actions reads correctly at every width             |
| Information density           |   4   | Rows stay scannable; phone uses dense rows and a sheet, not a table          |
| Feedback & state honesty      |   3   | Toasts and guards are good; disabled-submit and plan limits are unexplained  |
| Consistency                   |   2   | Role labels, stat models and tab gating all differ by scope                  |
| Accessibility                 |   2   | Phone tabs unnamed, row-level `aria-disabled`, unlabelled matrix scroll      |
| Responsive behaviour          |   3   | No page overflow anywhere; tablet stat grid and phone matrix need work       |
| Resilience (no broken states) |   4   | Empty, loading, plan-limited and error states all render honestly            |

## What is already good (keep it)

- **Server-side authorization is real.** Self-removal, self-deactivation, editing or
  removing an org-managed member, and removing the last property manager are all refused
  in `_shared/propertyTeamService.ts:797,905,915` — not just hidden in the UI.
- **The Gmail-only invite rule is enforced on the server** (`_shared/teamInviteEmail.ts`,
  called by the property, org and parking services), so the form is not the boundary.
- **`Owner` cannot be minted from the UI**: `ASSIGNABLE_ORG_ROLES` excludes it.
- **Every mutation is audited** through `logTeamActivity` (member removed, permissions
  changed, invitations, custom roles).
- **The unsaved-changes guard fires everywhere it should** — invite dialog
  ([frame](./screenshots/org-05-unsaved-guard.png)), host details, and the custom-role
  wizard, with Save & close / Discard / Keep editing.
- **Phone is native, not shrunk desktop**: member actions open a bottom sheet
  ([frame](./screenshots/property-phone-03-member-sheet.png)), the invite dialog is a
  sheet ([frame](./screenshots/property-phone-05-invite-sheet.png)), and search plus the
  role filter stack full width.
- **Loading skeletons match the final layout** — stat cards, tab row and member rows, not a
  spinner.
- **No horizontal page overflow** at 375, 768, 1024 or 1440 on any of the three scopes
  (measured `scrollWidth === clientWidth`).

---

## Findings

Severity: **P1** breaks a core task or trust; **P2** visible friction or inconsistency;
**P3** code hygiene. Every item was reproduced in the running app, not inferred.

### P1

#### P1-1 · Every property member is badged "Custom"

[`property-01-overview.png`](./screenshots/property-01-overview.png) — all seven rows show
a grey `Custom` badge. The same people carry `Full Access`, `Operations` and `Read Only` on
the parking team ([`parking-01-overview.png`](./screenshots/parking-01-overview.png)).

Cause: `getRoleLabel()` returns the literal `'Custom'` for the built-in property role id
`ADMIN` and for anything it cannot resolve (`propertyTeamRoles.ts:25-30`). Parking resolves
against `config.builtinRoles` instead, which is why it is correct there.

The same wrong label also appears in the role picker's admin fallback
(`RoleSelectOptions.tsx:110-116`) and in the host details dialog
([`property-06-host-details-dialog.png`](./screenshots/property-06-host-details-dialog.png)),
where the Role field reads `Custom`.

Fix: name `PROPERTY_ADMIN_ROLE_ID` (`Admin`), and when a member's permission set equals a
seeded template's set, show that template's name. Reserve `Custom` for a genuine mismatch.

#### P1-2 · Phone tabs have no accessible name

[`property-phone-01-overview.png`](./screenshots/property-phone-01-overview.png) — below
`sm` the tab labels are `display:none` and the icons are `aria-hidden`, so only three
glyphs remain. Measured at 375 px: three `role="tab"` nodes, `innerText === ""`,
`aria-label === null`, and the tablist aria snapshot is an empty `tablist:`.

Cause: `<span className="hidden sm:inline">` on each trigger
(`PropertyTeamPage.tsx:360-374`, `OrgTeamPage.tsx:353-367`, `ParkingTeamPage.tsx`).

Impact: WCAG 4.1.2 / 2.4.6. Screen reader users hear "tab" three times, and sighted users
have to guess whether the mail icon is invitations or messages.

Fix: `sr-only sm:not-sr-only` on the label span plus an `aria-label` on `SlidingTabsList`,
then a guard spec so it cannot regress.

#### P1-3 · A deactivated member's own controls report as disabled

`TeamMembersTab.tsx:292` puts `aria-disabled` on the row wrapper, and the only control that
reactivates that member lives inside it. After deactivating Demo Viewer, Playwright refuses
to click `Manage Demo Viewer` ("element is not enabled"), and assistive tech is told the
same thing.

Fix: drop `aria-disabled` from the row. `opacity-55` plus the status badge already carry
the state.

#### P1-4 · Org and property gate the tabs differently

Property hides Invitations and Permissions unless the caller holds the matching permission
(`PropertyTeamPage.tsx:364-375`). Org always renders all three, with no
`org.team.members:view` / `org.team.roles:view` check (`OrgTeamPage.tsx:349-367`), so any
org member who can open the hub can read the full permission matrix.

Fix: mirror the property conditional rendering and add the missing `:view` leaves.

### P2

#### P2-1 · A new custom role starts with Full Access selected

`defaultBaselineRolePermissions()` seeds 96 permissions, and "Based on" defaults to Full
Access ([`org-08-role-step-2.png`](./screenshots/org-08-role-step-2.png)). One mis-click and
a new role silently outranks what the operator intended. Start blank or from the most
limited template, and show a live "N permissions selected" beside Next.

#### P2-2 · Wizard progress shows a number, not the steps

`CustomRoleFormDialog` passes labels to `SegmentedStepProgress` but only `2/4` is visible.
The dialog is 48 rem wide with room for `Details · Listing access · Permissions · Preview`.
Not knowing how much work remains is the main reason a four-step wizard gets abandoned.

#### P2-3 · The org invite opens in an invalid state with no explanation

Default role scope is inherited (`orgRoleListingDefaults`), so the form opens on "Choose
listings" with 0/1 properties and 0/1 parkings selected
([`org-03-invite-dialog.png`](./screenshots/org-03-invite-dialog.png)). Submit is correctly
disabled (`OrgInviteMemberDialog.tsx:79-89`) but nothing says why, so the button just looks
inert.

Fix: inline "Select at least one property or parking", or default to All listings.

#### P2-4 · Email validation fires on every keystroke

`teamInviteEmailLooksInvalid(form.email)` runs on each `onChange`
(`InviteMemberDialog.tsx:67`, `OrgInviteMemberDialog.tsx:84`). Typing
`new.host@example.com` shows a red error mid-word
([`org-04-invite-role-picker.png`](./screenshots/org-04-invite-role-picker.png)). Validate
on blur and submit; keep the `aria-invalid` wiring.

#### P2-5 · The phone permission matrix needs two-dimensional scrolling

The matrix is `min-w-[640px]` inside an `overflow-x-auto` card; at 375 px the scroller is
309 px wide, so the permission name scrolls out of view while you read a role column, and
nothing signals that more columns exist
([`a11y-property-phone-matrix.png`](./screenshots/a11y-property-phone-matrix.png),
measured `tableWidth 640 / scrollerWidth 309`).

Fix: on phone, one role at a time (role chips + permission list), or a sticky first column
with an edge fade.

#### P2-6 · Identical link names on every org-inherited row

`OrgManagedMemberLink.tsx:44-51` renders `Manage in org` on each org-inherited row with no
member in the name — three identical links in one list.

Fix: `aria-label={`Manage ${member.name} in organization`}`.

#### P2-7 · Destructive actions offered where the server will refuse

A property admin who is also a direct property member sees Deactivate and Remove on their
own row; both are rejected server side, so the confirm dialog ends in an error toast. Hide
those two items on the current user's row and keep the server guard.

#### P2-8 · The tablet stat grid stays 2-up

`TeamStatsCards.tsx:36` is `grid-cols-2 lg:grid-cols-4`, so 768–1023 px renders four cards
at ~350 px each with large dead space, while the tab row above is already desktop
([`property-tablet-02-permissions.png`](./screenshots/property-tablet-02-permissions.png)).

#### P2-9 · The three scopes count different things

| Scope    | Stat cards                                                     |
| -------- | -------------------------------------------------------------- |
| org      | Total · Full Access · Operations · Read Only · Pending Invites |
| property | Total · Team access · Pending Invites · From Organization      |
| parking  | Total · Team access · Pending Invites · From Organization      |

Same page title, three vocabularies. Reading "Operations" at org level and "Team access" at
property level for the same person is a small but repeated tax. Pick one vocabulary, or make
the difference explicit.

#### P2-10 · Invitation list chrome is inconsistent

`Team Members (7)` carries a count; `Pending Invitations` does not, and the empty invitations
card is ~400 px tall for one line of text
([`property-07-invitations.png`](./screenshots/property-07-invitations.png)).

#### P2-11 · Dark mode is legible but thin in two places

Inactive tab labels and the `Custom` role badge sit close to the 4.5:1 floor on the dark
canvas ([`a11y-property-dark-members.png`](./screenshots/a11y-property-dark-members.png)).
Worth confirming with a contrast check while fixing P1-1, since the badge colour changes
anyway.

### P3

1. `useFeatureGate('teamManagement')` is called with its result discarded
   (`PropertyTeamPage.tsx:78`, `OrgTeamPage.tsx:74`). It reads like the page gate but only
   emits an analytics event; the real limit is `teamInviteCapacity` from the API.
2. `TeamMembersTab.tsx:113-117` throws during render when the org context is missing, which
   escalates a routing problem into the app-level error boundary.
3. The toggle-status handler is duplicated in the org and property pages, including its own
   `toast.success`, while the mutation also toasts failures.
4. `teamInviteCapacityKnown` holds a `boolean | undefined`, not a "known" flag, and
   `undefined` is treated as "not allowed" by `TeamInviteTierBadgeAnchor`, so the button
   looks plan-blocked before the payload lands.
5. `readTeamPropertyId` reads `propertyId` from the body but `property_id` from the URL, and
   the error text says `property_id` either way (`propertyTeamService.ts:82-98`). A PATCH
   that supplies only `?property_id=` fails with "property_id is required".
6. The page issues three parallel list calls (members, invitations, custom roles) that are
   always needed together; one combined payload would drop two round trips on cold load.
7. The permission matrix renders every permission × every role with no virtualization;
   ~600 cells at 96 permissions × 6 roles today.

---

## Security review

No blocking findings.

| Check                                   | Result                                                     |
| --------------------------------------- | ---------------------------------------------------------- |
| Self-remove / self-deactivate           | Blocked server side; UI does not pre-empt it (P2-7)        |
| Remove the last property manager        | Blocked server side                                        |
| Edit / remove an org-assigned member    | Blocked server side, and hidden in the UI for org rows     |
| Assign Owner via invite                 | Not offered (`ASSIGNABLE_ORG_ROLES` excludes `OWNER`)      |
| Gmail-only invite rule                  | Enforced server side, not only in the form                 |
| Cross-property access via `property_id` | Every verb goes through `verifyPropertyAccess`             |
| Activity logging                        | `logTeamActivity` on member, permission and role mutations |
| Permission matrix exposure at org level | Too broad — see P1-4                                       |

One product decision to revisit: Gmail-only invites exclude Yahoo and Outlook hosts, which
are common in this market. That is a deliberate v1 constraint, but the only place a host
learns it is an error after typing a full address. Say it before they fill the form.

---

## Suggested fix order

1. **P1-1, P1-2, P1-3** — role labels, tab names, row `aria-disabled`. Small, contained,
   highest impact. Add a guard spec with each.
2. **P1-4** — org tab gating.
3. **P2-3, P2-4, P2-7** — form state and action availability; a few lines each.
4. **P2-2, P2-5** — wizard step labels and the phone permission layout; the two biggest
   remaining UX wins.
5. **P2-1, P2-8, P2-9, P2-10, P2-11** and the P3 list as one follow-up sweep.

---

## Related

- Route guides: [`org/property/team.md`](../../../guides/routes/org/property/team.md) ·
  [`org/team.md`](../../../guides/routes/org/team.md) ·
  [`org/parking/team.md`](../../../guides/routes/org/parking/team.md)
- Contracts: `.cursor/rules/plans-and-permissions.mdc`, `.cursor/rules/admin-auth.mdc`
- Tour: `ui/e2e/features/team/teamTour.slowmo.spec.ts` (`@demo`), harness in
  `ui/e2e/features/team/shared/teamTourHarness.ts`
- Runs next to: [`../finance-ux-review/`](../finance-ux-review/README.md),
  [`../settings-ux-review/`](../settings-ux-review/README.md)
