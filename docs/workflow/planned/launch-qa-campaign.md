---
stage: planned
title: 'Launch QA campaign: test every screen, role, plan and state before release'
status: planned
tags: [planning, qa, production-readiness, security, performance, a11y, ux, agents]
updated: 2026-12-20
kind: plan
---

# Launch QA campaign

**Goal:** before launch, have agents use Kame Space like people do: as a guest, a host (every role) and a super
admin, on every plan tier, on phone and desktop. Agents test every screen, section, state and journey on local and
production. They also run security, load, performance, accessibility, UX and data-integrity testing. Every gap goes
into one deduplicated, prioritised register and then into GitHub issues.

**Out of scope for this campaign:** fixing anything. Fixes come later, one issue per agent, through the normal ship gate.

**Baseline:** `origin/main` `b9fe0f143` (2026-12-17, live UI) and `origin/develop` `61fe96d17` (2026-12-20, live
backend, because a merge to `develop` deploys production Supabase). Each finding records which SHA it was seen on.

---

## 1. What already exists (do not redo it)

Agents read this table before they start. A finding that matches an open item here becomes a **comment or update on
that item**, not a new issue.

| Source                                                                                                                                                                | What it holds                                                                  | How the campaign uses it                                                                               |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| GitHub issues, `sprmke/kame-space`                                                                                                                                    | 55 open (25 `agent-found`, 8 `priority:p1`, 5 incidents)                       | Dedupe index; comment on a match                                                                       |
| `in-progress/full-app-ux-audit/issue-register.json`                                                                                                                   | 181 UX issues (P0 2, P1 53, P2 94, P3 32) from 2026-11-19, **no status field** | Phase 0 re-checks each P0/P1 as still open or fixed; P2/P3 rechecked when an agent reaches that screen |
| `in-progress/production-readiness/LEDGER.md`                                                                                                                          | 145 rows across gates A to G; about 86 open (8 blocker, 28 high)               | Re-verify rows that fall inside a workstream; do not re-file operator rows                             |
| `in-progress/*-ux-review/` (bookings, finance, help-support, public-pages, reviews, super-admin, team, templates) and `guest-flow-ux-audit/`, `new-listing-ux-audit/` | Recent module reviews, mostly fixed, each with a deferred list                 | A deferred item is "known"; only report it if it got worse                                             |
| `in-progress/owasp-full-stack-security-audit-and-hardening.md` and `production-readiness/security/`                                                                   | S-1 to S-6 fixed; OWASP, API, LLM Top 10 and ASVS matrices with open rows      | Security workstreams fill the open matrix rows instead of starting fresh                               |
| `in-progress/supabase-capacity-and-operational-readiness.md`                                                                                                          | 127 open boxes; capacity and backup phases mostly open                         | Load and ops workstreams close boxes there                                                             |
| `in-progress/app-speed-root-cause-overhaul.md`, `planned/performance-optimization-production-readiness`                                                               | Perf work, Lighthouse CI on public routes                                      | Perf workstream measures, does not re-diagnose                                                         |
| `for-testing/` (about 45 plans) and `production-readiness/qa/QA-BATCH.md`                                                                                             | Shipped code waiting for manual QA                                             | Journeys cover these; each pass or fail is written back to its doc                                     |
| `guides/testing/*-manual.md` (14), `pwa-device-qa.md`, `super-admin-manual.md`, `cost-abuse-verification.md`                                                          | Manual scripts with unchecked boxes                                            | Agents run these scripts as their checklists                                                           |
| `qa/ai-conversations/`                                                                                                                                                | AI rubric (6 axes, pass at 4+) and corpus v1, paused since 2026-10-20          | AI quality workstream resumes from `session-milestone.md`                                              |
| `ui/e2e/`                                                                                                                                                             | 182 Playwright specs, all local and mocked, 9 quarantined                      | Suite-health workstream runs them; agents do not rewrite them                                          |
| `scripts/performance/load-test/` (k6), `scripts/security/probe-readiness-*-dev.mjs`, `audit:auth-matrix`                                                              | Existing load and security probes                                              | Reused as-is                                                                                           |

**Known structural gaps found while planning** (record them as findings, do not re-discover them):

- Production has **one** test org, `kame-test-tenant`, with listings that can never be `ACTIVE` (DB check). Guest
  booking, payment and workflow flows **cannot run on production** without a schema and rule change.
- Production email has **no sandbox**: workflow transitions email real building admins (GAF/pet requests), parking
  hosts and guests.
