---
title: 'Pricing & availability — UI/UX review and E2E coverage'
status: active
tags: [workflow, for-testing, pricing, uiux, testing]
updated: 2026-11-24
stage: for-testing
kind: plan
---

# Pricing & availability — UI/UX review and E2E coverage

Route: `/org/:orgSlug/property/:propertySlug/pricing`. Guide:
[`docs/guides/routes/org/property/pricing.md`](../../guides/routes/org/property/pricing.md).

Reviewed end to end at 375 / 768 / 1024 / 1440 against the rebased `develop` (status-tone
pills, adjacent-month tiles and the Smart quick-fill had already landed upstream). Everything
below is implemented; the remaining work is a human look at the before/after screenshots.

## Shipped

**Calendar**

- One-column stay fragments show the avatar only (phone and desktop), so a pill never reads
  "M M…". Two or more columns keep the guest name.
- Square day tiles start at `lg` instead of `sm`. A 768 tablet is dense like a phone (~52px
  rows) instead of 100px cells with a single price chip.
- The legend renders at every width (wraps on phone) instead of `hidden lg:flex`, so the
  holiday / custom / Smart / blocked icons are always explained.
- **Today** button appears whenever the visible month is not the current month.
- Month change dims the stale cells (`aria-busy`) instead of showing last month's prices as if
  they were current.
- Past unbooked nights are `aria-disabled` instead of `disabled`, so keyboard and screen-reader
  users can still read the historical price.
- The `+N` badge is no longer a clickable span inside the day button, and the hidden count is in
  the cell's accessible name.
- Arming a range announces "Start date selected. Select the end date." to assistive tech.

**Date modal**

- A range with more than one base rate says `Base rates differ: ₱3,500 and ₱4,000`.
- Every range shows `Total ₱X` for the typed rate.
- A holiday night names its rule (`Town Fiesta`), which touch users could never see in a tooltip.
- Members without `pricing.rates:edit` get **Manage dates** with Block / Unblock only. The rate
  input, Reset and Apply are gone, so nothing silently no-ops or returns a 403.

**Save flow**

- The scope options are a real `radiogroup` (arrow keys move, `aria-checked` is exposed) and the
  override checkbox states its consequence.
- **Save & leave** now opens the scope dialog instead of silently applying every future date.
  Cancelling keeps the host on the page with the edit intact.
- Save appears from the baseline diff, so typing a value back to the original removes it.

**Summary + guards**

- "Due at booking" replaces "Fixed fees" (the old card summed deposit + pet + parking, which no
  single booking pays).
- Custom dates counts the visible month, matching the grid.
- KPI cards use the compact density below `lg`, so the calendar is closer to the fold on phone.
- A weekend rate below the weekday rate is flagged (amber value + one-line warning).
- Failed loads keep the page header and offer **Try again**.

**Copy + polish**

- Page subtitle that restated the title removed. Card title is "Rates & availability".
- Smart Pricing no longer repeats its own name inside the panel.
- Copy button has one accessible name; channel rows no longer hide their visible status text
  from the accessible name; Remove is separated from Sync now.

## Verification

- `ui/e2e/features/dashboard/pricing/pricingModule.spec.ts` — 16 `@ci` cases.
- `ui/e2e/features/dashboard/pricing/pricingTour.slowmo.spec.ts` — `@demo` slow walkthrough.
- `ui/e2e/features/dashboard/pricing/pricingShots.spec.ts` — before/after capture
  (`PLAYWRIGHT_SHOTS_DIR=test-results/pricing-shots/<before|after> bun run audit:pricing-shots`).
- Unit: `pricingRangeSummary.test.ts`, `pricingCalendarLayout.test.ts` (+ the existing suite).

## Known, deliberately not changed

- Adjacent-month pads render a gray placeholder bar where the price would be (upstream design).
- A one-column stay fragment shows the avatar only at every width; two columns and up keep the name.
- The floating Quick Access button clears the last row via a phone-only spacer, not a shell
  change.
- Channel visibility still depends on the server's `connectableProviders` rollout gate.

## Manual QA

1. Set a custom rate for a Thu–Fri range and confirm the mixed-rate note and total.
2. As a block-only member, select dates: only Block / Unblock, no rate field.
3. Change the weekday rate, click a sidebar item, choose Save & leave, confirm the scope dialog.
4. Set weekend below weekday and confirm the warning.
5. Repeat 1–4 at 375px; confirm no horizontal scroll and the legend is readable.
