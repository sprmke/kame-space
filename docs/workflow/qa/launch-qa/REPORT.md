---
stage: in-progress
title: 'Launch QA campaign: final report'
status: active
updated: 2026-12-20
kind: reference
---

# Launch QA campaign — report

Plan: [`../../planned/launch-qa-campaign.md`](../../planned/launch-qa-campaign.md). Live dashboard:
[`README.md`](./README.md). Full coverage ledger: [`COVERAGE.md`](./COVERAGE.md). Raw register:
[`findings.json`](./findings.json) (264 entries). This report is the single thing to read first.

**Baseline:** `origin/main` `b9fe0f143` (2026-12-17) · `origin/develop` `61fe96d17`→`544eb910c`-era
(2026-12-20, advancing as other work merged during the campaign).

## Scorecard

|                                                                                                                                              | Count                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Worker dispatches run (covering 33 of the 45 planned workstreams, plus 8 follow-up verification/retry rounds on the highest-stakes findings) | 41                                          |
| Findings in the register                                                                                                                     | 264                                         |
| — P0                                                                                                                                         | 4                                           |
| — P1                                                                                                                                         | 35                                          |
| — P2                                                                                                                                         | 123                                         |
| — P3                                                                                                                                         | 100                                         |
| GitHub issues filed                                                                                                                          | 73 new + 13 comments on pre-existing issues |
| Private security advisories                                                                                                                  | 3 (1 confirmed live, 2 narrow/low-impact)   |
| Security-sensitive findings                                                                                                                  | 14                                          |

**Go/no-go: not yet.** 4 confirmed P0s block a clean launch call; none need more than a targeted fix (all
have a clear root cause and fix direction already written into their issue).

## The 4 P0s — fix before launch

