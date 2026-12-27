---
title: 'Property Dashboard — operator guide'
status: active
tags: [guides, routes, org, property]
updated: 2026-12-14
---

# Property Dashboard — operator guide

Route: `/org/:orgSlug/property/:propertySlug`

> **Status:** Documented

## Progress overview

| Section               | E2E save | Validation | Docs       | Notes                                                           |
| --------------------- | -------- | ---------- | ---------- | --------------------------------------------------------------- |
| Date range filter     | —        | —          | Documented | Week / Month / Year / Custom, `?from`/`?to`                     |
| Stat cards            | —        | —          | Documented | Same `StatCard` / `DashboardTrendStatCard` chrome               |
| Cash flow / breakdown | —        | —          | Documented | Same chart as Finance, sits right under the KPI row             |
| Board (ops-first)     | —        | —          | Documented | Attention/calendar, Messages/Rates, Marketing/Reviews, tx/maint |
| Loading skeleton      | —        | —          | Documented | Mirrors KPI + cash flow + board                                 |
| Needs attention card  | —        | —          | Documented | Blockers; swaps to Recent bookings when clear                   |
| Messages / Rates      | —        | —          | Documented | Inbox unread + next-5-open-nights rates                         |
| Marketing / Reviews   | —        | —          | Documented | Marketing Planner today + guest review pulse, even 2-up row     |
| Maintenance reminders | —        | —          | Documented | Board cell; pending/done + next reminders                       |
| View Property         | —        | —          | Documented | Opens the public listing in a new tab                           |
| Mobile shell          | —        | —          | Documented | v3 `AdminMobilePage` + AppBar, Today body, overlap date filter  |

---

## Overview

Single-property home page: date-range filter, **View Property**, period KPI cards, then an **ops-first board** — scoped to one property (period widgets use `?from`/`?to`).

Layout order:

1. **KPI row** — revenue, nights booked, occupancy, ADR (same `StatCard` / `DashboardTrendStatCard` chrome)
2. **Needs attention** (or Recent bookings when clear) **| Calendar** (`lg:grid-cols-2`) — blockers lead, right after the KPIs.
3. **Cash flow + Breakdown** (`lg:grid-cols-2`, when `finance:view`) — the exact same chart pair as the Finance page (`FinanceTransactionsChart`, `showBreakdown`), scoped to the selected period. Third row, right under Needs attention/Calendar.
4. **Ops-first board** (`lg:grid-cols-2`):
   - Messages (when `inbox:view`) | Rates: next 5 open nights (when `pricing:view`)
   - Marketing today (when `marketing:view`) | Reviews (when `reviews:view`)
   - Transactions | Maintenance

Every row from the KPI strip down is an even `lg:grid-cols-2` pair — no card spans both columns, so the board reads as one consistent rhythm top to bottom.

### Mobile (`max-lg`)

v3 native shell (`AdminMobilePage` + brand `AppBar`). Title is **Today**. Scope chip switches listing; Ask Kame is the app-bar trailing entry. **View Property** stays on the app bar. Tabs: **Today · Bookings · Inbox · Work · You** (Alerts under Inbox; modules under Work; account under You). No More sheet, no teal hero.

| Desktop capability         | Phone home                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------ |
| Date range (`?from`/`to`)  | Overlap `FloatingToolbar` + `BookingDateRangeFilter` (bottom sheet presets / custom) |
| KPI cards                  | `TodayMobileBody` → `MetricStrip` (revenue, occupancy, bookings, ADR)                |
| Today summary              | `TodaySummaryCard` (arrivals, checkouts, active, due)                                |
| Marketing today            | `PlannerTodayCard`                                                                   |
| Needs attention / recent   | `DashboardFinanceCalendarSection` → `DashboardAttentionCard` (full-width stack)      |
| Mini calendar              | Same section calendar card; **Open calendar** link to Pricing                        |
| Cash / breakdown charts    | Same section finance charts when `finance:view`                                      |
| Maintenance / transactions | Same section cards when permitted                                                    |
| Ask Kame                   | App-bar Kame button                                                                  |

