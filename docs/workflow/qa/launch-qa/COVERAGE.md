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

## 3.1 Public / anonymous guest — workstream A1

- [ ] `/` home, `/explore-preview`, `/v2`
- [ ] `/search`
- [ ] `/for-hosts`, `/for-hosts/pricing` (+ preview/v2-v5 redirects)
- [ ] `/services`
- [ ] `/hosts/:orgSlug`
- [ ] `/properties`, `/properties/in/:location`, `/properties/:slug`
- [ ] `/parkings`, `/parkings/in/:location`, `/parkings/:slug`, `/parkings/:slug/form`, `/parkings/requests/:id`
- [ ] `/developments` (+ in/:location, :slug, :slug/properties, :slug/parking)
- [ ] `/about`, `/contact`, `/support`, `/terms`, `/privacy`, `/cookies`
- [ ] `*` 404

## 3.1b Listing/token pages — workstream A2

- [x] `/properties/:slug/calendar` (production legend, booked days, month controls)
- [x] `/properties/:slug/messages` (seeded guest, starters visible, Insert and attachment controls, Helpful links visible)
- [ ] `/properties/:slug/form`
- [ ] `/properties/:slug/success`
- [x] `/properties/:slug/trip` (route and missing-booking state only)
- [x] `/properties/:slug/sd-form`, `/guest-review` (both routes and incomplete-link states only)
- [ ] `/properties/:slug/parking/:bookingId`
- [~] `/properties/:slug/stay-guide` (valid and invalid/cancelled links checked, template matrix and expiry boundary pending)
- [~] `/properties/:slug/showcase` (live published template and inactive local listing checked, other templates pending)
- [~] `/properties/:slug/document` (valid GAF PDF and invalid GAF/pet checked, approved pet PDF pending)
- [B] `/verify/:sessionToken` (invalid link checked, valid/expired sessions blocked by missing local identity pepper)

## 3.2 Guest account — workstream A3

- [ ] profile, trips, messages, vouchers, reviews, favorites, tickets, help + redirects

## 3.3 Auth / onboarding / invites — workstream A4

- [ ] `/for-hosts/login`, `/for-guests/login`, legacy redirects
- [ ] `/onboarding`, `/org` hub, `/verification-rejected`
- [ ] `/accept-invite`

## 3.4 Host org level — workstream A5

- [ ] dashboard, bookings, reviews, properties, parkings, team, plans, settings, analytics, announcements,
      help-support, activity/inbox redirects

## 3.5 Host property level

- [ ] dashboard, bookings, booking detail — **A6**
- [ ] finance, pricing, analytics, maintenance — **A6**
- [ ] marketing, inbox, reviews, notifications, templates — **A7**
- [ ] public pages (+editor), team, settings (~20 sections), announcements, help — **A8**

## 3.6 Host parking level — workstream A9

- [ ] dashboard, bookings(+detail), finance, pricing, messages, notifications, team, settings, activity,
      announcements, help

## 3.7 Super admin — workstream A10

- [ ] overview, developments(+detail), approvals, support(+faqs), playbook, announcements, hosts(+detail),
      orgs(+hub), properties, ai console, rate-limits, health(+section), marketing-trends, ops-reports(+detail),
      audit, platform-settings, feature-availability, pricing/plans, pricing/subscriptions,
      pricing/payment-settings, parking/payouts, 404

## 3.8 Cross-cutting — workstream A11

- [ ] header/tab bar, AI assistant panel + full-page mode, voice panel, notifications bell, setup guide overlay,
      get-verified/listing-verification modals, contract renewal modal, cross-device handoff, unsaved-changes
      dialog, sensitive-settings OTP, PWA overlays, cookie banner, maintenance banner, error boundaries,
      offline/maintenance.html, `/app` launcher, legacy redirects

## Journeys (Wave B) — pass/fail recorded in findings.json, ticked here when run once clean

- [ ] B1 guest stay end-to-end · [ ] B2 guest edge cases · [ ] B3 parking end-to-end · [ ] B4 new host onboarding
- [ ] B5 host busy week · [ ] B6 team/RBAC matrix · [ ] B7 plans/billing matrix · [ ] B8 super admin day
- [ ] B9 marketing creator · [ ] B10 AI quality · [ ] B11 multi-property/org · [ ] B12 channel sync

## Specialist audits (Wave C) — ticked when a report lands in sessions/

- [ ] C1 authZ/IDOR · [ ] C2 public surface · [ ] C3 web client security · [ ] C4 LLM/agent security
- [ ] C5 privacy · [ ] C6 load/capacity · [ ] C7 RUM perf · [ ] C8 a11y depth · [ ] C9 mobile/PWA
- [ ] C10 UX critique · [ ] C11 notifications content · [ ] C12 money/data integrity · [ ] C13 operations
- [ ] C14 SEO · [ ] C15 docs truth · [ ] C16 browser matrix

## Wave 0 (automated baseline)

- [ ] Z1 suite run · [ ] Z2 scanners · [x] Z3 Supabase advisors (blocked, see README) · [ ] Z4 Lighthouse
- [ ] Z5 axe sweep · [ ] Z6 ZAP baseline
