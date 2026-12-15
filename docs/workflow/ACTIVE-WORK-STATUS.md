---
title: 'Active work status board'
status: active
tags: [workflow, status, branches, prs, agents]
updated: 2026-11-30
kind: reference
baseline_sha: '582671b9b'
baseline_note: 'origin/develop tip — guest home hero (#630); Batch A already on develop and on main via #623'
---

# Active work status board

**Updated:** 2026-11-30. Checked against `develop` at `582671b9b` (guest home hero copy). All Batch B
UX PRs were **merged onto current develop** in this pass (conflicts resolved; CI re-running).
Production (`main`) already has Batch A via [#623](https://github.com/sprmke/kame-space/pull/623).
Further prod Supabase writes still need **`kamewave`**.

**How to use this page:** each row answers three things: what the work is, where it stands, and what to do next. Agents read this first after a gap. Full plan lists stay in [`in-progress/`](./in-progress/README.md) and [`for-testing/`](./for-testing/README.md).

---

## The short version

| Status                 | Meaning here                                                      | Count / call                                                            |
| ---------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------- |
| **Done recently**      | Already on `develop` (and Batch A on `main`)                      | Batch A shipped. See § Done.                                            |
| **Merge next**         | Synced to develop; CI running or green                            | **Batch B + Public Pages + Notifications.** Priority table below.       |
| **In progress (code)** | Still being built, or code exists without a proper PR             | Team UX (#618 / #643), pricing WIP (#644).                              |
| **Waiting on QA**      | Built; only a human walkthrough left                              | Run [`QA-BATCH.md`](./in-progress/production-readiness/qa/QA-BATCH.md). |
| **Waiting on you**     | Blocked on keys, feeds, lawyer, decisions, or `kamewave`          | Parked PR decisions (#642), feed URLs, Gemini key.                      |
| **Parked**             | Draft or stale; do not merge                                      | #554, #488, #495, #354, #353.                                           |
| **Saved WIP**          | Uncommitted work was moved to `wip/20261129-*` so nothing is lost | Resume from those branches when you pick the topic up.                  |

---

## Merge priority (check these first)

Order for review and merge into `develop`. Higher = ship sooner (host/guest pain or CI-ready).

| Pri | PR                                                    | Module         | Sync                              | Evidence                                | Why first                                              |
| --- | ----------------------------------------------------- | -------------- | --------------------------------- | --------------------------------------- | ------------------------------------------------------ |
| 1   | [#604](https://github.com/sprmke/kame-space/pull/604) | Help & Support | Merged develop 2026-11-30         | 31 before/after + 6 recordings in PR    | Was CI green before sync; host support path            |
| 2   | [#596](https://github.com/sprmke/kame-space/pull/596) | Maintenance    | Merged develop 2026-11-30         | Before/after gallery + tour in PR       | Was CI green; reminder loop / mark-done is operational |
| 3   | [#629](https://github.com/sprmke/kame-space/pull/629) | Public Pages   | Merged develop + brand allowlist  | 18 comparisons + 6 recordings committed | Gallery/editor crashes and guest dead ends             |
| 4   | [#600](https://github.com/sprmke/kame-space/pull/600) | Notifications  | **Retargeted to develop** + merge | Release assets + docs pairs             | Permissions/paging bugs; was aimed at wrong base       |
| 5   | [#602](https://github.com/sprmke/kame-space/pull/602) | Settings       | Conflicts resolved + develop      | Docs + release walkthroughs             | Org settings crash + phone/desktop polish              |
| 6   | [#597](https://github.com/sprmke/kame-space/pull/597) | Bookings       | Unshallowed + develop merge       | COMPARISON.md + recordings              | Rail / viewer gates; host daily path                   |
| 7   | [#588](https://github.com/sprmke/kame-space/pull/588) | Analytics      | Conflicts resolved + develop      | Tour + before/after in PR               | Charts/KPIs; lower urgency than ops modules            |

All of the above were **MERGEABLE** after the 2026-11-30 sync (GitHub `BLOCKED` only while CI re-runs). None looked obsolete against Batch A; module-owned files were still the delta.

**Do not merge yet:** #554, #488, #495, #354, #353 (parked). Dependabot into `main` later.

---

## What you should do next (priority)

1. **Review and merge** in the order above as each PR’s CI goes green.
2. **Human QA** Batch A on `main` / preview (table below) if not already done.
3. **Team UX:** push branch and open PR ([#643](https://github.com/sprmke/kame-space/issues/643), closes [#618](https://github.com/sprmke/kame-space/issues/618)).
4. **Decide** parked [#554](https://github.com/sprmke/kame-space/pull/554) / [#488](https://github.com/sprmke/kame-space/pull/488) ([#642](https://github.com/sprmke/kame-space/issues/642)).
5. When ready for more production cutovers: `develop` → `main` PR; say **`kamewave`** only for Supabase writes.

Do **not** merge parked drafts (#354, #495, #353).

---

## Done recently (already shipped)

These landed on `develop`. Batch A was squash-merged into `develop` on 2026-11-29, then released to `main` via [#623](https://github.com/sprmke/kame-space/pull/623).

### Batch A (merged)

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

### Since Batch A (also on develop)

| What shipped                  | PR                                                    | In plain words                        |
| ----------------------------- | ----------------------------------------------------- | ------------------------------------- |
| Guest journey date pick       | [#622](https://github.com/sprmke/kame-space/pull/622) | Month-end resilience + status board   |
| Guest home + for-hosts refine | [#626](https://github.com/sprmke/kame-space/pull/626) | Booking story and book-direct cards   |
| Guest home hero copy          | [#630](https://github.com/sprmke/kame-space/pull/630) | Hero copy and lead width              |
| Batch A → production          | [#623](https://github.com/sprmke/kame-space/pull/623) | `develop` → `main` release of Batch A |

---

## Post-merge QA (Batch A on develop / main)

Run after a Vercel preview on `develop` or `main`, or local UI pointed at the shared stack. Prefer the seed org `kame-homes` / property `kame-home`.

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

## Batch B + follow-ons (synced 2026-11-30)

**Status:** each head was updated with `origin/develop`. Relevance re-checked: none of these modules were superseded by Batch A; keep and merge.

| PR                                                    | Module         | Sync note                                                  | Evidence                                           | Deferred issues filed                                                                                           |
| ----------------------------------------------------- | -------------- | ---------------------------------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| [#604](https://github.com/sprmke/kame-space/pull/604) | Help & Support | Clean merge                                                | `help-support-ux-review/` screenshots + recordings | —                                                                                                               |
| [#596](https://github.com/sprmke/kame-space/pull/596) | Maintenance    | Clean merge                                                | QA gallery + tour                                  | —                                                                                                               |
| [#629](https://github.com/sprmke/kame-space/pull/629) | Public Pages   | Brand allowlist + merge                                    | `public-pages-ux-review/comparisons/` + recordings | [#633](https://github.com/sprmke/kame-space/issues/633)–[#637](https://github.com/sprmke/kame-space/issues/637) |
| [#600](https://github.com/sprmke/kame-space/pull/600) | Notifications  | Base changed `main` → `develop`; BottomTabBar kept develop | Release assets + docs                              | —                                                                                                               |
| [#602](https://github.com/sprmke/kame-space/pull/602) | Settings       | package.json + parking test imports                        | Docs + release walkthroughs                        | —                                                                                                               |
| [#597](https://github.com/sprmke/kame-space/pull/597) | Bookings       | Unshallow local clone; FAB suppressors combined            | COMPARISON.md + recordings                         | —                                                                                                               |
| [#588](https://github.com/sprmke/kame-space/pull/588) | Analytics      | StatCard + scripts kept both sides                         | Tour + before/after                                | —                                                                                                               |

Note: develop tip CI has been red on unrelated `channelSync.spec.ts` horizontal scroll. Treat that as a tip flake/regression, not as a Batch B module failure, until proven otherwise.

---

## In progress (code still open or not on a develop PR)

| Topic                                                                      | Status                                          | Call                                                    |
| -------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------- |
| **Team module UX** [#618](https://github.com/sprmke/kame-space/issues/618) | Code local / WIP; no develop PR                 | [#643](https://github.com/sprmke/kame-space/issues/643) |
| **Pricing availability UX**                                                | `wip/20261129-072537-pricing-availability-uiux` | [#644](https://github.com/sprmke/kame-space/issues/644) |
| **Guest G7 self-serve resend**                                             | Deliberate defer after #607                     | [#638](https://github.com/sprmke/kame-space/issues/638) |
| **Guest polish G17–G27**                                                   | Untouched                                       | [#639](https://github.com/sprmke/kame-space/issues/639) |
| **Super admin leftovers**                                                  | After #599                                      | [#640](https://github.com/sprmke/kame-space/issues/640) |
| **Templates bulk actions**                                                 | After #598                                      | [#641](https://github.com/sprmke/kame-space/issues/641) |
| **Guest Inbox Meta sync**                                                  | Phase 1 shipped; 2–8 open                       | Continue plan                                           |
| **Multi-channel calendar**                                                 | Released dark; live feeds not connected         | Need Agoda + Booking.com URLs                           |
| **App speed / production readiness**                                       | Open plans                                      | Continue via in-progress docs                           |

---

## Waiting on QA (built; human check only)

Implementation is done. These sit in `docs/workflow/for-testing/`. Start with [`QA-BATCH.md`](./in-progress/production-readiness/qa/QA-BATCH.md). Also use the **Post-merge QA (Batch A)** table above.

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

---

## Parked (do not merge until you decide)

| PR                                                    | What this is                  | Why parked             | Call                                                    |
| ----------------------------------------------------- | ----------------------------- | ---------------------- | ------------------------------------------------------- |
| [#554](https://github.com/sprmke/kame-space/pull/554) | Mobile-native v3 shell        | Far behind, conflicts  | [#642](https://github.com/sprmke/kame-space/issues/642) |
| [#488](https://github.com/sprmke/kame-space/pull/488) | Marketing AI Studio overhaul  | Far behind, conflicts  | Same decision issue                                     |
| [#495](https://github.com/sprmke/kame-space/pull/495) | Public landing below the hero | Draft; depends on #488 | Stay parked with #488                                   |
| [#354](https://github.com/sprmke/kame-space/pull/354) | Multi-residence foundation    | Draft **DO NOT MERGE** | Leave until cleared                                     |
| [#353](https://github.com/sprmke/kame-space/pull/353) | Talking mascot preview        | Prototype              | Leave or close                                          |
| Dependabot into `main`                                | Dependency bumps              | Not feature work       | Later, one bump at a time                               |

---

## Waiting on you (blockers)

| Need                            | Why it matters                                              | Unlock                 |
| ------------------------------- | ----------------------------------------------------------- | ---------------------- |
| Merge Batch B in priority order | Finishes the UX audit wave on `develop`                     | Review + green CI      |
| Team PR (#643)                  | Closes #618                                                 | Push branch + open PR  |
| Decide #554 / #488 (#642)       | Stops huge stale PRs from rotting                           | Revive / split / close |
| Agoda + Booking.com feed URLs   | Calendar multi-channel live QA                              | Paste listing URLs     |
| Gemini/Veo paid key             | AI Studio samples + live video QA                           | Enable billing         |
| Lawyer review                   | Legal/privacy for-testing item                              | External review        |
| **`kamewave`**                  | Prod DB writes (Telegram migration, settings Phase 6, etc.) | Type unlock when ready |

---

## Saved WIP branches (nothing lost)

Uncommitted work from dirty Orca worktrees was committed onto `wip/20261129-*` branches on 2026-11-29. Resume by checking out the WIP branch (or cherry-picking from it). Full table remains in git history of this file from 2026-11-29; primary resume targets:

| Branch                                            | Next                                                    |
| ------------------------------------------------- | ------------------------------------------------------- |
| `wip/20261129-072549-team-module-ux-fixes`        | [#643](https://github.com/sprmke/kame-space/issues/643) |
| `wip/20261129-072537-pricing-availability-uiux`   | [#644](https://github.com/sprmke/kame-space/issues/644) |
| `wip/20261129-072545-help-support-messages-audit` | Fold notes into #604 if still useful                    |
| Other `wip/20261129-*`                            | Resume when that topic is picked up                     |

---

## Related

- In-progress plans: [`in-progress/README.md`](./in-progress/README.md)
- For-testing: [`for-testing/README.md`](./for-testing/README.md)
- Branch cleanup audit: [`../archive/operations/branch-cleanup-audit.md`](../archive/operations/branch-cleanup-audit.md)
