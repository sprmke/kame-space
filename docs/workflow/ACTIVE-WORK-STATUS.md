---
title: 'Active work status board'
status: active
tags: [workflow, status, branches, prs, agents]
updated: 2026-11-29
kind: reference
baseline_sha: 'e8ba54396'
baseline_note: 'origin/develop tip — Batch A merged (#593 last)'
---

# Active work status board

**Updated:** 2026-11-29. Checked against `develop` at `e8ba54396` (AI receptionist phase 1–2, end of Batch A).
Production (`main`) still needs a separate `develop` → `main` cutover when you are ready (no prod deploy without **`kamewave`**).

**How to use this page:** each row answers three things: what the work is, where it stands, and what to do next. Agents read this first after a gap. Full plan lists stay in [`in-progress/`](./in-progress/README.md) and [`for-testing/`](./for-testing/README.md).

---

## The short version

| Status                 | Meaning here                                                      | Count / call                                                            |
| ---------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------- |
| **Done recently**      | Already on `develop`                                              | **Batch A (12 PRs) merged today.** See § Done.                          |
| **Almost ready**       | Same audit wave, CI red                                           | **5 PRs (Batch B).** Fix CI, then merge.                                |
| **In progress (code)** | Still being built, or code exists without a proper PR             | Open/fix PRs, or keep coding.                                           |
| **Waiting on QA**      | Built; only a human walkthrough left                              | Run [`QA-BATCH.md`](./in-progress/production-readiness/qa/QA-BATCH.md). |
| **Waiting on you**     | Blocked on keys, feeds, lawyer, or `kamewave`                     | You supply the input.                                                   |
| **Parked**             | Draft or stale; do not merge                                      | Decide revive / split / close later.                                    |
| **Saved WIP**          | Uncommitted work was moved to `wip/20261129-*` so nothing is lost | Resume from those branches when you pick the topic up.                  |

**Repo hygiene already done today:** dirty worktrees saved, 35 stashes archived+cleared, ~22 finished worktrees removed. Details: [`archive/operations/branch-cleanup-audit.md`](../archive/operations/branch-cleanup-audit.md).

---

## What you should do next (priority)

1. **Fix CI on Batch B**, then merge those into `develop`.
2. **Retarget notifications #600** from `main` to `develop`.
3. **Open PRs** for team UX (code exists locally, no develop PR yet). Diff finance extras vs merged #580.
4. **Human QA** for Batch A modules (checklist below) on preview / local against `develop`.
5. **Decide** stale PRs #554 (mobile v3) and #488 (AI Studio): revive, split, or close.
6. When ready for production: `develop` → `main` PR, then say **`kamewave`** for any prod Supabase writes.