Canvas order: summary + metric strip + planner, then the ops board stacked full-width (same reading order as desktop). Desktop (`lg+`) keeps `AdminPageHeader`, KPI cards, and `lg:grid-cols-2` board.

**Deep links:** KPI “Nights booked”, Needs attention / Recent bookings “View”, Rates cells, Finance chart “View”, Maintenance “View”, and Transactions “View” / “Add” must target **`propertySectionPath`** (`/org/:orgSlug/property/:propertySlug/…`), never bare `/bookings`, `/finance`, `/maintenance`, or `/analytics`.

---

## Date range

Uses **`BookingDateRangeFilter`** in the page header, backed by `useDateNavigation` + `useSyncDateRangeWithQuery`:

| Preset | Behavior                                                                                                                                              |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Week   | Sun–Sat, navigable with arrows                                                                                                                        |
| Month  | Current calendar month (default when the URL has no range)                                                                                            |
| Year   | Current calendar year                                                                                                                                 |
| Custom | Calendar popover — primary range selection, centered month grid; Apply in the footer (no overlapping date readout); **Back to presets** in the header |

URL params: **`?from=YYYY-MM-DD&to=YYYY-MM-DD`** — written back on any range change (`replace: true`, no history spam). If the URL has neither param on load, the page seeds the default period (`defaultDashboardPeriod()`, current month) into the URL.

---

## View Property

Header / hero action — opens the public listing (`/properties/:propertySlug`) in a new tab. On **`max-lg`**, an icon-only control beside the tenant switcher; on **`lg+`**, a labelled **View Property** button.

Calendar, form, messages, and stay guide live on **[[public-pages|Public Pages]]**, not in this header.

**Date range:** presets (“View by”) and custom calendar also use a bottom sheet on `max-lg`; desktop keeps anchored popovers.

---

## Needs attention

`DashboardAttentionCard` is a peer **surface card** on the ops rail (not a top strip). Sources (unchanged):

1. **Server attention items** — `dashboard-stats` `attention[]` (pending review, awaiting documents, check-ins/outs today, SD refunds, unpaid guest balance, low occupancy next 30 days; same rules as the org dashboard). **Low occupancy** opens property **Analytics** with the dashboard’s `from` / `to` (`resolvePropertyDashboardHref` maps `/analytics?…`). Other rows map the same way onto bookings, finance, and so on.
2. **Rejected external review** (client-only) — shown when `app_settings.external_reviews` includes any row with `moderationStatus = rejected` (`usePropertyRejectedExternalReviewsAttentionItem`); label **Review rejected** (or **Reviews rejected** + count); links to **Settings** → Socials → External reviews. Clears when the host deletes the review or edits and resubmits (back to pending).

Unified **divided list** (up to 5 rows): severity dot (rose / amber / sky), label, optional count on the right; setup-style rows without a count show a chevron. Header subtitle **Bookings & reviews** (matches Calendar / Maintenance / Transactions card headers). **View** links to period-scoped bookings; when any item is critical, an **urgent** summary chip appears under the header. **View all (+N more)** when more than five items.

When the list is **empty** (no server alerts and no rejected-review chips), the same board cell switches to **Recent bookings** — period check-ins from `dashboard-stats.recentBookings` (guest, stay dates, amount, status), linking into booking detail. Empty period: dashed **No bookings**. This keeps the Calendar | ops peer heights from looking hollow next to a tall calendar.

Parking dashboard still uses the legacy `DashboardAttentionStrip` chip row.

---

## Maintenance reminders

`DashboardMaintenanceRemindersCard` (right ops card on `lg+`; stacks under attention on mobile) loads period-scoped data:

| Piece          | Source                                                              |
| -------------- | ------------------------------------------------------------------- |
| Pending / done | `GET maintenance-summary` via `useMaintenanceSummary`               |
| Next reminders | Pending items from `GET maintenance-items` (up to 5, soonest first) |
| View           | Links to `/maintenance?from=&to=` (same dashboard period)           |

