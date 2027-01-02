# Skeleton loaders

Loading UI must mirror the **layout that appears after data loads**, on phone and desktop. Generic spinners and full-page swaps that hide chrome are reserved for pre-shell gates only.

## Invariants

1. **Chrome stays mounted.** Page hero (`AdminMobilePage` / `AdminPageHeader`), nav, sidebars, and marketing footer stay visible. Only the **data region** shows a skeleton.
2. **Shape matches content.** Reuse domain skeletons from `ui/src/components/skeletons/` (or add a sibling module). Do not reuse unrelated dashboards (e.g. property dashboard skeleton on org analytics).
3. **Default view.** The skeleton shows the page's default view: default tab (org Plans opens on **Plans** / Choose your plan), default list mode (org listings follow `defaultOrgListingViewMode`: list under 5 items, table at 5+ on desktop, grid at 5+ below `lg`), bookings `?view=` (table on desktop, cards on phone).
4. **Route skeletons carry page chrome.** Page chrome is rendered by the lazy page, so route skeletons render the same `AdminMobilePage` (title, subtitle, `titleId`, `dense`, `className`, date-filter overlap placeholder, desktop header actions) as the loaded page. Without it the hero and header jump when the chunk resolves.
5. **State-aware fallbacks.** Show a skeleton only on the first load (`isLoading && !data`); cached data stays on screen during refetches so a refresh never replaces a populated page. Match the page's default/selected state (`?view=`, default tab, section nav, **empty vs list**). A list that ends as a mascot empty must not load as fake rows.
6. **Cheap by construction.** Skeletons are static markup: no timers, observers, fetches, or shared query subscriptions. They reuse the same `StatCardSkeleton` / table / card primitives as the loaded page so metrics and spacing line up at 375, 768, and 1024px+.
7. **Static-first.** Fixed labels, titles, subtitles, descriptions, section/card headings, tab labels, column headers, legend labels and known icons are rendered immediately, never skeletonized. Skeletons cover only async values, rows, media, charts and permission-gated actions. `StatCardSkeleton` takes `title` + `icon` (+ `changeLabel` / `footer`) for exactly this reason.
8. **Admin tables share one grid.** List tables that load through `AdminDataTable` must skeleton with that same table shell (`AdminTableHeadRow` + `AdminTableTh` / `AdminTableActionsTh` + `adminTableCell` breakpoints). Do not invent a parallel flex row of fixed pixel widths — that is what made Finance / Bookings skeletons jump when rows arrived. Reviews already follow this pattern (`ReviewsTableSkeleton`); Finance ledger (`FinanceStaysTableSkeleton`), Bookings (`BookingsTableSkeleton`), Maintenance reminders (`FinanceOperatingTabSkeleton`), and recurring-series modals do too. Trailing action columns use a visible **Actions** (or **Open** / **Review**) header via `AdminTableActionsTh`, never an empty `sr-only` band.

## Route registry