- Rate limits **fail open**, and authenticated rate limits only log unless a platform setting is on.
- No `verify-kame-space` skill on `develop` (PR #725, issue #721, still in review).
- Older readiness fixtures (`readiness-qa-stays` with an ACTIVE listing `qa-monaco-1801`, `sprmke.dev+qa-*`
  users) may still exist on production. Unverified; Phase 0 checks this read-only.

---

## 2. Environments and guardrails

### Two lanes

| Lane                    | Where                                                                                                                                                                                 | Used for                                                                                                                                                                                                                                                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **P: production**       | `https://kamespace.com` + Supabase `fworvijbrwpyngycotbz`                                                                                                                             | Everything public as an anonymous visitor; a signed-in QA guest who browses, saves and edits their own profile; every host screen inside `kame-test-tenant` (property `kame-test-property`, parking `kame-test-parking`); super admin **read-only**; passive security checks; Lighthouse; light load within the agreed ceiling |
| **L: local full stack** | `./dev.sh` on `origin/develop`, seed from `local-seed-data.md` (org `kame-homes`, property `kame-home`, parking `monaco-level-2-slot-27`, Business plan, 4 team personas, demo guest) | Every flow that creates bookings, sends email, takes payment or changes state; every role and plan matrix; destructive security testing; full load ramp; super admin mutations                                                                                                                                                 |

Local email goes to the local mail catcher. Local PayMongo uses sandbox keys or the mocked webhook. Anything a
journey can only prove on production is listed under "needs a bookable test listing" (section 9, decision 5).

### Production hard rules (every worker brief repeats these)

1. Touch only `kame-test-tenant`, its property and parking, and objects the campaign created. Never open, edit,
   message, review, favourite-spam or book anything owned by a real host or guest.
2. No booking workflow transitions, no Meta connect, publish or reply, no Telegram bot linked to a real chat, no
   IndexNow, no data-subject requests for real users.
3. Mail may go only to QA addresses (`sprmke.dev+qa-*@gmail.com`, `ai-perf-probe@kamehomes.space`).
4. Super admin on production is **read-only** unless Mike is present for the step-up OTP. Never touch
   platform-wide settings, feature switches, pricing plans, announcements, AI global settings or rate-limit blocks.
5. Before any checkout, confirm PayMongo is in test mode (masked key prefix on the super-admin payment settings
   page). If it is live, stop: no checkout on production.
6. No fuzzing, brute force or DoS on production. Load only within the agreed ceiling (decision 3). Back off on the
   first 429 or 5xx.
7. AI calls on production count against the $150/day platform cap. Each worker gets an AI budget of 20 calls and
   reports what it spent.
8. Everything an agent creates on production gets a `[QA]` prefix and is deleted (or listed for Mike) at the end.
9. Never print, store or commit tokens, passwords, keys or `.env` content. No `kamewave`, no deploys.
10. Screenshots and videos stay under `kame-ops/state/evidence/launch-qa/` and are never committed. Seed or
    test-tenant data only; blur anything that looks like real personal data.

### Personas

| ID        | Who                                           | Lane                                                                              | How the session is made                            |
| --------- | --------------------------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------- |
| G0        | Anonymous visitor                             | P, L                                                                              | none                                               |
| G1        | Signed-in guest                               | P (`sprmke.dev+qa-guest@`), L (`guest.demo@example.com`)                          | Mike signs in once on P; Playwright `storageState` |
| G2        | Second guest (for "can I see G1's trip?")     | P, L                                                                              | as G1                                              |
| H1        | Org owner                                     | P (`ai-perf-probe@`, owner of the test tenant), L (`seed-owner@example.com`)      | as G1                                              |
| H2        | Org admin, all listings                       | L, plus P if invited                                                              | invite flow                                        |
| H3        | Org member, custom narrow role                | L                                                                                 | invite flow                                        |
| H4 to H6  | Property Full Access, Operations, Read Only   | L (`manager.demo@`, `operations.demo@`, `viewer.demo@`), P (invited QA addresses) | seed / invite                                      |
| H7        | Property custom role with 3 permission leaves | L                                                                                 | created during the RBAC journey                    |
| H8 to H10 | Parking Manager, Staff, Viewer                | L (`parking.demo@` plus invites)                                                  | seed / invite                                      |
| H11       | Outsider host (owner of another org)          | L (second seeded org)                                                             | seed                                               |
| SA        | Super admin                                   | P read-only (Mike's account), L (`seed-owner@example.com`)                        | P: Mike signs in; L: seed                          |
| PA        | Platform admin (`ADMIN_ALLOWED_EMAILS`)       | L                                                                                 | env                                                |

### Plan and state matrix

Plans: `free`, `starter`, `growth` (shown as Pro), `pro` (shown as Business), `managed`. Billing states:
`active`, `past_due`, `suspended`, ended, downgrade pending, and `plan_limited` properties over the seat or property
count. The full matrix runs on L by switching the seed org's subscription. On P only two spot checks run, and only
if Mike is present for the OTP.

Every screen is also checked in these states: loading (skeleton), empty, populated, large data (200+ bookings),
error (edge 500, offline), permission denied, plan locked, archived or inactive listing. Viewports: 375, 768, 1024
and 1280. Browsers: Chromium; WebKit and Firefox for core journeys; Facebook and Messenger in-app browser user agents
for guest links.

---

## 3. Screen inventory (the coverage checklist)

160 route patterns in code; 103 have a guide in `docs/guides/routes/`. Agents tick these in
`docs/workflow/qa/launch-qa/COVERAGE.md` (created in Phase 0 from this list) per persona, viewport and lane.

### 3.1 Public and anonymous guest (lane P and L)

| Route                                                                                                      | Screen                               | Sections to exercise                                                                          |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------- |
| `/` (+ `/explore-preview`, `/v2`)                                                                          | Home                                 | hero, search bar, existing-trip banner, `/?property=` redirect                                |
| `/search`                                                                                                  | Search                               | typeahead, categories, smart intents, map, URL params, no results                             |
| `/for-hosts`, `/for-hosts/pricing` (+ `/preview`, `/v2`..`/v5` redirects)                                  | Host marketing, pricing              | live plan list matches the plan matrix                                                        |
| `/services`                                                                                                | Services (coming soon)               | empty state                                                                                   |
| `/hosts/:orgSlug`                                                                                          | Host profile                         | listings, unknown slug                                                                        |
| `/properties`, `/properties/in/:location`, `/properties/:slug`                                             | List, location, detail               | sort, filters, breadcrumbs, Reserve (auth modal then booking modal), Contact host, save heart |
| `/parkings`, `/parkings/in/:location`, `/parkings/:slug`, `/parkings/:slug/form`, `/parkings/requests/:id` | Parking browse, form, request status | reserve, signed-in form, status page                                                          |
| `/developments` (+ `/in/:location`, `/:slug`, `/:slug/properties`, `/:slug/parking`)                       | Developments                         | list, detail, redirects                                                                       |
| `/about`, `/contact`, `/support`, `/terms`, `/privacy`, `/cookies`                                         | Company and legal                    | FAQs, contact ticket form, cookie consent                                                     |
| `/properties/:slug/calendar`                                                                               | Date picker                          | availability legend, booked dates                                                             |
| `/properties/:slug/messages`                                                                               | Guest to host chat                   | FAQ starters, attachments, links                                                              |
| `/properties/:slug/form`                                                                                   | Booking form                         | 5 steps, voucher picker, ID verification, validation                                          |
| `/properties/:slug/success`                                                                                | Legacy confirmation                  | redirects                                                                                     |
| `/properties/:slug/trip`                                                                                   | Trip page                            | access token vs session, Now card, receipt, cancel, change dates, help                        |
| `/properties/:slug/sd-form`, `/guest-review`                                                               | Deposit refund, review               | 3 steps, voucher reveal, expired link                                                         |
| `/properties/:slug/parking/:bookingId`                                                                     | Pay parking                          | payment, `?admin=true`                                                                        |
| `/properties/:slug/stay-guide`                                                                             | Stay guide                           | 6 templates, Stay Pass, token window                                                          |
| `/properties/:slug/showcase`                                                                               | Showcase                             | 6 templates, unpublished                                                                      |
| `/properties/:slug/document`                                                                               | Approved GAF/pet PDF                 | share token, expired                                                                          |
| `/verify/:sessionToken`                                                                                    | Phone ID capture                     | camera, expired token                                                                         |
| `*`                                                                                                        | 404                                  | status code, links back                                                                       |

### 3.2 Guest account (`/account/*`)

`profile` (ID verification field), `trips` (upcoming, past, cancelled, link by email), `messages`, `vouchers`,
`reviews` (to write, by you, about you), `favorites`, `tickets/*` (`?compose=1`, reopen), `help`; redirects for
`/account`, `/stays`, `/wishlist`, `/settings`.

### 3.3 Auth, onboarding, invites

`/for-hosts/login`, `/for-guests/login` (email OTP, Google, `redirect=`), legacy `/sign-in`, `/login`, `/register`
redirects, `/onboarding` (Organization, Hosting, Verify, reserved names), `/org` hub, `/verification-rejected`,
`/accept-invite` (org, property and parking invites, wrong account, expired). Onboarding runs **only on L**, because
on P it would create a real org.

### 3.4 Host org level (`/org/:orgSlug/...`)

`dashboard`, `bookings` (+ new booking modal), `reviews`, `properties` (add, copy settings), `parkings`, `team`
(members, invitations, permissions, custom roles), `plans` (ladder, upgrade, cancel), `settings` (basic, socials,
Superhost, AI features, activity, danger zone), `analytics` (+ CSV export), `announcements(/:id)`,
`help-support` (FAQs, docs, AI chat, tickets), `activity` and `inbox` redirects; plan-limited and access-denied
full pages.

### 3.5 Host property level (`/org/:orgSlug/property/:propertySlug/...`)

| Route                                       | Sections to exercise                                                                                                                                                                                                   |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| index (dashboard)                           | Needs attention, reminders, rates, stats, Marketing today, reviews, cash flow, board                                                                                                                                   |
| `bookings`                                  | New booking, CSV import wizard and row-fix sheet, stage cards, views, Kanban, filters, search, chat shortcut                                                                                                           |
| `bookings/:id`                              | view and edit per section, workflow panel and every modal (confirm, doc approve, doc reject, progress map), AI summary, activity log, pay parking, cancel and refund, reschedule, identity verdict, stay finance       |
| `finance`                                   | charts, ledger, add, edit and delete transactions, export                                                                                                                                                              |
| `pricing`                                   | grid, rates and fees, date modal, save dialog, Channel Sync dialog, Smart Pricing dialog                                                                                                                               |
| `analytics`                                 | Overview, Trends, Guests, AI review, PDF export, playbook                                                                                                                                                              |
| `maintenance`                               | list, card and calendar views, reminders CRUD, guest-reported issues, export                                                                                                                                           |
| `marketing`                                 | AI Studio, Posts (Polotno), Videos (Remotion v1 and v2, export), Calendar, Planner `?plan=1` and setup wizard, Trends, Publish dialog, media library and quota                                                         |
| `messages`                                  | Web, FB and IG threads, compose, attachments, Manage: channels (Meta page picker), quick replies, automation, AI response                                                                                              |
| `reviews`                                   | KPIs, breakdown, response sheet, guest review sheet, automation sheet, report review                                                                                                                                   |
| `notifications`                             | Activity and Telegram tabs, Manage sheet (push, quiet hours, 6 bots)                                                                                                                                                   |
| `templates`                                 | rail groups, editor, placeholders, preview, test send, settings OTP                                                                                                                                                    |
| `public-pages`, `public-pages/:pageId/edit` | gallery, share links, booking links, editor for Showcase, Stay Guide and Property, autosave                                                                                                                            |
| `team`                                      | members, invitations, permissions, custom roles                                                                                                                                                                        |
| `settings`                                  | about 20 sections: basic, details, media, amenities, house rules, guest form, cancellation, location, payment (OTP), building forms, email automations, integrations, AI, activity, listing status, archive and delete |
| `announcements(/:id)`, `help-support/*`     | deep links                                                                                                                                                                                                             |
| redirects                                   | `activity`, `staff`, `operations`, `calendar`, `custom-pages`, `plans`, `pricing/calendar`                                                                                                                             |

### 3.6 Host parking level (`/org/:orgSlug/parking/:parkingSlug/...`)

dashboard, `bookings(/:id)` (+ new booking), `finance`, `pricing` (base rates, direct booking link), `messages`
(Meta inherit or override), `notifications`, `team` (Staff and Viewer), `settings` (setup completeness), `activity`,
`announcements`, `help-support`.

### 3.7 Super admin (`/admin/*`)

`/admin` overview, `developments(/:slug)`, `approvals` (org, listing, review, identity), `support`,
`support/faqs`, `playbook`, `announcements`, `hosts(/:id)`, `orgs(/:slug)` hub, `properties`, `ai` (usage,
limits, profiles, wallets, controls), `rate-limits`, `health(/:section)`, `marketing-trends`,
`ops-reports(/:id)`, `audit`, `platform-settings`, `feature-availability`, `pricing/plans`,
`pricing/subscriptions`, `pricing/payment-settings`, `parking/payouts`, admin 404; command palette; step-up OTP
dialog.

### 3.8 Cross-cutting (not routes)

Global header and mobile tab bar, AI assistant panel and full-page AI mode with canvas, voice session panel,
in-app notifications bell, setup guide overlay, get-verified and listing-verification modals, contract renewal modal,
cross-device ID handoff (desktop QR), unsaved-changes dialog, sensitive-settings OTP dialog, PWA overlays (offline
banner, install offer and guide, update prompt, force update, first-launch welcome, pull to refresh), cookie banner,
platform maintenance banner, route error fallback and app error boundary, `offline.html`, `maintenance.html`, `/app`
launcher (`?source=pwa`, shortcuts), legacy flat admin and guest redirects.

### 3.9 Backend surface (security and load targets)

383 edge functions: 47 `servePublic`, 15 raw `serveHandler` (form submits, iCal export, OAuth callback, crons,
uploads), 246 `serveAuthenticated`, 40 `serveSuperAdmin`, 34 `serveCronPost`, 1 `serveAdmin`. Three functions have
no `config.toml` entry (`notification-preferences`, `telegram-delivery-settings`, `telegram-message-log`).
Four public lists have no explicit limiter (`list-public-properties`, `list-public-parkings`,
`list-public-place-groups`, `search-listings`). Webhooks: Resend inbound, Meta, PayMongo, ops-alert ingest, push.
About 45 pg_cron jobs. More than 20 storage buckets.

---

## 4. Workstreams

Each workstream is one worker with one written brief (section 6), a 60 to 120 minute time box and one output file.
`Lane` says where it runs. `Provider` spreads the work over all four subscriptions: Claude for depth and
security, Codex for UI and visual work with screenshots, Cursor for breadth sweeps, OpenCode for suites, scanners
and tooling. A P0 or P1 finding is always re-verified by a **different** provider (section 7).

### Wave 0: automated baseline (runs first, mostly unattended)

| ID  | Scope                                                                                                                                                     | Lane        | Provider | Skills and tools                                                 |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | -------- | ---------------------------------------------------------------- |
| Z1  | Run `ci:quality`, full Playwright, Deno handlers; list failures, flakes, quarantine expiry (2026-12-31)                                                   | L           | OpenCode | `testing`, `test-value`                                          |
| Z2  | `osv-scanner`, `gitleaks` (history), semgrep, `check:auth-matrix`, `check-outbound-fetch-ssrf.sh`, `check-migration-security.sh`, `check-cors-origins.sh` | L           | OpenCode | `dependency-audit`, `sca-audit`, `secrets-scan`, `cicd-security` |
| Z3  | Supabase advisors (security and performance, read-only), RLS and definer grants on prod, storage bucket public flags, cron job run history                | P read-only | Claude   | `supabase-stack`, `cloud-audit`, `multi-tenancy`                 |
| Z4  | Lighthouse medians on public routes (prod) and test-tenant dashboard routes; bundle budgets; boot timeline                                                | P, L        | OpenCode | `performance-optimization`, `perf:lighthouse*`, `check:budgets`  |
| Z5  | axe sweep on every route at 375 and 1280 (extend the existing 35-route sweep to all 160 locally)                                                          | L, P public | Cursor   | `accessibility`, `modern-web-guidance`                           |
| Z6  | ZAP baseline (passive) against `kamespace.com`; response headers, CSP, cookies, source maps, robots, sitemap                                              | P           | OpenCode | `web-security-review`                                            |

### Wave A: screen sweeps (breadth, every screen x persona x state)

| ID  | Scope (section 3)                                                                                                 | Lane                                    | Provider | Skills                                                               |
| --- | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------- | -------- | -------------------------------------------------------------------- |
| A1  | Public discovery: 3.1 rows home to legal, 404                                                                     | P                                       | Cursor   | `webapp-testing`, `public-ui`, `seo`, `human-copy`                   |
| A2  | Listing and token pages: calendar, chat, form, trip, sd-form, pay parking, stay guide, showcase, document, verify | L (+ P read for published pages)        | Codex    | `forms`, `mobile-responsive`, `accessibility`                        |
| A3  | Guest account 3.2                                                                                                 | P (G1), L                               | Cursor   | `webapp-testing`, `unsaved-changes-guard`                            |
| A4  | Auth, onboarding, invites 3.3                                                                                     | L (+ P sign-in screens only)            | Codex    | `supabase-auth`, `forms`                                             |
| A5  | Host org level 3.4                                                                                                | P (test tenant), L                      | Codex    | `property-dashboard-qa`, `plans-and-permissions`                     |
| A6  | Property: dashboard, bookings, booking detail, finance, pricing, analytics, maintenance                           | L (data), P (test tenant, empty states) | Claude   | `property-dashboard-qa`, `bookings-table`, `booking-workflow`        |
| A7  | Property: marketing studio, inbox, reviews, notifications, templates                                              | L                                       | Codex    | `property-dashboard-qa`, `social-creative`, `social-inbox`, `emails` |
| A8  | Property: public pages and editor, team, settings (all sections), announcements, help                             | P (test tenant), L                      | Cursor   | `property-dashboard-qa`, `unsaved-changes-guard`, `skeleton-loaders` |
| A9  | Parking host 3.6                                                                                                  | P (test parking), L                     | Cursor   | `property-dashboard-qa`                                              |
| A10 | Super admin 3.7                                                                                                   | P read-only, L mutations                | Claude   | `super-admin-manual.md` script, `security-and-hardening`             |
| A11 | Cross-cutting 3.8 (chrome, overlays, PWA, error and offline pages, redirects)                                     | P, L                                    | Codex    | `mobile-responsive`, `skeleton-loaders`                              |

### Wave B: journeys (depth, done as a person, not a script)

Each journey has a persona with a goal and a mood, for example "Ana, first-time guest on a phone over mobile
data, booking from a Messenger link". The agent narrates what it expected at each step, what confused it, and where
it hesitated. Hesitation and confusion are findings even when nothing breaks.

| ID  | Journey                                                                                                                                                                                                                                            | Lane                                     | Provider | Skills                                                        |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | -------- | ------------------------------------------------------------- |
| B1  | Guest stay, start to finish: discover, book, upload docs, host approves, check in, check out, deposit refund, voucher reveal, review                                                                                                               | L                                        | Claude   | `booking-workflow`, `guest-journey-manual.md`                 |
| B2  | Guest edge cases: edit after submit, date change quote and request, cancellation under each policy, expired and replayed links, ID handoff to phone, pets and parking add-ons, bad receipts for AI validation, double submit, Back button mid-form | L                                        | Codex    | `business-logic-testing`, `forms`                             |
| B3  | Parking end to end: signed-in request, broadcast, claim, decline, expiry to next host, PayMongo sandbox payment, review, complete, payout                                                                                                          | L                                        | Claude   | `parking-playwright.md`, `business-logic-testing`             |
| B4  | New host: sign up, onboarding, verification tiers 1 and 2, first listing, settings, publish, super-admin approval, first booking                                                                                                                   | L                                        | Codex    | `onboarding-playwright.md`, `identity-verification-manual.md` |
| B5  | Host's busy week: 30 bookings through the workflow, inbox replies, finance reconciliation, maintenance, review replies, template test sends (read every email)                                                                                     | L                                        | Claude   | `booking-workflow`, `emails`                                  |
| B6  | Team and RBAC: owner invites every role, then each persona walks every page and calls the APIs behind it; denied UI must match denied API                                                                                                          | L (+ P test tenant team)                 | Claude   | `plans-and-permissions`, `property-team-rbac-playwright.md`   |
| B7  | Plans and billing: Free to Starter to Pro to Business via sandbox checkout, past_due, suspended, end, downgrade at period end, seat and property limits, AI credit run-out; every gated feature on every tier                                      | L (+ 2 P spot checks with Mike)          | Codex    | `plans-and-permissions`, `plans-playwright.md`                |
| B8  | Super admin day: approvals, ticket triage, FAQ edit, feature switch and its effect on host UI, rate-limit block, AI limits, announcement, ops report, step-up OTP expiry                                                                           | L                                        | Cursor   | `super-admin-manual.md`                                       |
| B9  | Marketing creator: AI Studio, design editor, video editor and export, planner, trends, publish (mocked Meta), storage quota                                                                                                                        | L                                        | Codex    | `social-creative`, marketing for-testing docs                 |
| B10 | AI quality: dashboard assistant actions with confirm, guest AI receptionist text and voice, booking AI review, analytics AI review, smart pricing, import column mapping; rubric from `qa/ai-conversations/`                                       | L (+ P test tenant within budget)        | Claude   | `guest-chat-ai-manual.md`, `ai-dashboard-assistant-manual.md` |
| B11 | Multi-property and multi-org: org switch, copy settings, org-wide bookings, archive and delete lifecycle, contract renewal and expiry                                                                                                              | L                                        | OpenCode | `multi-tenancy`, `contract-expiry-lifecycle-manual.md`        |
| B12 | Channel sync: Airbnb iCal import (fixture feed), export feed, conflicts                                                                                                                                                                            | L (+ P export feed of the test property) | OpenCode | `multi-channel-calendar-sync-live-verification.md`            |

### Wave C: specialist audits

| ID  | Audit                                                                                                                                                                                                                                                                 | Lane                                        | Provider                       | Skills and tools                                                                                                    |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| C1  | Authorization: IDOR, BOLA, BOPLA, cross-tenant reads and writes across all 246 authenticated functions, using H11 and G2                                                                                                                                              | L (+ P read-only probes on the test tenant) | Claude, cross-checked by Codex | `owasp-audit`, `api-security-review`, `security-audit`, `probe-readiness-*`                                         |
| C2  | Public surface: 62 public and raw functions; input validation, token replay and enumeration, captcha, rate limits, CORS, uploads (type, size, polyglot), private bucket reads, SSRF through iCal URLs                                                                 | L destructive, P passive                    | Codex                          | `api-security-review`, `abuse-public-endpoints.sh`, `cost-abuse-verification.md`                                    |
| C3  | Web client: CSP, headers, XSS in every rich-text surface (templates, public pages, reviews, chat, announcements), open redirect on `redirect=`, session and logout, secrets in the bundle                                                                             | L, P passive                                | Claude                         | `web-security-review`, `security-and-hardening`                                                                     |
| C4  | LLM and agent security: prompt injection through guest chat, reviews, booking notes and receipts into AI summaries; assistant confirm bypass; cross-tenant leakage; cost abuse                                                                                        | L                                           | Claude                         | `prompt-injection-test`, `llm-risk-assess`, `agentic-ai-risk-assess`                                                |
| C5  | Privacy: PII in logs, Sentry and emails; data subject requests; retention crons; identity capture purge; token lifetimes                                                                                                                                              | L, P read-only logs                         | Claude                         | `privacy-engineering`                                                                                               |
| C6  | Load and capacity: k6 full ramp locally (public, mixed, authenticated, write path); production ceiling run (decision 3); find the first breaking point and the cost per 1k bookings                                                                                   | L, P                                        | OpenCode                       | `scripts/performance/load-test/`, `performance-optimization`                                                        |
| C7  | Real-user performance: 4G-throttled phone on the 10 core routes, Web Vitals, edge latency, slow queries                                                                                                                                                               | P, L                                        | OpenCode                       | `performance`, `vercel-optimize`                                                                                    |
| C8  | Accessibility in depth: keyboard-only core journeys, focus in sheets and modals, VoiceOver spot check, contrast, reduced motion                                                                                                                                       | L, P public                                 | Codex                          | `accessibility`, `web-design-guidelines`                                                                            |
| C9  | Mobile and PWA: 375, 768 and 1024 on every host page, iOS Safari and Android emulation, in-app browsers, install, offline, update, push                                                                                                                               | L, P                                        | Codex                          | `mobile-responsive`, `pwa-device-qa.md`                                                                             |
| C10 | UX and visual critique per surface group (public, guest account, host dashboard, parking, super admin): hierarchy, consistency with `DESIGN.md`, confusing flows, dead ends, empty states, copy                                                                       | P, L                                        | Codex and Claude               | `impeccable` (critique and audit), `ui-ux-pro-max`, `frontend-design`, `design-md`, `human-copy`, `minimal-ui-copy` |
| C11 | Email, Telegram, push and in-app notification content: every template rendered, placeholders filled, Manila times, links work, dead `{{urgentBlock}}`                                                                                                                 | L                                           | Cursor                         | `emails`, `notifications`                                                                                           |
| C12 | Money and data integrity: pricing (nights, fees, pets, parking, vouchers, discounts), refund math per policy, ledger totals, date edges (month end, leap day, Manila midnight), races (double booking, double submit, two hosts claiming), webhook replay idempotency | L                                           | Claude                         | `business-logic-testing`, `booking-workflow`                                                                        |
| C13 | Operations: every cron scheduled and succeeding, Sentry volume, edge error rates, health page, alerting path, backup and restore drill (local)                                                                                                                        | P read-only, L                              | OpenCode                       | `observability`, `sentry`, `supabase-stack`                                                                         |
| C14 | SEO and sharing: sitemap, robots, canonical, OG images, structured data, noindex on private routes, soft 404s                                                                                                                                                         | P                                           | Cursor                         | `seo`                                                                                                               |
| C15 | Docs and help truth: route guides, Help Center FAQs and `/for-hosts/pricing` against real behaviour                                                                                                                                                                   | P, L                                        | Cursor                         | `route-guides`, `support-content`                                                                                   |
| C16 | Browser matrix: WebKit and Firefox on B1, B4 and the host dashboard                                                                                                                                                                                                   | L                                           | OpenCode                       | `playwright-cli`                                                                                                    |

That is 6 + 11 + 12 + 16 = **45 workstreams**.

---

## 5. Per-screen checklist (what a sweep worker does on every screen)

1. First impression as the persona: what is this page for, what would I do first, is anything confusing?
2. Load it cold, then refresh, deep link, Back and Forward. Any console errors, failed requests or slow requests over 1 s?
3. Every control: buttons, menus, tabs, filters, sort, pagination, search, links. Does each do what its label says?
4. Every form: valid input, empty, boundary values, very long text, emoji, Filipino characters, script tags, wrong
   file types and sizes. Save, reload and check it persisted. Leave with unsaved edits and check the guard.
5. States: skeleton, empty, populated, large data, error (block the edge call), offline, permission denied, plan
   locked, archived or inactive listing.
6. Viewports 375 and 1280 (and 768 and 1024 for host pages): no overflow, tap targets at least 44 px, bottom sheets
   on phone, nothing hidden under the tab bar.
7. Keyboard: tab order, visible focus, Escape closes, focus returns. Run axe.
8. Dates and money in Manila time and pesos, formatted the same as on other screens.
9. Copy: short, plain, no jargon, no AI tells, no em dashes, matches the route guide.
10. Side effects: activity log entry written, notification sent (local), no duplicate toasts.
11. Compare with the route guide: any behaviour the guide promises that the app does not do is a finding.

---

## 6. How workers run

**Orchestration.** One coordinator session (Claude, this campaign's owner) dispatches Orca workers with
`orca orchestration worker-start --agent <claude|codex|cursor|opencode> --spec-file <brief>`. Briefs live in
`kame-ops/state/briefs/launch-qa-<ID>.md`. Workers are **read-only on the repo**: no branches, no PRs, no code
edits. The coordinator does not poll; it reacts to `worker_done` and `question` events and checks each result
itself.

**Concurrency.** Up to 8 workers at once (decision 8), never two browser-heavy workers on the same production
persona at the same time. Production sweeps are staggered so one IP does not trip the public rate limit.

**Brief template** (each brief fills every field):

```
Workstream: <ID and title>     Lane: <P|L>     Time box: <minutes>     AI budget: <calls>
Persona(s) and storageState paths:
Screens or journey (from section 3 or 4):
Skills to load first: <list>
Known items to skip (from the dedupe index): <ids>
Production hard rules: <section 2, pasted in full for any P lane>
Checklist: section 5 (sweeps) or the journey steps (journeys)
Output: findings JSON (section 7 schema) + notes at docs/workflow/qa/launch-qa/sessions/<ID>.md
Done when: every screen in scope is ticked in COVERAGE.md or marked blocked with a reason
```

**Waves and time** (about 14 hours of wall clock):

| Window         | Work                                                       |
| -------------- | ---------------------------------------------------------- |
| 0:00 to 1:30   | Phase 0 prep (section 8)                                   |
| 1:00 to 3:00   | Wave 0 (unattended), A1 to A5 start                        |
| 2:00 to 6:00   | Rest of Wave A                                             |
| 4:00 to 9:00   | Wave B                                                     |
| 5:00 to 10:00  | Wave C                                                     |
| 9:00 to 12:00  | Verification and dedupe of every P0 and P1                 |
| 11:00 to 13:30 | Filing: issues, epics, project board, tracker, to-do board |
| 13:30 to 14:00 | Final report and cleanup of `[QA]` objects on production   |

---

## 7. Findings: format, priority, verification, dedupe

**Finding record** (`docs/workflow/qa/launch-qa/findings.json`, one object per finding):

```
id            QA-<area>-<nnn>  (area: PUB, GST, ACC, AUTH, ORG, PROP, MKT, PARK, SA, X, SEC, PERF, A11Y, DATA, OPS, DOC)
title         one line, plain
workstream    e.g. A6
route         path pattern, or function name
persona, plan, viewport, browser, lane, sha
steps         numbered, reproducible from a cold start
expected, actual
evidence      paths under kame-ops/state/evidence/launch-qa/ (never committed)
category      functional | ux | copy | a11y | perf | security | privacy | data | ops | docs | seo
severity      P0 | P1 | P2 | P3
score         security, money_data, blast_radius, likelihood, irreversibility (0 to 3 each)
confidence    reproduced | seen once | suspected
security_sensitive  true | false
dedupe        matches: [issue numbers, UX register ids, ledger PR-ids] or []
verified_by   provider and time, required for P0 and P1
issue         GitHub issue number once filed
```

**Priority** (one scheme, replacing the two in use; maps to the existing `priority:p0..p3` labels):

| Band               | Rule                                                                                                                                           | Meaning                                  |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| P0 launch blocker  | security or money_data scores 3, or a core journey (book a stay, get paid, sign in, manage a booking) is broken for everyone                   | Fix before launch                        |
| P1 pre-launch      | score 8 or more, wrong information shown, a dead end, an entitlement gap, an a11y blocker on a core flow, or a core route over its perf budget | Fix before launch, can run in parallel   |
| P2 first two weeks | score 4 to 7; UX debt, non-core bugs, edge cases                                                                                               | Scheduled right after launch             |
| P3 backlog         | score under 4; polish                                                                                                                          | Grouped into one polish issue per module |

**Verification.** Every P0 and P1 is reproduced from scratch by a second worker on a different provider before it is
filed. A finding that cannot be reproduced is kept as `seen once` at P2 with its evidence.

**Dedupe.** In Phase 0 one worker builds `docs/workflow/qa/launch-qa/known-index.json` from open GitHub issues, the
181-item UX register, the 145-row ledger and the deferred lists of each UX review. Workers check it before writing a
finding. The coordinator runs a second pass at filing time (`gh issue list --search`) and merges near-duplicates.

**Security handling.** The repo is public. A security-sensitive P0 or P1 is never filed as a public issue: it goes to
a private GitHub security advisory draft plus the private vault `kame-ops/vaults/kame-homes/`, with a one-line
`NEEDS MIKE` card. Lower security findings with no exploit detail may be public.

---

## 8. Phase 0: preparation (before any wave)

1. Freeze the baseline: record `origin/main` and `origin/develop` SHAs, CI and CD state, hosted migration count.
2. Install missing tools: `k6`, Lighthouse CLI (`npx`), `semgrep`, OWASP ZAP (Docker). Check `find-skills` for a
   load-testing skill and install one if a good one exists.
3. Local stack: `./dev.sh` on `origin/develop` in a dedicated worktree (not `/tmp`), seed loaded, second org for
   H11 seeded, mail catcher reachable.
4. Production checks, read-only: `node scripts/dev/test-tenant.mjs` audit; confirm the test tenant's plan; check
   whether `readiness-qa-*` orgs and `qa-monaco-1801` still exist and are public; confirm PayMongo mode.
5. Personas: Mike signs in once per production persona in a Playwright browser to save `storageState` files
   (decision 2). Invite the QA addresses to the test tenant's team as Full Access, Operations and Read Only.
6. Tracker skeleton: `docs/workflow/qa/launch-qa/` with `README.md` (status dashboard), `COVERAGE.md` (section 3
   as a checklist per persona and lane), `findings.json`, `known-index.json`, `sessions/`.
7. GitHub: label `qa-launch-2026-12`, milestone **Launch readiness**, and the existing project
   "Kame Homes - New" (`users/sprmke/projects/2`) as the board.
8. Write all 45 briefs from the template.

---

## 9. Decisions needed from Mike before the campaign starts

| #   | Decision                                                                                                                                               | Default if he agrees                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Approve this plan and its 45 workstreams                                                                                                               | Start Phase 0                                                                                                                     |
| 2   | How agents get production sessions: Mike signs in once per persona (about 15 minutes), or agents mint magic-link sessions with the service-role script | Mike signs in; no agent handles the service-role key                                                                              |
| 3   | Production load ceiling and window                                                                                                                     | Public GET endpoints only, at most 10 virtual users for 5 minutes, 2 to 4 AM Manila; full ramp locally                            |
| 4   | Super admin mutations on production need his step-up OTP                                                                                               | Production super admin stays read-only; plan switching runs locally, plus 2 optional spot checks with him present                 |
| 5   | A bookable test listing on production (needs a schema and rule change, so it is not done in this campaign)                                             | Not now; file a `dev-review` issue for a hidden "booking canary" listing so a real production booking can be proven before launch |
| 6   | Security findings stay private                                                                                                                         | Private advisory drafts plus private vault, not public issues                                                                     |
| 7   | Real devices for iOS install, push and in-app browsers                                                                                                 | 30-minute device session with Mike near the end, otherwise marked `not run`                                                       |
| 8   | Concurrency and spend: up to 8 workers at once across Claude, Codex, Cursor and OpenCode for about 14 hours                                            | As stated                                                                                                                         |

---

## 10. Deliverables

1. `docs/workflow/qa/launch-qa/` tracker: coverage per screen, persona and lane; findings register; session notes.
2. GitHub: one issue per verified P0, P1 and P2 finding (dedupe first), with labels `agent-found`,
   `qa-launch-2026-12`, `priority:pN`, `type:*`, `module:*` and `agent-ready` or `dev-review`; one P3 polish issue
   per module; one epic per surface group linking its children; all added to the project board with the milestone.
3. Updates written back to existing trackers: matched GitHub issues commented, UX register items marked fixed or
   still open, ledger rows re-verified, `for-testing/` docs marked passed or failed.
4. Final report: a go or no-go scorecard per launch gate (A to G), counts by priority and module, the P0 list, what
   was not tested and why.
5. Mike's to-do board: one summary card plus one `NEEDS MIKE` line per decision or private security finding.
6. Production cleanup: every `[QA]` object removed or listed.

## 11. Verification of the campaign itself

- Every route pattern in section 3 is ticked or marked `blocked` with a reason in `COVERAGE.md`.
- Every persona has walked every screen it can reach, and has been denied at least one screen it cannot reach.
- Each plan tier has been seen on every gated feature at least once (locally).
- Every P0 and P1 carries `verified_by` from a second provider.
- Positive controls: one known open issue (for example #726, two clear buttons in Bookings search) must be found
  again by the sweep; if it is not, the sweep missed things and is rerun.
- Issue count on GitHub equals the filed count in `findings.json`; no two open issues share a root cause.