Do **not** merge parked drafts (#354, #495, #353).

---

## Done recently (already shipped)

These landed on `develop`. Batch A was squash-merged into `develop` on 2026-11-29 (individual PRs, conflicts resolved as they stacked).

### Batch A (merged today)

| What shipped                      | PR                                                    | In plain words                                                               |
| --------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------- |
| OWASP security pass               | [#606](https://github.com/sprmke/kame-space/pull/606) | Guest PII gating, SSRF, secret compare, body cap, auth-matrix gate           |
| Guest journey P0/P1               | [#607](https://github.com/sprmke/kame-space/pull/607) | Auth gate, payment step cost, link unavailable, trip/chat polish             |
| New listing flow honesty          | [#605](https://github.com/sprmke/kame-space/pull/605) | Create-listing UI no longer lies about save/progress                         |
| Messages / Inbox UX               | [#601](https://github.com/sprmke/kame-space/pull/601) | Guest inbox and chat audit findings                                          |
| Templates module UX               | [#598](https://github.com/sprmke/kame-space/pull/598) | Property email/message templates rail and clarity                            |
| Super admin console UX            | [#599](https://github.com/sprmke/kame-space/pull/599) | Tables, filters, contrast, routing from the admin audit                      |
| Reviews module UX                 | [#603](https://github.com/sprmke/kame-space/pull/603) | Org and property reviews layout, a11y, broken flows                          |
| Mascot waiting loop               | [#576](https://github.com/sprmke/kame-space/pull/576) | Playful loading / waiting poses                                              |
| AI receptionist UI audit + booth  | [#579](https://github.com/sprmke/kame-space/pull/579) | Booth fallback and UI audit fixes                                            |
| Finance module UX                 | [#580](https://github.com/sprmke/kame-space/pull/580) | Finance pages review + e2e + slow-mo tour                                    |
| Cancellation / refund / lifecycle | [#566](https://github.com/sprmke/kame-space/pull/566) | Cancel, refund, billing, parking, guest-safety edge cases                    |
| AI receptionist phase 1–2         | [#593](https://github.com/sprmke/kame-space/pull/593) | Discovery, immersive call, safer confirms (kept over audit where they clash) |

### Earlier this week

| What shipped                       | PR                                                                                                                                                                  | In plain words                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Calendar feed default              | [#608](https://github.com/sprmke/kame-space/pull/608)                                                                                                               | New calendar connections turn “create bookings” on by default      |
| For-hosts landing with mascot      | [#594](https://github.com/sprmke/kame-space/pull/594)                                                                                                               | Host marketing landing uses the real mascot; old previews retired  |
| Host dashboard polish              | [#589](https://github.com/sprmke/kame-space/pull/589), [#581](https://github.com/sprmke/kame-space/pull/581), [#577](https://github.com/sprmke/kame-space/pull/577) | Ops-first property board, booking chat links, guest account polish |
| Mascot asset library               | [#587](https://github.com/sprmke/kame-space/pull/587)                                                                                                               | More official mascot poses in the product                          |
| Marketing planner job loop         | [#583](https://github.com/sprmke/kame-space/pull/583)                                                                                                               | Suggest → make → share loop in Marketing Planner                   |
| Trending music picker              | [#582](https://github.com/sprmke/kame-space/pull/582)                                                                                                               | Jamendo / Audius / Instagram songs in video                        |
| Phone video editor                 | [#574](https://github.com/sprmke/kame-space/pull/574)                                                                                                               | Voiceover, captions, trending music on phone                       |
| Local owner test login             | [#575](https://github.com/sprmke/kame-space/pull/575)                                                                                                               | Seeded owner login for local QA                                    |
| WIP preservation guard             | [#565](https://github.com/sprmke/kame-space/pull/565)                                                                                                               | Hooks stop agents from wiping uncommitted work                     |
| Auth logo + profile card restore   | [#564](https://github.com/sprmke/kame-space/pull/564)                                                                                                               | Auth brand bar and “On this device” card back                      |
| Booking chat deep-link plan closed | [#531](https://github.com/sprmke/kame-space/pull/531)                                                                                                               | Docs moved to done                                                 |

Also today: status board + WIP/worktree cleanup on [#610](https://github.com/sprmke/kame-space/pull/610).

---

## Post-merge QA (Batch A on develop)

Run after a Vercel preview on `develop`, or local UI pointed at the shared stack. Prefer the seed org `kame-homes` / property `kame-home`.

| Module           | What to click                                                                 | Edge cases to poke                                                  |
| ---------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Guest journey    | Public form → payment step → submit; expired/bad link screens; trip page help | Missing cost on payment step; signed-out auth gate; soft 404 copy   |
| New listing      | Org → add property / parking                                                  | Mid-wizard refresh; cancel; failed save; no fake “saved”            |
| Inbox / messages | Host inbox + guest `/account/messages` + property chat                        | Empty list, thread handoff, overflow menus as sheets on phone       |
| Templates        | Property templates rail                                                       | Create / edit / preview; phone bottom sheet                         |
| Super admin      | `/admin/*` tables and AI settings                                             | Filter sheets, contrast, kill-switch numbers commit on blur         |
| Reviews          | Org + property reviews                                                        | Respond sheet, fractional stars, archived listing                   |
| Finance          | Property + parking finance                                                    | Ledger sort, recurring delete, summary cards at 375px               |
| Cancellation     | Host cancel sheet; guest trip urgent help; refund paths                       | Paid vs unpaid cancel; help request open/close                      |
| AI receptionist  | Property chat → voice booth; super-admin AI limits                            | Consent, mute, near-cap countdown, booth fallback when avatar fails |
| Security (OWASP) | Smoke only unless you have probe scripts                                      | `get-pay-parking` without token; no deploy unless **`kamewave`**    |

Automated gates already run on each merged PR’s CI. Local after sync: `bun run test:fast` (and optionally `bun run test:e2e:smoke`).

---

## Almost ready (Batch B: CI red)

**Status:** same UX-audit wave as Batch A, but CI failed. Usually `e2e-ci` shard or `static-guards`.

**Your call:** fix CI (or have an agent fix it), then merge like Batch A. Rebase onto current `develop` first (Batch A moved the tip a lot).

| PR                                                    | What this is                                           | What’s wrong               | Call                                                                                                  |
| ----------------------------------------------------- | ------------------------------------------------------ | -------------------------- | ----------------------------------------------------------------------------------------------------- |
| [#604](https://github.com/sprmke/kame-space/pull/604) | **Help & Support UX** across org / property / parking  | `static-guards` fail       | Rebase on develop, fix guard, merge. Extra notes on `wip/20261129-072545-help-support-messages-audit` |
| [#602](https://github.com/sprmke/kame-space/pull/602) | **Settings UX** finish pass (org / property / parking) | `e2e-ci` shard fail        | Rebase, fix or re-run e2e, merge                                                                      |
| [#597](https://github.com/sprmke/kame-space/pull/597) | **Bookings UX** (rail, viewer gates, table semantics)  | `e2e-ci` shard fail        | Rebase, fix or re-run e2e, merge                                                                      |
| [#596](https://github.com/sprmke/kame-space/pull/596) | **Maintenance** reminder loop + UX/a11y follow-up      | `e2e-ci` shard fail        | Rebase, fix or re-run e2e, merge                                                                      |
| [#588](https://github.com/sprmke/kame-space/pull/588) | **Analytics UX** review + e2e + tour                   | `e2e-ci` + `static-guards` | Rebase, fix both, merge                                                                               |

---

## In progress (code still open or not on a develop PR)

**Status:** not finished as a shippable PR into `develop`, or the PR is aimed at the wrong base.

| Topic                                                                      | What this is                                         | Status                                                                                                       | Call                                                                                 |
| -------------------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| **Notifications UX** [#600](https://github.com/sprmke/kame-space/pull/600) | Permissions, a11y, paging on notifications           | PR open but targets **`main`** (wrong)                                                                       | Change base to `develop`, rebase, merge                                              |
| **Team module UX**                                                         | Invite dialog, listing access, RBAC findings         | Code on `feat/team-module-ux-fixes` + saved on `wip/20261129-072549-team-module-ux-fixes`. **No develop PR** | Push branch, open PR into `develop`                                                  |
| **Finance UX (extra)**                                                     | Phone calendar day sheet and more finance fixes      | Local `fix/finance-ux-fixes` (may overlap merged [#580](https://github.com/sprmke/kame-space/pull/580))      | Diff vs develop; fold leftover into a small PR or drop                               |
| **Pricing availability UX**                                                | Pricing calendar, channel sync dialog, range summary | Work saved on `wip/20261129-072537-pricing-availability-uiux`. No PR yet                                     | Resume from WIP branch → PR                                                          |
| **Telegram notifications**                                                 | Delivery, credentials, parking/property broadcast    | Work saved on `wip/20261129-072552-telegram-notification-improve`. Plan still needs prod migration           | Continue coding; prod apply needs **`kamewave`**                                     |
| **Modal close / chrome**                                                   | Shared close button and modal padding rules          | Work saved on `wip/20261129-072557-add-close-button-chrome`                                                  | Resume from WIP → PR, or drop if superseded                                          |
| **Plans / billing snapshot**                                               | Large unfinished plans-billing tree                  | Local only: `wip/20261129-072603-payment-plans-billing-snapshot` (push blocked by workflow file)             | Push with workflow-scoped token, or strip workflow file then push                    |
| **Guest Inbox Meta sync**                                                  | Stop Meta data loss; durable outbox still open       | Phase 1 shipped; phases 2–8 remain                                                                           | Engineering continue ([plan](./in-progress/guest-inbox-meta-sync-overhaul.md))       |
| **Multi-channel calendar**                                                 | Airbnb / Agoda / Booking.com iCal hub                | Released dark; live feeds not connected                                                                      | You supply real Agoda + Booking.com listing URLs                                     |
| **App speed overhaul**                                                     | Boot marks shipped; deeper latency work open         | Needs hosted measurement                                                                                     | Schedule a measure session                                                           |
| **Production readiness**                                                   | Launch checklist / OWASP / QA umbrella               | Residuals on gates 21/22 and operator items                                                                  | Continue via [`production-readiness/`](./in-progress/production-readiness/README.md) |

---

## Waiting on QA (built; human check only)

Implementation is done. These sit in `docs/workflow/for-testing/`. Start with [`QA-BATCH.md`](./in-progress/production-readiness/qa/QA-BATCH.md). Also use the **Post-merge QA (Batch A)** table above for today’s merges.

| Area                                            | What you’re checking          | Blocker if any                |
| ----------------------------------------------- | ----------------------------- | ----------------------------- |
| Superhost, onboarding, host verification        | Batches #1–#3 signed-in walks | None                          |
| CAPTCHA / anti-spam                             | Batch #4                      | Turnstile keys                |
| PWA install / offline / push                    | Device QA                     | Real phones + deploy config   |
| Org team permissions, step-up OTP, activity log | Batches #6–#8                 | Signed-in local or staging    |
| Calendar sync live                              | Real OTA two-way              | Agoda + Booking.com feeds     |
| Smart Pricing, analytics, parking parity        | Product walkthroughs          | Pro account for Smart Pricing |
| Marketing AI video / image                      | Live render quality           | Gemini/Veo billing            |
| Legal / privacy                                 | Policy + consent pass         | Lawyer review                 |
| Help center, chat templates, reviews, etc.      | Click-through per plan        | None beyond time              |

---

## Parked (do not merge until you decide)

| PR                                                    | What this is                            | Why parked                        | Call                                                                 |
| ----------------------------------------------------- | --------------------------------------- | --------------------------------- | -------------------------------------------------------------------- |
| [#554](https://github.com/sprmke/kame-space/pull/554) | Mobile-native v3 shell for phone/tablet | **159 commits behind**, conflicts | Conflict pass + UI re-check, or close if v2 in for-testing is enough |
| [#488](https://github.com/sprmke/kame-space/pull/488) | Marketing AI Studio quality overhaul    | **~3670 behind**, conflicts       | Revive, split into smaller PRs, or close                             |
| [#495](https://github.com/sprmke/kame-space/pull/495) | Public landing below the hero           | Draft; depends on #488            | Stay parked with #488                                                |
| [#354](https://github.com/sprmke/kame-space/pull/354) | Multi-residence config foundation       | Draft labeled **DO NOT MERGE**    | Leave until you explicitly clear it                                  |
| [#353](https://github.com/sprmke/kame-space/pull/353) | Talking mascot preview                  | Prototype, not product routes     | Leave or close                                                       |
| Dependabot #504–#512, #570                            | Dependency bumps into `main`            | Not feature work                  | Handle later, one bump at a time                                     |

---

## Waiting on you (blockers)

| Need                          | Why it matters                                                                   | Unlock                                                                |
| ----------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Fix + merge Batch B           | Finishes the UX audit wave on `develop`                                          | Rebase on `e8ba54396+`, fix CI                                        |
| Retarget #600                 | Notifications PR would land on the wrong branch                                  | Change base to `develop`                                              |
| Decide #554 and #488          | Stops huge stale PRs from rotting                                                | Revive / split / close                                                |
| Push payment-plans WIP        | Only WIP branch not on origin                                                    | Token with `workflow` scope, or remove workflow file from that commit |
| Agoda + Booking.com feed URLs | Calendar multi-channel live QA                                                   | Paste listing URLs                                                    |
| Gemini/Veo paid key           | AI Studio samples + live video QA                                                | Enable billing on the key                                             |
| Lawyer review                 | Legal/privacy for-testing item                                                   | External review                                                       |
| **`kamewave`**                | Prod apply for Telegram migration, settings Phase 6, some activity-log leftovers | Type unlock when you want prod DB writes                              |
| `develop` → `main`            | Puts Batch A on production Vercel                                                | Open release PR when QA looks good                                    |

---

## Saved WIP branches (nothing lost)

Uncommitted work from dirty Orca worktrees was committed onto these branches on 2026-11-29. Feature worktrees are clean. Resume by checking out the WIP branch (or cherry-picking from it).

| Branch                                               | Plain description                                                    | Next when you resume            |
| ---------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------- |
| `wip/20261129-072502-public-landing-redesign-dirty`  | Leftover landing / Obsidian / e2e files from the public landing work | Keep with parked #495           |
| `wip/20261129-072537-pricing-availability-uiux`      | Pricing calendar + channel sync UX edits                             | Turn into a develop PR          |
| `wip/20261129-072542-marketing-planner-screenshots`  | QA screenshots for planner (feature already merged)                  | Keep for docs or delete later   |
| `wip/20261129-072545-help-support-messages-audit`    | Extra messages audit notes for help/support                          | Attach to #604 if useful        |
| `wip/20261129-072549-team-module-ux-fixes`           | Team invite / listing access edits                                   | Open develop PR                 |
| `wip/20261129-072552-telegram-notification-improve`  | Telegram delivery / seed / broadcast edits                           | Continue telegram plan          |
| `wip/20261129-072557-add-close-button-chrome`        | Modal close + chrome pass (~74 files)                                | Review → PR or drop             |
| `wip/20261129-072603-payment-plans-billing-snapshot` | Large plans/billing snapshot (**local only**)                        | Push when workflow scope allows |
| `wip/20261129-072608-desktop-mobile-attach-admin`    | Small local-admin attach script tweak                                | Fold into #554 or drop          |
| `wip/20261129-072612-turtle-mascot-integration`      | Extra mascot empty-state edits after library ship                    | Review vs shipped mascot PRs    |
| `wip/20261129-072616-ai-receptionist-before-matrix`  | “Before” Playwright harness for receptionist                         | Keep for comparison with #593   |
| `wip/20261129-072621-release-2026-11-19-backups`     | Pre-ship schema dump                                                 | Archive only; do not merge      |

Live `git stash` list is **empty**. Older stashes live only as `archive/stash-*` branches ([stash archive](../archive/operations/stash-archive.md)).

---

## Longer backlog (not the merge queue)

| Stage       | How many plans | What it means         |
| ----------- | -------------- | --------------------- |
| Done        | 131            | Closed plans          |
| For testing | 43             | Built; QA only        |
| In progress | 30             | Code still open       |
| Planned     | 21             | Approved, not started |
| Intake      | 6              | Ideas / designs       |

Examples still open in `in-progress/`: Inbox Meta phases 2–8, parking hardening, contextual help P2–P10, property archive lifecycle, marketing themes/poster/video leftover tasks. Full table: [`in-progress/README.md`](./in-progress/README.md).

---

## Notes for agents

1. Prefer this board over stale worktree guesses.
2. Never mass-rebase or delete worktrees without preserving dirty work (`bun run wip:save`).
3. Owner approves merges; Batch A was explicitly approved 2026-11-29.
4. After finishing a module, update this file’s row in the same change.
5. Prod Supabase / DB deploys still require **`kamewave`**.

Back to [`workflow/README.md`](./README.md) · disposition
[`MODULE-DISPOSITION.md`](./in-progress/production-readiness/qa/MODULE-DISPOSITION.md).