| Mechanism                                     | Role                                                                                                                                                                                                  |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RouteSkeletonBoundary`                       | Wraps lazy route chunks + provides skeleton to `Suspense` and permission guards (`ui/src/components/skeletons/RouteSkeleton.tsx`).                                                                    |
| `propertyRoute` / `orgRoute` / `parkingRoute` | Third argument: eager skeleton node (`ui/src/features/dashboard/org/routes/guards.tsx`). `RouteSkeletonProvider` wraps the permission guards, so guard loading and the chunk `Suspense` both show it. |
| `RouteSkeletons.tsx`                          | Named `*RouteSkeleton` exports wired from dashboard route modules.                                                                                                                                    |
| `SuperAdminRouteSkeletons.tsx`                | Super-admin `*RouteSkeleton` exports, loaded with the lazy `/admin/*` route tree.                                                                                                                     |
| `RouteGuardLoading`                           | In-shell guards: `useRouteSkeleton()` or fallback `RouteGuardSkeleton`.                                                                                                                               |
| `RouteGuardSkeleton`                          | **Pre-shell only** (auth, onboarding, org selector, accept invite).                                                                                                                                   |
| `MarketingRouteSuspenseFallback`              | Path-aware marketing `Suspense` fallback (`MarketingRouteFallback.tsx`).                                                                                                                              |
| `GuestAccountRouteSuspenseFallback`           | Account area `Suspense` fallback (sidebar stays mounted).                                                                                                                                             |
| `useOrgListingSkeletonView`                   | Default org listing view for skeletons from cached property / parking lists (read-only, never fetches).                                                                                               |

Super-admin lazy routes use `superAdminRoute(page, skeleton)` in `ui/src/features/dashboard/super-admin/routes/SuperAdminRoutes.tsx`. That whole `/admin/*` tree loads as one lazy chunk (`super-admin/routes/index.tsx` mounts it), so its route skeletons live in `SuperAdminRouteSkeletons.tsx`, not `RouteSkeletons.tsx`, and stay out of the guest entry. On the first `/admin` visit `RouteGuardSkeleton fullScreen` shows while that chunk loads, then the page's own route skeleton.

Marketing Trends adds two in-component skeletons rather than route skeletons, because the page chrome is already mounted: `TrendingRail` shows a real `Trending today` LazySkeleton row of three chips while the list loads, and `TrendsSheet` shows five topic-row skeletons inside the sheet. Both keep the labels and the tabs fixed and skeleton only the async rows.

The `/for-hosts` fee calculator (`V5BookingFees`) also uses in-component skeletons: the slider, the night cards and every Airbnb amount render at once, and only the live Pro price and the figures derived from it (the headline, the Kame Pro fee and **You get** amounts, the savings figure, the night card labels) are skeletons on first load. The previous `V5Fees` calculator, kept for switching back, follows the same rule for its plan prices.

`SuperAdminMarketingTrendsRouteSkeleton` covers `/admin/marketing-trends` (real title, run-now action, card list body).

Weekly ops reports use two route-specific skeletons: `SuperAdminOpsReportsRouteSkeleton` (real title + **Generate now**, five report rows) and `SuperAdminOpsReportDetailRouteSkeleton` (real title + back link, four fixed severity labels, finding cards).

Nested layouts with lazy children keep their own `Suspense` around `<Outlet />` so switching sections does not unmount the layout (Help & Support: `HelpSupportSectionSkeleton`).

## Module map (eager skeletons)

| File                                | Domains                                                                                                                                                               |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AdminSkeletons.tsx`                | Shared admin primitives, list toolbar, bookings, finance, settings nav, listings, org dashboard, plans, team, reviews (tab-aware table/cards/empty), guest inbox      |
| `OrgListingSkeleton.tsx`            | Org Properties / Parkings page body, org listing table / grid / list views (inventory + analytics variants)                                                           |
| `AnalyticsSkeleton.tsx`             | Org + property analytics                                                                                                                                              |
| `AnnouncementsSkeleton.tsx`         | Host announcements list / detail body                                                                                                                                 |
| `BookingsExtrasSkeleton.tsx`        | Stage KPI strip, kanban                                                                                                                                               |
| `FinancePageSkeleton.tsx`           | Property/parking Finance and Maintenance data regions (KPIs, cash-flow / breakdown, toolbar, responsive ledger view)                                                  |
| `NotificationsSkeleton.tsx`         | Property/parking Notifications hub — four KPI cards, Activity/Telegram tab bar, activity rows                                                                         |
| `MarketingSkeletons.tsx`            | Marketing Studio — library, template browser, AI Studio home + conversation, themes, publish history, and design/video/calendar editor chrome                         |
| `PricingSkeleton.tsx`               | Property/parking pricing body — real-month week rows with day + price cells and muted adjacent-month pads, property fee rows, parking payout lines + direct-link card |
| `ParkingSkeleton.tsx`               | Parking dashboard (KPI + Cash flow / Breakdown / Calendar / Transactions grid matching `ParkingDashboardCalendarSection`), booking detail                             |
| `GuestMarketingSkeleton.tsx`        | Property detail, development detail, browse grids, account gate, property chat                                                                                        |
| `HelpSupportSkeleton.tsx`           | Help & Support page (module nav, intro, FAQs / guides / tickets), documentation topics                                                                                |
| `TicketsWorkspaceSkeleton.tsx`      | My Tickets workspace — empty chrome (no title / New) or list + thread chrome with **My Tickets**; driven by cached count / session layout hint                        |
| `SuperAdminSkeletons.tsx`           | List/overview/audit bodies, settings cards, card lists, host detail, organization hub                                                                                 |
| `AiAssistantSkeleton.tsx`           | AI assistant panel chunk                                                                                                                                              |
| `GuestPageSkeletons.tsx`            | Guest form page                                                                                                                                                       |
| `GuestAccountSkeletons.tsx`         | Profile form (incl. ID verification), Help home (mascot + topics), empty-state mascot chrome, favorites grid, trips rows, voucher wallet                              |
| `ImportWizardSkeleton.tsx`          | Import wizard commit step                                                                                                                                             |
| `TemplateWorkbenchSkeleton.tsx`     | Property Templates workbench — library rail (search, grouped rows) beside the editor pane; rail only below `lg`                                                       |
| `PropertyListingStatusSkeleton.tsx` | Property Settings → Listing status card (badge, actions, optional delete row) and lifecycle confirm sheet bodies while impact loads                                   |

### Tickets workspace state

My Tickets (Help & Support + guest `/account` tickets) keys its skeleton to empty vs list:

| State                                  | Skeleton                                                                                     |
| -------------------------------------- | -------------------------------------------------------------------------------------------- |
| Cold load / known empty for this scope | `TicketsWorkspaceSkeleton` `layout="empty"` (centered empty chrome, no **My Tickets** title) |
| Cached or prior visit had tickets      | `TicketsWorkspaceSkeleton` `layout="list"` (title + rows + desktop thread pane)              |
| Ready                                  | Real empty state or ticket list                                                              |

Layout hint: `ticketsWorkspaceLayout.ts` (sessionStorage per ticket scope).

### Guest account lists (empty vs list)

Sparse account pages (Favorites, Trips, Vouchers, Messages, Reviews tabs) and Help share
`guestAccountListLayout.ts`. Cold default is **empty** for sparse lists and **list** for Help
(topic catalog). Empty loads use `GuestAccountEmptyStateSkeleton` with the page mascot pose;
list loads use the matching grid/row skeleton. `GuestAccountRouteSuspenseFallback` reads the
same session hints.

| Page              | Empty pose       | List skeleton                                                           |
| ----------------- | ---------------- | ----------------------------------------------------------------------- |
| Favorites         | `favorites`      | `GuestFavoritesPageSkeleton`                                            |
| Trips             | `arrival`        | `GuestTripsPageSkeleton`                                                |
| Vouchers          | `voucher`        | `GuestVouchersPageSkeleton`                                             |
| Messages          | `guest-inbox`    | hub row + thread chrome                                                 |
| Reviews (per tab) | `guest-review`   | `GuestReviewsPageSkeleton`                                              |
| Help              | n/a (catalog)    | `GuestAccountHelpPageSkeleton` (real Help title + mascot + topic tiles) |
| Tickets           | (tickets helper) | `TicketsWorkspaceSkeleton`                                              |

### Reviews list state

The reviews feed keys its body skeleton to the active state, not one generic table:

| State                            | Skeleton                                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `?tab=received` / `written`      | `ReviewsTableSkeleton` with Guest, Listing (org), Rating, Review, Response/Host again, Stay/Submitted labels |
| `?tab=to_write`                  | `ReviewsTableSkeleton` with Guest, Listing (org), Stay, Window                                               |
| `?view=card` / below `lg`        | `ReviewsCardGridSkeleton`                                                                                    |
| Tab known empty from the summary | `ReviewsEmptySkeleton` (empty-state shape, no implied rows)                                                  |

Switching tabs while the previous response is still cached shows the destination tab's
skeleton instead of the old tab's rows (`reviews.data.tab !== tab && isFetching`).

## Static vs async (what gets a skeleton)

| Render immediately                                               | Skeleton only                                                 |
| ---------------------------------------------------------------- | ------------------------------------------------------------- |
| Page title / subtitle, section & card headings, descriptions     | Stat values, deltas, counts, amounts, names, emails, statuses |
| Stat card labels, known icons, trend captions (`vs last period`) | Async rows / cards / messages / timeline clips                |
| Tab labels, nav labels, column headers, legend labels            | Chart plots, donuts, calendar bodies, media previews          |
| Field labels, button labels, empty-state copy                    | Permission-gated actions that may not exist                   |
| Known dates/months/day numbers, fixed static list counts         | —                                                             |

`StatCardSkeleton` accepts `title`, `icon`, `changeLabel` and `footer` so KPI labels and icons are
real text from the first paint. `AppSettingsNavLayoutSkeleton` accepts `navLabels`
(add a new settings section there too, such as organization **Agent access**);
`SuperAdminAdminListBodySkeleton` accepts `metricTitles`; pricing/marketing skeletons render
month labels, day numbers, tab names and editor rail labels immediately.

Org AI settings → What the AI knows (`AgentMemoriesGroup`) loads as a group heading bar and two
note rows the size of a loaded note (a text line and the type badge), inside the real group title.
The AI agents card above it (`OrgAgentSettingsGroup`) loads with the real Enable toggle label and
each action's real label, and skeletons only the switch and the pickers.

## Route → skeleton map (dashboard + super admin)

Every lazy dashboard route renders a route skeleton while its chunk loads and a body skeleton on
first data load. Both use the same page chrome, so nothing jumps when the chunk or query resolves.

| Route                                     | Route skeleton                             | Body skeleton                                                                                               |
| ----------------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `/org/:orgSlug/dashboard`                 | `OrgDashboardRouteSkeleton`                | `OrgDashboardSkeleton`                                                                                      |
| `/org/:orgSlug/bookings`                  | `OrgBookingsRouteSkeleton`                 | `BookingsStageSummarySkeleton` + list view                                                                  |
| `/org/:orgSlug/decisions`                 | `OrgDecisionsRouteSkeleton`                | `DecisionsPageBodySkeleton` (real tab labels + decision cards)                                              |
| `/org/:orgSlug/reviews`                   | `OrgReviewsRouteSkeleton` (tab/view-aware) | `ReviewsPageSkeleton` → `ReviewsTableSkeleton` / `ReviewsCardGridSkeleton` / `ReviewsEmptySkeleton`         |
| `/org/:orgSlug/settings`                  | `OrgSettingsRouteSkeleton`                 | `AppSettingsNavLayoutSkeleton`                                                                              |
| `/org/:orgSlug/properties` · `parkings`   | `OrgProperties/ParkingsRouteSkeleton`      | `OrgListingPageSkeleton`                                                                                    |
| `/org/:orgSlug/team`                      | `OrgTeamRouteSkeleton`                     | `TeamPageSkeleton`                                                                                          |
| `/org/:orgSlug/plans`                     | `OrgPlansRouteSkeleton`                    | `PlansPageSkeleton`                                                                                         |
| `/org/:orgSlug/analytics`                 | `OrgAnalyticsRouteSkeleton`                | `OrgAnalyticsSkeleton`                                                                                      |
| property `dashboard`                      | `PropertyDashboardRouteSkeleton`           | `DashboardSkeleton` (KPIs + ops board: attention, calendar, Messages, Rates, cash flow)                     |
| property `bookings`                       | `PropertyBookingsRouteSkeleton`            | `BookingsListBodySkeleton` (table / cards / calendar / kanban, cards below `md`)                            |
| property `bookings/:bookingId`            | `PropertyBookingDetailRouteSkeleton`       | `BookingDetailPageSkeleton`                                                                                 |
| property `notifications`                  | `PropertyNotificationsRouteSkeleton`       | `NotificationsPageBodySkeleton`                                                                             |
| property `templates`                      | `PropertyTemplatesRouteSkeleton`           | `TemplateWorkbenchSkeleton`                                                                                 |
| property `settings`                       | `PropertySettingsRouteSkeleton`            | `AppSettingsNavLayoutSkeleton`                                                                              |
| property `finance`                        | `PropertyFinanceRouteSkeleton`             | `FinancePageBodySkeleton` (view-aware)                                                                      |
| property `maintenance`                    | `PropertyMaintenanceRouteSkeleton`         | `MaintenancePageBodySkeleton` (view-aware)                                                                  |
| property `decisions`                      | `PropertyDecisionsRouteSkeleton`           | `DecisionsPageBodySkeleton`; in-page refetch keeps the tabs and swaps only `DecisionsListSkeleton`          |
| property `pricing`                        | `PropertyPricingRouteSkeleton`             | `PricingPageBodySkeleton` (4 stats, real month weeks, 5 fee rows)                                           |
| property `analytics`                      | `PropertyAnalyticsRouteSkeleton`           | `PropertyAnalyticsSkeleton`                                                                                 |
| property `marketing`                      | `PropertyMarketingRouteSkeleton`           | State-aware: library / template browser / AI home / AI conversation / themes / design·video·calendar editor |
| property `team` · `reviews`               | `PropertyTeam/ReviewsRouteSkeleton`        | `TeamPageSkeleton` · `ReviewsPageSkeleton` (tab/view-aware)                                                 |
| property `inbox`                          | `PropertyInboxRouteSkeleton`               | `InboxPageSkeleton`                                                                                         |
| property `public-pages`                   | `PropertyCustomPagesRouteSkeleton`         | two sectioned `ListingCardGridSkeleton` blocks                                                              |
| property `public-pages/:pageId/edit`      | `PropertyPageEditorRouteSkeleton`          | `PageEditorSkeleton`                                                                                        |
| parking `dashboard`                       | `ParkingDashboardRouteSkeleton`            | `ParkingDashboardSkeleton`                                                                                  |
| parking `bookings`                        | `ParkingBookingsRouteSkeleton`             | `BookingsListBodySkeleton` (table / cards / calendar; kanban URLs normalize to table or cards)              |
| parking `bookings/:bookingId`             | `ParkingBookingDetailRouteSkeleton`        | `ParkingBookingDetailPageSkeleton`                                                                          |
| parking `finance`                         | `ParkingFinanceRouteSkeleton`              | `FinancePageBodySkeleton` (view-aware)                                                                      |
| parking `pricing`                         | `ParkingPricingRouteSkeleton`              | `PricingPageBodySkeleton` (4 stats, payout lines, direct-link card)                                         |
| parking `notifications`                   | `ParkingNotificationsRouteSkeleton`        | `NotificationsPageBodySkeleton`                                                                             |
| parking `settings`                        | `ParkingSettingsRouteSkeleton`             | `AppSettingsNavLayoutSkeleton`                                                                              |
| parking `inbox` · `team`                  | `ParkingInbox/TeamRouteSkeleton`           | `InboxPageSkeleton` · `TeamPageSkeleton`                                                                    |
| announcements (org / property / parking)  | `HostAnnouncementsRouteSkeleton`           | `HostAnnouncementsBodySkeleton`                                                                             |
| help-support (all scopes)                 | `OrgHelpSupportRouteSkeleton`              | `HelpSupportPageSkeleton`                                                                                   |
| `/admin` overview                         | `SuperAdminOverviewRouteSkeleton`          | `SuperAdminOverviewBodySkeleton` (12 KPIs + charts)                                                         |
| `/admin` list pages                       | `SuperAdminListRouteSkeleton`              | `SuperAdminAdminListBodySkeleton` (table → cards)                                                           |
| `/admin/support/faqs` · `/admin/playbook` | `SuperAdminListRouteSkeleton grouped`      | grouped rows (with / without summary)                                                                       |
| `/admin/audit`                            | `SuperAdminAuditRouteSkeleton`             | `SuperAdminAuditBodySkeleton`                                                                               |
| `/admin/rate-limits`                      | `SuperAdminRateLimitsRouteSkeleton`        | `SuperAdminCardListBodySkeleton`                                                                            |
| `/admin/health` · `/admin/ai`             | `SuperAdminHealth/AiRouteSkeleton`         | tab strip + settings / overview body; `/admin/ai` adds `AgentHealthCardSkeleton` (real metric labels)       |
| `/admin/ops-reports`                      | `SuperAdminOpsReportsRouteSkeleton`        | real title + Generate now, five report rows                                                                 |
| `/admin/ops-reports/:reportId`            | `SuperAdminOpsReportDetailRouteSkeleton`   | real title + back link, four severity labels, finding cards                                                 |
| `/admin` settings pages                   | `SuperAdminSettingsRouteSkeleton`          | `SuperAdminSettingsBodySkeleton`                                                                            |
| `/admin/parking/payouts`                  | `SuperAdminParkingPayoutsRouteSkeleton`    | settings card + payout ledger                                                                               |
| `/admin/pricing/payment-reviews`          | `SuperAdminPaymentReviewsRouteSkeleton`    | fixed tab and filter labels + receipt rows (in-page: live toolbar, rows skeleton)                           |
| `/admin/hosts/:hostId`                    | `SuperAdminHostShellRouteSkeleton`         | `SuperAdminHostShellBodySkeleton`                                                                           |
| `/admin/orgs/:orgSlug`                    | `SuperAdminOrgShellRouteSkeleton`          | `SuperAdminOrgHubBodySkeleton`                                                                              |
| `/admin/developments/:slug`               | `SuperAdminDevelopmentDetailRouteSkeleton` | `AppSettingsNavLayoutSkeleton`                                                                              |

### Guest / public routes

| Route                                                  | Skeleton                                                                                                                                                       |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`, `/for-hosts`, marketing landing                   | `PublicLandingPageSkeleton` — rounded hero photo panel with a bottom-left copy block, then the catalog heading and card grid                                   |
| `/properties`, `/parkings`, `/developments`, `/search` | `PublicListingBrowseSkeleton` — hero, filters sidebar only when the guest last left it open, toolbar, listing grid                                             |
| `/properties/:slug`                                    | `PropertyDetailPageSkeleton` — gallery, breadcrumb bar, title/meta, stat strip, host, About / amenities / location headings                                    |
| `/parkings/:slug`                                      | `ParkingDetailPageSkeleton` — gallery, breadcrumb bar, title + type pill, description, booking card                                                            |
| `/developments/:slug`                                  | `DevelopmentDetailPageSkeleton` — search, hero photo, overlapping identity card with breadcrumb and title + type pill, stat cards, content block               |
| `/properties/:slug/form`, `/parkings/:slug/form`       | `GuestFormPageSkeleton` — brand header, stepper, step panel                                                                                                    |
| `/properties/:slug/calendar`                           | `CalendarPageSkeleton` — real month/weekday/day numbers, skeleton availability cells                                                                           |
| SD form / guest review                                 | `SdFormPageSkeleton` / `GuestReviewPageSkeleton` — real review labels, category rows, feedback/private note/photos                                             |
| Payment / parking request status                       | `ParkingRequestStatusPageSkeleton` — brand header + status body                                                                                                |
| Showcase / stay guide                                  | `PublicFullBleedPageSkeleton` — header, hero, content sections                                                                                                 |
| Account profile / vouchers / reviews / messages        | `GuestProfileFormSkeleton` (real labels), `GuestVouchersPageSkeleton`, reviews card + `GuestReviewsTabsSkeleton` + empty/list body, `PropertyChatPageSkeleton` |

## Pre-shell and top-level fallbacks

| Surface               | Skeleton                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `RouteGuardSkeleton`  | Branded `AppLoader` when no route skeleton is registered (onboarding, org hub redirect, accept invite, admin auth) |
| `PageLoadingFallback` | Full-screen `AppLoader` before any app shell mounts (`App.tsx` lazy routes)                                        |

`AppSettingsCardSkeleton` remains for callers that do not yet mount their own page header; prefer `AppSettingsNavLayoutSkeleton` inside an existing `AdminMobilePage` / hub header.

## Adding a new dashboard route

1. Add or reuse a skeleton component that matches the loaded layout and default view (375px first). Render fixed chrome immediately: page/section titles, card headings, tab/column/legend labels and known icons. Skeleton only async values, rows, media and charts. For primary `SlidingTabsList` strips, use `SlidingTabsListSkeleton` (content-width, icons, `whitespace-nowrap`; never `w-full` + `flex-1` on triggers). Org Plans uses `PlansTabsListSkeleton`. Pass the real counts/labels (`AppSettingsNavLayoutSkeleton navLabels`, `PricingPageBodySkeleton statsCount`, `SuperAdminAdminListBodySkeleton metricTitles`) so the sidebar, KPI row, and list line up with the page.
2. Export a `*RouteSkeleton` from `RouteSkeletons.tsx` if the shape is route-specific. Wrap the body in the page's `AdminMobilePage` with the same props as the loaded page.
3. Pass it as the third argument to `propertyRoute` / `orgRoute` / `parkingRoute`, or wrap with `RouteSkeletonBoundary` (super-admin, guest shells).
4. Page-level `isLoading`: keep shell/header; swap **body** only (`SuperAdminPage` `loadingBody`, `AdminMobilePage` children).

## Verification

- 375 / 768 / 1024px: skeleton aligns with loaded UI; no horizontal scroll.
- Slow 3G: lazy routes show route skeleton, not `AppLoader`, once inside admin/marketing shell.
- No hero / header jump when the route chunk resolves.

### Platform boot mark

The singleton app loader renders the static F5 shell immediately from the shell-precached brand SVG. Only its existing decorative sheen animates; the brand and product wordmark do not depend on an API response.

## Marketing Plan tab

`MarketingPlannerSkeleton` (in `MarketingSkeletons.tsx`, re-exported from `AdminSkeletons`) covers
the Plan modal's async region: one summary line and two agenda groups. The range control and the
modal title stay mounted and interactive, so switching range while loading does not blank the
sheet.
