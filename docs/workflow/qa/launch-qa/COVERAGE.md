---
stage: in-progress
title: 'Launch QA campaign: coverage checklist'
status: active
updated: 2026-12-20
kind: reference
---

# Coverage checklist

Legend: `[ ]` not started · `[~]` in progress · `[x]` done · `[B]` blocked (reason in parens). One row per route
group from the plan's section 3; a workstream updates its rows when it reports.

## 3.1 Public / anonymous guest — workstream A1 — done

Lane P, G0, Playwright Chromium at 1280px and 375px, production (`b9fe0f143`). See
[A1 session](sessions/a1.md). Findings filed: #756 #757 #758, comments on #753 and #755.

- [x] `/` home
- [ ] `/explore-preview`, `/v2` (outside this dispatch)
- [x] `/search` (populated, blank and no-match queries)
- [x] `/for-hosts`, `/for-hosts/pricing`
- [ ] `/for-hosts/preview`, `/for-hosts/v2`–`/v5` redirects (outside this dispatch)
- [x] `/services`
- [x] `/hosts/:orgSlug` (`kame-homes`)
- [x] `/properties`, `/properties/in/:location`, `/properties/:slug` (`san-fernando`, `kame-home`)
- [x] `/parkings` (empty public catalog)
- [B] `/parkings/in/:location` (`san-fernando` redirects to the empty index — likely just no published
  production parking in that location, re-check with a real slug in A9)
- [B] `/parkings/:slug` (no published parking link discovered; the local-seed slug doesn't exist on
  production, re-check with a real slug in A9)
- [ ] `/parkings/:slug/form`, `/parkings/requests/:id` (outside this dispatch)
- [x] `/developments`, `/developments/:slug` (`azure-north-residences`)
- [ ] `/developments/in/:location`, `/developments/:slug/properties`, `/developments/:slug/parking` (outside this dispatch)
- [x] `/about`, `/contact`, `/support`, `/terms`, `/privacy`, `/cookies`
- [x] `*` 404
- [ ] `*` 404

## 3.1b Listing/token pages — workstream A2 — done (comments on #724, #637)

- [x] `/properties/:slug/calendar` — A2
- [x] `/properties/:slug/messages` — A2
- [x] `/properties/:slug/form` — covered by B1
- [x] `/properties/:slug/success` — covered by B1
- [x] `/properties/:slug/trip` — covered by B1
- [x] `/properties/:slug/sd-form`, `/guest-review` — covered by B1
- [ ] `/properties/:slug/parking/:bookingId` — not covered by A2 or B1; pick up with B3 (parking end-to-end)
- [x] `/properties/:slug/stay-guide` — A2
- [x] `/properties/:slug/showcase` — A2
- [x] `/properties/:slug/document` — A2
- [x] `/verify/:sessionToken` — A2

## 3.2 Guest account — workstream A3 — done (#822, comment #753)

- [x] profile, trips, messages, vouchers, reviews, favorites, tickets, help + redirects

## 3.3 Auth / onboarding / invites — workstream A4 — done (comment on #753)

- [x] `/for-hosts/login`, `/for-guests/login`, legacy redirects (production, anonymous)
- [x] `/verification-rejected` (local fixture)
- [x] `/accept-invite` (local: wrong account 403, matching account joins and lands on dashboard; role label missing from preview)
- [ ] `/onboarding`, `/org` hub (full org-creation flow — see workstream B4)

## 3.4 Host org level — workstream A5 — done (5 findings in register)

- [x] dashboard, bookings, reviews, properties, parkings, team, plans, settings, analytics, announcements,
      help-support, activity/inbox redirects

## 3.5 Host property level