Empty state when there are no pending reminders in the period. Card still shows **0 pending / N done** when everything is completed.

---

## Rates (open nights)

`DashboardRatesPulseCard` (when `pricing:view`) lists the next open Asia/Manila nights from `property-pricing` (skips booked/blocked over a 60-day horizon, capped at **5 nights** — `DASHBOARD_OPEN_NIGHT_LIMIT`), as a single flat compact list (no week-bucket grouping, kept the card from towering). Tap a date or rate to open **Set nightly rate** (`PricingDateModal`) and save overrides via `property-pricing` without leaving the dashboard. Multi-select with the checkboxes, then **Set rate**. **Default** and optional **Smart** chips fill the input only (never auto-apply; the Smart chip hides below `sm` to keep rows from crowding). Header **Pricing** still opens the full calendar. Sync conflict chip (if any) sits above the list. Edit requires `pricing.rates:edit`.

## Stat cards

`DashboardStatCards`, four cards for the selected period (`kpis` from `dashboard-stats`) using the shared `StatCard` / `DashboardTrendStatCard` styling:

| Card                     | Source                | Notes                                                                                                |
| ------------------------ | --------------------- | ---------------------------------------------------------------------------------------------------- |
| **Total Revenue**        | `kpis.netProfit`      | Operating host net for check-ins in range; colored red when negative                                 |
| **Nights booked**        | `kpis.nightsBooked`   | Shown as **nights booked / period days** (e.g. `18 / 30`), links to `/bookings` scoped to the period |
| **Occupancy Rate**       | `kpis.occupancyRate`  | Percent, with point-change vs the previous equal-length period                                       |
| **Average Nightly Rate** | `kpis.avgNightlyRate` | PHP average rate across occupied nights in range                                                     |

All four show a trend indicator vs. the previous equal-length period, powered by `DashboardTrendStatCard`. KPI icon wells are muted. Colored icon wells remain on the Finance and Bookings pages only.

---

## Marketing today

`PlannerTodayCard` is a square **surface card** in the board, beside **Reviews** (when
`marketing:view`). It shows up to three Marketing Planner items for today with their time and
status, plus **Open plan** into `/org/:orgSlug/property/:propertySlug/marketing?plan=1&range=today`.

- Renders nothing when the property has no `marketingPlanner` plan feature, so it never becomes
  dashboard clutter for hosts who can't use it. Once entitled, it always keeps its board cell:
  loading shows row skeletons, an empty day shows a dashed **Nothing planned for today** state
  with an **Open plan** nudge, matching the other board cards' empty/loading chrome.
- A failed plan load also renders nothing; the dashboard never shows a planner error.
- Source: `marketing-planner?range=today`, the same query the Plan modal uses.

---

## Reviews

`DashboardReviewsPulseCard` (when `reviews:view`) pairs with **Marketing today** so that row
stays an even 2-up — guest sentiment at a glance instead of an orphan single card. Source:
`list-property-reviews` (`received` tab) via `usePropertyReviews`, the same read the Reviews page
uses.

- Header badges: average rating (`★ 4.5`, star icon + `summary.avgOverall`) and, when any
  received review has no host reply yet, an amber **N awaiting response** chip
  (`summary.dueCount`).
- Body: the latest 3 received reviews — star rating, guest name, review text (one line,
  truncated), and a **Reply** chip when that review still has no response. Tapping any row or
  **View** opens the full **Reviews** page.
- Empty state: dashed **No reviews yet** when the property has no received reviews at all.
- Deferred like Rates/Maintenance (`useAfterFirstPaint`) — not needed for the first frame.

---

## Cash flow + Breakdown

`DashboardFinanceCalendarSection` renders this pair in its own `lg:grid-cols-2` row right after Needs attention/Calendar, when `finance:view` — the exact same `FinanceTransactionsChart` the Finance page uses (`embedded`, `showBreakdown`, no longer the old cash-flow-only `showBreakdown={false}`). Cash flow (stay net, transactions, expenses over time) sits beside Breakdown (by category, with the All/Income/Expenses segmented filter), each at `lg:col-span-1`. **View** on Cash flow opens `/finance` with the same period.

