## What changed

<!-- One or two sentences: what changed and why. -->

## Docs / Plans / activity-log (mandatory per CLAUDE.md — check before requesting review)

- [ ] `documentation-maintenance` — updated the matching docs in this PR (or the change is docs-exempt: typo/rename only).
- [ ] `route-guides` — updated `docs/guides/routes/*.md` if any page/section behavior, save flow, or validation changed.
- [ ] `mobile-responsive` — reviewed native mobile UI (bottom sheets/nav, density, touch targets) if `ui/src/**` changed.
- [ ] `audit-logging` — emitted an `activity_log` event for any org/property/parking mutation, or the PR states `activity-log: N/A — <why>`.
- [ ] `plans-and-permissions` — considered Plans entitlements / Team RBAC for any new dashboard feature, or marked N/A.
- [ ] New analytics events added for any new user-facing feature (doc 28), or N/A.

## Screenshots

Required when this PR changes UI/UX. Pair Before and After for every changed surface
at 375 and 1440 (plus 768 if tablet layout changed). Publish review images on the
`evidence` branch and link them with `raw.githubusercontent.com` URLs. Do not commit the binaries to the PR branch.

### <Surface> · 375

**Before:**
**After:**

### <Surface> · 1440

**Before:**
**After:**

## Test evidence

- [ ] `bun run ci:quality` passes locally (lint, type-check, unit, edge, smoke E2E, build).
- [ ] Manually verified in the browser for UI changes (golden path + edge cases).
- [ ] UI/UX PRs include before and after screenshots (`ui-pr-screenshots.mdc`), or N/A because no user-visible surface changed.

<!-- Paste relevant command output, screenshots, or a short description of manual verification. -->

## UI evidence (`.cursor/rules/pr-ui-evidence.mdc`)

<!-- Required for any visible change in ui/src/**. Write "ui-evidence: N/A — <why>" when nothing visual changed. -->

ui-evidence:

- [ ] Cropped before/after composites for every changed screen (`--pair-out`), same route, role, data, viewport, crop and theme.
- [ ] Red box on every changed region, on both frames where the region exists (a new screen's before frame may be a 404 or previous entry point), numbered when there are several.
- [ ] Every box number explained below or in the table.
- [ ] `375` and `1280` captured when responsive behavior changed.
- [ ] Images published on the `evidence` branch and linked with `raw.githubusercontent.com` URLs, so they render in this PR. Release assets do not render inline.

| #   | Region | Before | After |
| --- | ------ | ------ | ----- |
|     |        |        |       |