- [x] Dashboard and Bookings list — **A6** (done: #800 #801, comment #753; see [session](sessions/a6.md))
- [ ] Booking detail — B1 scope, excluded from A6
- [x] Finance, Pricing, Analytics and Maintenance — **A6** (done, see session for subcheck limits)
- [x] marketing (AI Studio UI, Posts/Polotno edit and save, Videos, Calendar, Plan `?plan=1` and setup wizard,
      Trends, Publish dialog) — **A7** (done: #809, comment #753; media library quota not verified, AI
      generation not run because local AI is switched off)
- [x] inbox, reviews, notifications, templates — **A7-REMAINDER** (done: #821, comments #786 #810 #809 #783 #753)
      about 1,700 to 3,000% CPU, every function including `get-public-platform-status` returned 500 after
      about 10s; restart needs Mike's `localstop` unlock)
- [x] public pages (+editor), team, settings (~20 sections), announcements, help — **A8** (done: #791, comment #753)

## 3.6 Host parking level — workstream A9 — done (#793, comments on #777, #783, #753)

Lane L, seeded Monaco slot, Chromium. See [a9 session](sessions/a9.md).

- [x] Dashboard, bookings and detail, finance, pricing, messages, notifications, team, settings, activity,
      announcements, help-support (see session for subchecks and blockers).
- [B] Parking-only Staff sign-in to slot workspace (active assignment, access denied — same seed bug as
  #777, now confirmed across all 3 built-in parking roles too).
- [B] Signed-in guest journey after claim (sandbox checkout did not return a payment link — #783).

## 3.7 Super admin — workstream A10 — done (#774, comments on #753)

- [x] Production signed-out gate across the section routes, details, 404 and legacy redirects.
- [x] Seeded super-admin views and signed-in viewer denial across overview, developments (+detail),
      approvals, support (+FAQs), playbook, announcements, hosts (+detail), orgs (+hub), properties, AI
      console, rate limits, health (+sections), marketing trends, ops reports (+detail), audit, platform
      settings, feature availability, pricing plans, subscriptions, payment settings, parking payouts, 404.
- [x] Local org verification decisions, payout ledger row and pre-OTP checks for settings and rate-limit
      writes.
- [B] Local OTP delivery, verification and retry (super-admin OTP goes through Resend, not Inbucket).

See [A10 session](sessions/a10.md) for route results.

## 3.8 Cross-cutting — workstream A11 — done (#808, comment #753)

- [x] header/tab bar, AI assistant panel + full-page mode, voice panel, notifications bell, setup guide overlay,
      get-verified/listing-verification modals, contract renewal modal, cross-device handoff, unsaved-changes
      dialog, sensitive-settings OTP, PWA overlays, cookie banner, maintenance banner, error boundaries,
      offline/maintenance.html, `/app` launcher, legacy redirects

## Journeys (Wave B) — pass/fail recorded in findings.json, ticked here when run once clean

- [x] B1 guest stay end-to-end (done: 25 findings, issues 778-786, comments on 628,724,753) · [x] B2 guest edge cases (done: 9 findings, 0 P0 / 2 P1 / 4 P2 / 3 P3; #847 #848, GHSA-wm7w-gcwc-pm4f private, comments on 724,781,753) · [ ] B3 parking end-to-end
- [x] B4 new host onboarding (done: 23 findings, issues 797-805, comment on 753)
- [x] B5 host busy week (done: 11 findings, 4 P1 / 3 P2 / 4 P3, branch qa/b5-findings) · [x] B6 team/RBAC matrix (done on retry: #816-#820, 161 cells checked, 0 cross-listing leaks) · [x] B7 plans/billing matrix (done: #823 #824 #825, comment #753) · [B] B8 super admin day (blocked: the shared local edge-runtime container's `SUPER_ADMIN_EMAILS` allowlist went empty mid-campaign; a `docker restart` doesn't reload it, only a full CLI-level `supabase stop`/`start` does, and that needs Mike's `localstop` word on this repo's safety hook — approvals/tickets/FAQ/feature-switch/rate-limit/AI-limits/announcements/ops-report all verified by source read only, OTP expiry logic verified in source, zero live findings; see `qa/b8-findings` branch)
- [ ] B9 marketing creator (covered by A7) · [ ] B10 AI quality (covered by C4/C4-LIVE) · [x] B11 multi-property/org (done: #828 #829; archive/delete and contract expiry: #849-#852, comment on 753, 1 P1 / 3 P2 / 4 P3) · [x] B12 channel sync (done: #826 #827)

## Specialist audits (Wave C) — ticked when a report lands in sessions/

- [x] C1 authZ/IDOR (done: GHSA-fc2r-w3jg-mqvw private, #773, comment #753) · [x] C3 web client security (done: GHSA-j84g-hgx3-gmh3 private, comment #753) · [x] C2 public surface (done: #767, #771, comment #753) · [x] C4 LLM/agent security (done: 4 findings in register, see GHSA-38f2-fhpw-55xg)
- [x] C5 privacy (done: #762 #763 #764, comment #753) · [x] C6 load/capacity (done: #776, comment #753) · [x] C7 RUM perf (done: #814, corrected by coordinator measurement) · [x] C8 a11y depth (done: #770, comment #753) · [x] C9 mobile/PWA (done: comment #753)
- [x] C10 UX critique (done: #794 #795 #796, comment #753) · [x] C11 notifications content (done: #810 #811, comment #753) · [x] C12 money/data integrity (done: #812 #813, comments #654 #771) · [x] C13 operations (done: #759, comment #753)
- [x] C14 SEO (done: #755, comment #753) · [x] C15 docs truth (done: #765 #766, comment #758) · [x] C16 browser matrix (done: confirms #796 cross-browser, no new findings)

## Wave 0 (automated baseline)

- [x] Z1 suite run (done: #768 #769, comment #753) · [x] Z2 scanners (done: #747 #749 #750 #751 #753)
- [x] Z3 Supabase advisors (blocked, see README) · [x] Z4 Lighthouse (local smoke + all 7 prod routes by coordinator: #748)
- [x] Z5 axe sweep (54 URLs x 2 widths, anonymous public only; done)
- [ ] Z6 ZAP baseline (not run — Docker/zaproxy not attempted this wave, pick up in a later pass)