## Board section (ops + signals + guest sentiment)

`DashboardFinanceCalendarSection` renders three stacked, equal **`lg:grid-cols-2`** rows (`items-stretch`), in this order. Growth attention (`low-occupancy`, calendar sync) is split onto Pricing via `splitDashboardAttentionItems`.

| Row | Cell            | Component                                                                           |
| --- | --------------- | ----------------------------------------------------------------------------------- |
| 1   | Needs attention | `DashboardAttentionCard` (ops rows only; Recent bookings when clear)                |
| 1   | Calendar        | `BookingCalendarView` (`variant="mini"`) + Name/Price toggle (single-month only)    |
| 2   | Cash flow       | `FinanceTransactionsChart` (`embedded`, `showBreakdown`) when `finance:view`        |
| 2   | Breakdown       | Same component's Breakdown card — All/Income/Expenses segmented filter              |
| 3   | Messages        | `DashboardMessagesPulseCard` when `inbox:view`                                      |
| 3   | Rates           | `DashboardRatesPulseCard` (sync conflicts + next 5 open nights) when `pricing:view` |
| 3   | Marketing today | `PlannerTodayCard` when `marketing:view`                                            |
| 3   | Reviews         | `DashboardReviewsPulseCard` (avg rating + latest reviews) when `reviews:view`       |
| 3   | Transactions    | `DashboardTransactionsDueCard` (**View** → `/finance`)                              |
| 3   | Maintenance     | `DashboardMaintenanceRemindersCard` (**View** → `/maintenance`)                     |

Row 3 is a single `lg:grid-cols-2` grid with six possible cells (Messages/Rates/Marketing/Reviews/Transactions/Maintenance) laid out two at a time in source order, each gated independently — so e.g. Reviews without Marketing just sits alone in its slot, matching the Messages/Rates pattern.

Empty states use a dashed panel (icon + title + short description). Maintenance empty state includes **Add Reminder** → `/maintenance`; Transactions empty state includes **Add Transaction** → `/finance` (same period query) — both use `outline-primary`.

List cards (Needs attention, Maintenance, Transactions) show at most **5** rows. When more exist, a bottom **View all (+N more)** link opens the matching module with the same period (`/bookings`, `/maintenance`, `/finance`). Header **View** links remain for one-tap navigation when the list is short. Transaction rows are two lines: label + amount, then category / due / status on one meta row.

Mini calendar: **fixed short day cells** (not square — keeps the card from towering over an empty Needs attention list) with the same occupancy overlay as bookings month view — status-colored stay bars sit inside the week (inset from the cell edges with a small bottom gap and lane spacing), spanning multi-night stays as one continuous band with status-tone borders. Bars pick the richest guest label that fits without ellipsis: **full name → first name → two-letter initials → single letter**. Price mode scales by viewport (`max-lg`), not by mini layout: **₱7,000 → ₱7k → 7k → hide** on the tightest phone cells. Dashboard mini on desktop keeps **₱7k** (with status dot) on short spans. Tap a day below `lg` to open a **day sheet** listing every stay that night with full status badges, then open a booking. **`lg+`** also uses the day rail for the same list. Days that exceed visible lanes show a **+N** chip; hover highlights every segment of that stay and shows a pricing-style tip. **Year** and custom ranges spanning more than one calendar month switch to the yearly dot grid (no stay pills); the Name/Price header toggle is hidden in those views because labels do not render. On single-month week/month/custom ranges, Name/Price toggle: **Price** shows the full stay total (`booking_rate`), not the per-night split. Each week fragment of a multi-week stay repeats the label when labels are shown. Compact mode omits the per-day count badge.

