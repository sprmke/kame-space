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
at 375 and 1440 (plus 768 if tablet layout changed). Upload review images to the
`agent-evidence` release. Do not commit the binaries.

CI needs an image link under Before and a different one under After. If nothing renders
differently, replace the blocks below with one line: `ui-evidence: N/A, <why>`. For a new
page with no before screen, add that line and keep the After shots.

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