| #                                                                                                             | What                                                                                                                                                               | Confirmed how                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [GHSA-fc2r-w3jg-mqvw](https://github.com/sprmke/kame-space/security/advisories/GHSA-fc2r-w3jg-mqvw) (private) | Any user who creates a free parking listing can read another org's full booking (guest PII, documents, payment receipts) via `get-booking`'s parking-scope branch. | Two independent methods: a mocked handler test, then a blind live two-tenant repro on local, both before and after controls confirmed. Not tested on production. |
| [#778](https://github.com/sprmke/kame-space/issues/778)                                                       | Guests can't book any stay crossing New Year — a date comparison treats dates as strings. Live since Nov 3; it is currently December.                              | Live-reproduced on local, re-verified directly against source by the coordinator.                                                                                |
| [#779](https://github.com/sprmke/kame-space/issues/779)                                                       | Opening a Ready-for-check-in booking's detail page — zero clicks — silently marks the guest as fully paid, corrupting refund math.                                 | Live-reproduced, re-verified directly against source.                                                                                                            |
| [#797](https://github.com/sprmke/kame-space/issues/797)                                                       | A new listing can be permanently, invisibly stranded as "approved but inactive" depending on verification order, with no operator visibility.                      | Reproduced on two separate fresh host accounts, re-verified directly against source.                                                                             |

## Notable P1s (35 total — see the issue list below for all of them)

- **[#812](https://github.com/sprmke/kame-space/issues/812)** — date-change and AI price quotes price every night one calendar day early (UTC vs Manila), and the host can't approve above the wrong quote: real, uncorrectable revenue loss.
- **[#816](https://github.com/sprmke/kame-space/issues/816)/[#817](https://github.com/sprmke/kame-space/issues/817)/[#818](https://github.com/sprmke/kame-space/issues/818)** — org Settings is owner-only at the API regardless of role, Settings sub-sections use inconsistent permission keys, and accepting a team invite can silently deactivate an active org admin (seat math bug).
- **[#823](https://github.com/sprmke/kame-space/issues/823)/[#824](https://github.com/sprmke/kame-space/issues/824)** — paying to reactivate a suspended plan doesn't restore paused team members; org-level paid features get refused to paying orgs over listing status.
- **[#826](https://github.com/sprmke/kame-space/issues/826)** — a genuinely new, previously-uncatalogued calendar-sync conflict-detection gap (two overlapping reservations from the same feed in one pull never get flagged against each other).
- **[#798](https://github.com/sprmke/kame-space/issues/798)** — two shipped edge-function crashes that CI's type-check allowlist missed entirely — this is itself a process gap, not just a bug.
- **[#768](https://github.com/sprmke/kame-space/issues/768)** — a real time bomb: 9 flaky-test quarantine entries expire Dec 31 citing 3 already-deleted issues; CI and the deploy gate likely go red Jan 1 with no one working the fix.
- **[#756](https://github.com/sprmke/kame-space/issues/756)/[#757](https://github.com/sprmke/kame-space/issues/757)** — two UX findings from a month-old audit, reconfirmed still live today, now actually tracked on GitHub for the first time.

Full P0/P1 list: `gh issue list -R sprmke/kame-space --label qa-launch-2026-12 --label "priority:p0,priority:p1"`.

## What's confirmed healthy (the good news, don't re-test these)

- **Core booking math.** Multi-night pricing with overrides and fees, and 3 refund scenarios, all matched
  by hand, host view, guest view and the stored record — to the peso.
- **Concurrency.** 8 parallel overlapping booking-insert attempts produced exactly 1 success and 7
  rejections. Two guests cannot double-book the same dates.
- **Webhook idempotency.** A PayMongo webhook replay cannot double-record a payment.
- **RBAC isolation.** 161 role × section cells and 77 write/escalation probes across 7 fresh custom roles:
  every unauthorized write or self-escalation attempt correctly returned 403, zero cross-listing leak.
- **Cross-org isolation.** 28 org/property pages checked as an owner and as an invited admin of a second
  org: zero cross-org data bleed.
- **Plan/tier gating.** 13 billing-lifecycle stops × 10 gated API probes: no feature ever available below
  its tier, no downgrade ever took effect early.
- **Browser matrix.** WebKit and Firefox reproduce the one known a11y gap identically to Chromium; no new
  cross-browser breakage found.

## Private handling (security-sensitive, not public)

| Advisory              | What                                                                                                                     | Status                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `GHSA-fc2r-w3jg-mqvw` | Cross-tenant booking read (see P0 above)                                                                                 | Confirmed live-equivalent, `now`-band to-do card posted                                                     |
| `GHSA-j84g-hgx3-gmh3` | Super-admin emails (`VITE_SUPER_ADMIN_EMAILS`) ship in the public JS bundle                                              | Known trade-off from a month ago, never decided; `today`-band card posted, needs a keep-or-replace decision |
| `GHSA-38f2-fhpw-55xg` | Guest chat AI can be made to falsely confirm a refund/waiver happened (prompt injection, narrow — no actual data change) | `today`-band card posted                                                                                    |

No email addresses or other PII appear anywhere in this campaign's output, including this report.

## What was not tested, and why

- **Production, authenticated.** No production persona session was ever established (needs you to sign in
  once per persona; see the plan's decision 2). Every host/guest-authenticated check ran on the local
  stack instead. Super admin on production was checked read-only/anonymous only.
- **Real devices.** The 30-minute device pass (native install, push, in-app browsers) never happened.
- **B2 (guest edge cases), B5 (host busy week), B8 (super admin day), B11's archive/delete and
  contract-expiry checks.** Blocked by the shared local Docker stack dying partway through the campaign
  (every container exit 137, consistent with Docker Desktop's 8GB allocation under this session's
  concurrent load) — see the `NEEDS MIKE` item below.
- **B9 (marketing creator), B10 (AI quality)** — not run as separate workstreams, but substantially
  covered by A7 (full Marketing sweep) and C4/C4-LIVE (AI security + functional probes), so not a real gap.
- **Z6 (ZAP baseline)** — not run; would also need Docker, same constraint as above.
- **Live PayMongo signed-webhook replay, real Meta/Telegram connections, real push delivery, real email
  delivery** — all deliberately not attempted; these need real external accounts or secrets this campaign
  doesn't have and shouldn't use.

## What this surfaced about the campaign's own tooling

- **Cursor is broken on this machine** (3/3 "Cursor couldn't start" failures, unrelated worktrees) — a
  non-blocking to-do card is posted; every Cursor-assigned workstream ran on Claude/Codex instead.
- **OpenCode hit its usage cap** early and didn't recover within this session's window; same reassignment.
- **A seed-script bug** (`scripts/dev/seed/01-identity.sql`, `04-team.sql`: `'[]'::jsonb` placeholder
  permissions) locked out the org manager and all 3 built-in parking roles — found twice independently
  before the pattern was recognized and consolidated into one issue (#777).
- **Docker/local-stack capacity** is the binding constraint on how much more of this campaign can run
  unattended; see the `NEEDS MIKE` item.

## Mike's decisions, consolidated

1. **`NEEDS MIKE`: Docker Desktop's memory allocation (8GB, shared with other running projects) blocked
   the last ~4 local-lane workstreams** | Default: raise the limit or free up other containers, then I
   resume B2/B5/B8/B11's remainder.
2. **`NEEDS MIKE`: keep or replace `VITE_SUPER_ADMIN_EMAILS`** (`GHSA-j84g-hgx3-gmh3`) | Default: replace
   with PostHog-internal filtering, per the already-scoped alternative from a month ago.
3. **`NEEDS MIKE`: how urgently to fix the 4 P0s** | Default: all four are small, well-understood fixes;
   recommend they ship ahead of the normal backlog queue, through the normal review gate, not an emergency
   bypass.
4. **`NEEDS MIKE`: production persona sign-in and the real-device pass** — still open from the plan's
   original decisions, never actioned this session.
5. **`NEEDS MIKE`: whether to continue the remaining ~12 workstreams** once Docker capacity allows, or
   treat this report as sufficient for a launch go/no-go call now.

## How to pick this back up

Everything needed to resume is in this folder: `known-index.json` for dedupe, `COVERAGE.md` for exactly
what's left and why, `findings.json` for the full raw register. Briefs for every workstream run this
session are preserved at `kame-ops/state/briefs/launch-qa-*.md` and can be re-dispatched once the Docker
constraint clears.