Initial page load uses `DashboardSkeleton` (`AdminSkeletons.tsx`) inside the same page header (title, subtitle, date control) as the loaded dashboard, so none of the three rows drop when the header appears. The skeleton mirrors the live layout top to bottom: KPI row, Needs attention / Calendar, Cash flow / Breakdown, then the rest of the board (`gap-2.5` / `lg:grid-cols-2`), compact calendar day placeholders at the same short fixed height, and header actions that match each card (Name/Price toggle, attention badge, View links, breakdown segment). Per-card refresh skeletons inside Maintenance / Transactions / Attention use the same row heights. Cash flow+Breakdown / Messages / Rates / Marketing / Reviews / Maintenance / Transactions cards are each omitted from the skeleton when the member lacks the matching `finance:view` / `inbox:view` / `pricing:view` / `marketing:view` / `reviews:view` / `maintenance:view` permission, matching the loaded board.

Cash flow / breakdown / transactions / calendar data still come from `finance-line-items`, `finance-bookings`, and `list-bookings` for the selected period. Tapping a stay bar opens that booking; tapping a day opens the day sheet (all stays that night).

---

## Host-facing knowledge

This is the home page for a single property. It starts with your period KPIs, then cash flow and its breakdown, then the calendar beside what needs attention, and the rest of the board for the dates you picked.

**Common host questions**

- Q: What is the Maintenance card?
  A: A short list of property reminders due in the selected period, with how many are still pending. Open **View** to manage all reminders.
- Q: What does "Nights booked" mean?
  A: It shows how many nights you had booked out of the days in the selected period (for example, 18 out of 30 nights), not a simple count of bookings.
- Q: What is the Rates card?
  A: Your next 5 open nights with the current price (and a Smart hint when available). Tap a night to set the rate here, or open **Pricing** for the full calendar and every open date.
- Q: What is the Marketing card?
  A: Today's Marketing Planner items, if you use the planner, with **Open plan** to build or review what to post from your booking calendar.
- Q: What is the Reviews card?
  A: Your average rating and the latest guest reviews, with a **Reply** tag on any review you haven't answered yet. Open **View** for the full Reviews page.
- Q: Can guests see this page?
  A: No, this is only visible to you and your team. Use **View Property** for the listing, or **Public Pages** for the calendar, form, messages, and stay guide.
- Q: Does changing the date range affect my actual bookings?
  A: No, changing the date range here only changes which period the numbers, maintenance list, and calendar reflect. It doesn't modify anything.
- Q: What does the calendar Price toggle show?
  A: The full booking amount for that stay (all nights added together), not the nightly rate. On phone the bars stay status-colored without names; tap the day to see who is staying.
- Q: Why don’t I see guest names on the phone calendar?
  A: Narrow cells would only show a few letters. Colored bars show booking status; tap the day for the full list with names and status badges.
- Q: A contract-expired reminder appeared. If I close it, will it come back?
  A: Yes after you refresh the page. Closing it only hides it while you keep using the dashboard.
- Q: Where do I open notifications or the AI assistant?
  A: Tap the Quick Access button at the bottom right. It slides up into a short toolbar for theme, notifications, the AI assistant (when available), messages, and Help & Support.

---

## API

| Action                      | Endpoint                                                              |
| --------------------------- | --------------------------------------------------------------------- |
| Dashboard KPIs + attention  | `GET dashboard-stats?property_id=&from=&to=`                          |
| Maintenance summary         | `GET maintenance-summary?property_id=&from=&to=`                      |
| Maintenance items           | `GET maintenance-items?property_id=&from=&to=`                        |
| Finance line items (period) | `finance-line-items` (via `useFinanceLineItems`)                      |
| Finance bookings (period)   | `finance-bookings` (via `useFinanceBookings`)                         |
| Mini calendar bookings      | `GET list-bookings?property_id=&from=&to=&showCompletedBookings=true` |
| Reviews pulse (received)    | `list-property-reviews?tab=received&...` (via `usePropertyReviews`)   |

---

## Implementation map

| Concern                                        | Path                                                                                  |
| ---------------------------------------------- | ------------------------------------------------------------------------------------- |
| Page                                           | `ui/src/features/dashboard/property/pages/DashboardPage.tsx`                          |
| View Property button                           | `ui/src/features/dashboard/property/components/ViewPropertyButton.tsx`                |
| Guest page paths                               | `ui/src/features/dashboard/property/lib/propertyGuestPublicPages.ts`                  |
| Needs attention card                           | `ui/src/features/dashboard/property/components/DashboardAttentionCard.tsx`            |
| Messages pulse                                 | `ui/src/features/dashboard/property/components/DashboardMessagesPulseCard.tsx`        |
| Rates pulse                                    | `ui/src/features/dashboard/property/components/DashboardRatesPulseCard.tsx`           |
| Maintenance card                               | `ui/src/features/dashboard/property/components/DashboardMaintenanceRemindersCard.tsx` |
| Stat cards                                     | `ui/src/features/dashboard/property/components/DashboardStatCards.tsx`                |
| Trend card primitive                           | `ui/src/features/dashboard/property/components/DashboardTrendStatCard.tsx`            |
| Marketing today card                           | `ui/src/features/dashboard/marketing/components/planner/PlannerTodayCard.tsx`         |
| Reviews pulse card                             | `ui/src/features/dashboard/property/components/DashboardReviewsPulseCard.tsx`         |
| Finance + calendar (+ cash flow/breakdown row) | `ui/src/features/dashboard/property/components/DashboardFinanceCalendarSection.tsx`   |
| Transactions due card                          | `ui/src/features/dashboard/property/components/DashboardTransactionsDueCard.tsx`      |
| Stats hook                                     | `ui/src/features/dashboard/property/hooks/useDashboardStats.ts`                       |
| Period resolution                              | `ui/src/features/dashboard/property/lib/dashboardPeriod.ts`                           |
| Rates helpers                                  | `ui/src/features/dashboard/property/lib/dashboardRatesPulse.ts`                       |
| Stats API                                      | `dashboard-stats` → `supabase/functions/_shared/dashboardService.ts`                  |
| Finance chart                                  | `ui/src/features/dashboard/finance/components/FinanceTransactionsChart.tsx`           |
| Mini calendar                                  | `ui/src/features/dashboard/bookings/components/BookingCalendarView.tsx`               |
| Calendar day sheet                             | `ui/src/features/dashboard/bookings/components/calendar/CalendarDaySheet.tsx`         |
| Pill label modes                               | `ui/src/features/dashboard/bookings/components/calendar/calendarPillLabel.ts`         |
| Mobile page shell                              | `ui/src/components/mobile/AdminMobilePage.tsx` + `components/mobile/native/AppBar`    |
| Today phone body                               | `ui/src/features/dashboard/property/components/TodayMobileBody.tsx`                   |

---

## Permissions

Route gate: property member with access (dashboard is the property home). Board widgets respect owning-module leaves:

| Widget / query                                    | Required permission  |
| ------------------------------------------------- | -------------------- |
| Cash flow + Breakdown row + Transactions due card | `finance:view`       |
| Maintenance reminders card                        | `maintenance:view`   |
| Messages pulse card                               | `inbox:view`         |
| Rates pulse card                                  | `pricing:view`       |
| Rates quick edit (modal save)                     | `pricing.rates:edit` |
| Marketing today card                              | `marketing:view`     |
| Reviews pulse card                                | `reviews:view`       |

Without the leaf, the card is omitted and its finance/maintenance/inbox/pricing/marketing/reviews queries stay disabled. Calendar / attention / KPI strip are not gated by those leaves.

---

## Testing

| Layer | Path / spec                                                                               | Manual |
| ----- | ----------------------------------------------------------------------------------------- | ------ |
| Unit  | `dashboardRatesPulse.test.ts`                                                             | —      |
| E2E   | `dashboardModulesSmoke.spec.ts` (`@ci`): shell smoke + Rates / ops board on property home | —      |

---

## Related docs

- [Route index](../../README.md)
- [Organization dashboard](../dashboard.md)
- [`docs/PROJECT.md`](../../../../PROJECT.md)
