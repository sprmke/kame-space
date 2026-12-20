---
stage: in-progress
title: 'Launch QA campaign: live dashboard'
status: active
tags: [qa, production-readiness, security, performance, a11y, ux, agents]
updated: 2026-12-20
kind: reference
---

# Launch QA campaign — live dashboard

**Read [`REPORT.md`](./REPORT.md) first** — the scorecard, the 4 P0s, what's confirmed healthy, what wasn't
tested and why, and the open decisions for Mike. This file is the blow-by-blow workstream log underneath it.

Plan: [`../../planned/launch-qa-campaign.md`](../../planned/launch-qa-campaign.md). This file is the status board;
update it after every workstream reports. Coverage ticks: [`COVERAGE.md`](./COVERAGE.md). Findings:
[`findings.json`](./findings.json). Dedupe source: [`known-index.json`](./known-index.json). Session notes:
`sessions/<ID>.md`.

**Baseline:** `origin/main` `b9fe0f143` (2026-12-17) · `origin/develop` `61fe96d17` (2026-12-20)

**GitHub tracking:** label `qa-launch-2026-12`, milestone
[Launch readiness](https://github.com/sprmke/kame-space/milestone/1), board
[Kame Homes - New](https://github.com/users/sprmke/projects/2).

## Phase 0 status

| Step                                      | Status            | Note                                                                                                                                                      |
| ----------------------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Baseline SHAs recorded                    | done              | see above                                                                                                                                                 |
| Tracker skeleton                          | done              | this folder                                                                                                                                               |
| Known-index (dedupe)                      | done              | 58 open GitHub issues indexed; UX register + ledger referenced by path                                                                                    |
| GitHub label + milestone                  | done              | created 2026-12-20                                                                                                                                        |
| Tooling: gitleaks, osv-scanner            | available         |                                                                                                                                                           |
| Tooling: k6, semgrep                      | **not installed** | brew blocked by `/opt/homebrew` ownership (needs `sudo chown`, not run without Mike); Z2/C6 workers try `pip --user` / Docker images, else mark `not run` |
| Tooling: Docker daemon                    | started           |                                                                                                                                                           |
| Supabase advisors via MCP                 | **blocked**       | `SUPABASE_ACCESS_TOKEN` not exported in this session; Z3 worker uses the `supabase` CLI / static migration review instead                                 |
| Production personas (G1, H1, SA sessions) | **needs Mike**    | see `NEEDS MIKE` below                                                                                                                                    |
| Local stack seeded                        | pending           | first local-lane worker seeds it                                                                                                                          |

## Workstream status

| ID              | Title                                            | Lane | Provider                                                                     | Status   | Dispatch         | Findings filed                                       |
| --------------- | ------------------------------------------------ | ---- | ---------------------------------------------------------------------------- | -------- | ---------------- | ---------------------------------------------------- |
| Z1              | Local suite health                               | L    | claude (retry 2; opencode capped, cursor failed to start)                    | **done** | ctx_f6730806a0ac | #768 #769, comment on #753                           |
| Z2              | Security scanners (static)                       | L    | claude (retry; cursor failed to start)                                       | **done** | ctx_f50c24e50b75 | #747 #749 #750 #751 #753                             |
| Z3              | Supabase advisors                                | P    | (direct, blocked)                                                            | blocked  | n/a              | SUPABASE_ACCESS_TOKEN not exported                   |
| Z-SCAN (Z4/5/6) | Lighthouse, axe, ZAP                             | P+L  | codex (retry; opencode2 capped); prod Lighthouse run by coordinator directly | **done** | ctx_7c0aafea9ae5 | #748 #752 #753                                       |
| A1              | Public discovery sweep                           | P    | codex                                                                        | **done** | ctx_d4dd9add078d | #756 #757 #758, comments on #753 #755                |
| C3              | Web client security                              | L+P  | claude                                                                       | **done** | ctx_b0df2488cee4 | GHSA-j84g-hgx3-gmh3 (private), comment on #753       |
| C14             | SEO and sharing                                  | P    | codex                                                                        | **done** | ctx_ccec3d1b2d15 | #755, comment on #753                                |
| C13             | Operations health                                | L+P  | codex                                                                        | **done** | ctx_a4ffc641c182 | #759, comment on #753                                |
| C5              | Privacy                                          | L+P  | codex                                                                        | **done** | ctx_ebad1911c8b3 | #762 #763 #764, comment on #753                      |
| C15             | Docs truth                                       | L+P  | codex (retry; cursor failed to start a 3rd time)                             | **done** | ctx_6fa3f200b3c0 | #765 #766, comment on #758                           |
| C1              | authZ/IDOR                                       | L+P  | claude                                                                       | **done** | ctx_5d6357853ecc | GHSA-fc2r-w3jg-mqvw (private), #773, comment on #753 |
| C1-VERIFY       | Cross-tenant get-booking leak (blind live repro) | L    | claude (retry; codex stopped itself on a safety check)                       | **done** | ctx_a644399e31ad | GHSA-fc2r-w3jg-mqvw (confirmed)                      |

**CONFIRMED by second independent method.** The blind live repro reproduced `QA-SEC-101` exactly on two fresh
synthetic local tenants: HTTP 200 with the full 181-field booking row (guest name, email, phone, address,
Facebook name, valid-ID and payment-receipt references, nationality, unit owner, owner contact all present),
while six controls on every legitimate scope correctly returned 401/403/404. **Scope is wider than first
reported**: not limited to parking pre-claim broadcasts — the `parking_id == null` check admits every
property booking on the platform plus parking bookings in states like `NO_HOST_AVAILABLE`/`CANCELLED`/
`PENDING_HOST_ACCEPTANCE`, for any parking the caller controls. All synthetic test data created and deleted,
verified at 0 rows. Advisory `GHSA-fc2r-w3jg-mqvw` updated with the confirmed-live findings and widened
scope. The `now`-band to-do card for Mike already links the advisory, which now carries the full confirmed
picture.
| B1 | Guest stay journey end-to-end | L | claude | **done** | ctx_8056e78d05f4 | #778 #779 #780 #781 #783 #784 #785 #786, comments on #628 #724 #753 |
| A10 | Super admin sweep | P+L | codex | **done** | ctx_ab7d4f54e9e5 | #774, comments on #753 |
| C9 | Mobile and PWA | P+L | codex | **done** | ctx_e95715fc1101 | comment on #753 |
| C4 | LLM/agent security (static) | L | codex | **done** | ctx_16fc53da1042 | #775 |
| C4-LIVE | LLM/agent security (live injection probes) | L | claude | **done** | ctx_63776bd37dec | GHSA-38f2-fhpw-55xg (private), #782 |
| A5 | Host org level sweep | L | codex | **done** | ctx_0b6daede578c | #777, #789, comment on #753 |
| A8 | Property public pages, team, settings | L | codex | **done** | ctx_575878ed4730 | #791, comment on #753 |
| C10 | UX critique (impeccable skill) | P+L | codex | **done** | ctx_ba3b08e95580 | #794 #795 #796, comment on #753 |

**C10 (impeccable critique) scores, all rated "Acceptable" (middle tier, not excellent):** public discovery
21/40 · guest booking 23/40 · host dashboard and bookings 25/40 · settings and public pages 24/40 ·
super-admin overview and approvals 22/40. Two independent sub-agent passes per surface, as the skill's
rubric designs it. One P1 (`QA-GST-C1001`): the guest booking form's required ID and payment-receipt
uploads have **no keyboard trigger at all** — a hidden file input inside a non-tabbable label, confirmed
directly by the coordinator — a keyboard-only user cannot complete a booking (#796). 6 P2s split into a
guest payment-ordering/mobile-scroll bundle (#794) and a super-admin filter/scope-confusion bundle (#795,
including an approvals filter that silently excludes the thing its label names). 4 P3s on #753.
| B4 | New host onboarding journey | L | claude | **done** | ctx_aea76d9b3adb | #797 #798 #799 #802 #803 #804 #805, comment on #753 |
| A4 | Auth, onboarding entry, invites | P+L | codex | **done** | ctx_bfb8a1fd5ca6 | comment on #753 |
| A9 | Parking host sweep | L | codex | **done** | ctx_7465c8c8f270 | #793, comments on #777 #783 #753 |
| A6 | Property dashboard/bookings/finance/pricing/analytics/maintenance | L | codex | **done** | ctx_862e07e2109d | #800 #801, comment on #753 |
| A11 | Cross-cutting chrome, overlays, PWA, error pages | P+L | codex | **done** | ctx_26f979cf2506 | #808, comment on #753 |
| A7 | Property marketing/inbox/reviews/notifications/templates | L | claude | **partial** (marketing done, rest blocked) | ctx_ff5c6511c729 | #809, comment on #753 |
| C12 | Money/data integrity audit | L | claude (retry; codex stopped itself on a safety check) | **done** | ctx_57176ccbc905 | #812, #813, comments on #654 #771 |

**C12 verified good news first:** multi-night pricing with overrides and a pet fee matched by hand, host
Review Pricing, and the saved booking exactly (₱32,400). All 3 refund scenarios (flexible self-cancel, firm
guest request, host cancel) matched to the peso across guest view, host view and the stored record. **8
parallel overlapping booking inserts produced exactly 1 success and 7 `BOOKING_DATE_CONFLICT` rejections**
— the database guard genuinely prevents double-booking under real concurrency. PayMongo webhook replay
can't double-record a payment (`event_id` is unique, fulfilment checks status first).

**What's actually broken, confirmed directly by the coordinator:** server-side date-change quotes (and the
AI/voice assistant's own price tools) price every night **one calendar day early**, because
`new Date('...T00:00:00+08:00')` is built then read with local getters on a UTC-runtime edge function —
and the host cannot approve above the resulting wrong (lower) quote, so this is real, uncorrectable revenue
loss on every date-change request (#812). A related display bug: approving an in-time cancellation can show
the host a ₱0 refund preview while actually recording the full amount — folded into the existing #654
cluster rather than filed fresh. 3 more P2 data bugs bundled (#813): a missing-refund self-heal that uses
the wrong cancellation policy, iCal imports misreading time zones, and default holiday premiums that
silently expire Jan 1, 2027.
| B6 | Team/RBAC matrix | L | codex | **blocked** (wedged edge runtime, 0 findings) | ctx_cbdd98cf26be | needs a retry after the stack recovers |
| C7 | Real-user performance (prod, no local stack needed) | P | codex | **done** | ctx_ccb0533faed2 | #814 |

**C7 note:** the worker's local mobile-replay LCP numbers (18-28s) were flagged by it as likely inflated
(no production compression, some assets missing); the coordinator re-measured `/` and `/properties`
directly against production with true `--throttling-method=simulate --form-factor=mobile` and got lower
but still poor numbers (LCP 9.1s and 15.5s). Filed with the corrected numbers, folded into the existing
app-speed effort rather than treated as a new investigation (#814).
| A7-REMAINDER | Property inbox, reviews, notifications, templates (retry) | L | claude | **done** | ctx_9fcdd11d452b | #821, comments on #786 #810 #809 #783 #753 |

**A7-REMAINDER completes A7's original scope.** 19 findings, 0 P0/P1. 3 new P2s bundled (#821): an inbox
delta refresh that strips property/booking context from the open thread, quick-reply placeholders that
insert literal label text instead of a real token, and no audit trail at all for quick-reply/automation
changes. 3 more P2s turned out to be the **same root cause** as earlier findings reappearing in a new
surface — commented on the existing issues instead of filed fresh (#786 token-minting, #810 missing email
template, #809's focus-drop bug confirmed **systemic across ~126 files**, not isolated to one dialog). 13
P3s bundled on #753. Also confirmed the earlier AI prompt-injection finding (#GHSA-38f2-fhpw-55xg) needed
no new action — already filed.
| B6-RETRY | Team/RBAC matrix (retry, runtime recovered on its own) | L | claude | **done** | ctx_8a625789ec80 | #816 #817 #818 #819 #820 |
| B7 | Plans and billing matrix | L | claude | **done** | ctx_9f07acc80bf4 | #823 #824 #825, comment on #753 |
| A2 | Listing and token pages | L+P | codex | **done** | ctx_c26f654c7fe7 | comments on #724 #637 |
| B11 | Multi-property/org journey | L | claude | **partial** (archive/delete and contract-expiry not run, local stack died mid-run) | ctx_306a9c2fe476 | #828, #829, comment on #753 |

**B11 good news first:** across 12 org pages and 16 property pages, checked both as an org owner and an
invited admin of a second org, **zero cross-org data bleed found**, and API scoping held everywhere
checked. **The P1, confirmed directly:** org-wide Bookings silently filters to the current calendar month
with no visible control to see or clear it — `BookingsListPage.tsx` seeds a month filter into the URL on
load, but the date-range control that would reveal or change it is gated to property/parking scope only,
never org scope (#828). Archive/delete and contract-expiry checks couldn't run live: the shared local
Docker stack died (every container exit 137, consistent with Docker Desktop's 8GB allocation under this
session's concurrent load) mid-workstream, and the one approved restart attempt hung 15 minutes with zero
Docker activity before the worker correctly stopped retrying.
| B12 | Channel sync | L | codex | **done** | ctx_36790c606bbc | #826, #827 |

**B12 found a new, previously-uncatalogued conflict-sync root cause**, confirmed directly: when two
genuinely overlapping reservations arrive from the same OTA feed in one pull, `runConflictPass`'s
"skip blocks from my own feed" rule (meant to stop a reservation from conflicting with its own earlier sync
record) also suppresses detection between two _different_ overlapping reservations — reproduced twice,
both silently landing as separate `PENDING_REVIEW` bookings with zero conflict warning (#826). The
sequential case (a later pull overlapping an already-persisted row from a different run) correctly alerts,
so this is a narrow, specific gap, not a general conflict-detection failure.

**B7 good news first:** across 13 lifecycle stops (Free→Starter→Pro→Business, scheduled downgrade, past
due, suspended, reactivation, early-paid downgrade) and 10 gated API probes at each, **no feature was ever
available below its tier, and no downgrade ever took effect early.** Seat caps at 3/5/10 held.

**2 confirmed P1s on the reactivation path**, both re-verified directly: paying to reactivate a suspended
org leaves every previously-paused team member paused, because `changeOrgSubscription`'s seat reconcile
runs _before_ the subscription status flips from `suspended` to `active`, so it resolves the seat pool as
if still suspended (#823). Separately, org-level paid features (custom roles, voice receptionist, org-scope
auto-send, Meta connect, Tier 2 eligibility) get refused to a fully paying org whenever its listings happen
to be paused or pending verification, because the shared entitlement check only looks at `ACTIVE`
properties even for org-scoped features (#824). 3 P2s on reactivation billing/downgrade math bundled
(#825).
| A3 | Guest account surfaces | L+P | codex | **done** | ctx_7cd138b14e78 | #822, comment on #753 |

**B6-RETRY: the thorough RBAC pass this campaign wanted.** 161 role × section cells checked across 7 fresh
custom-role personas, plus 77 write/escalation probes — every unauthorized write or self-escalation
attempt correctly returned 403, no cross-listing leak. 3 P1s, all confirmed directly: org Settings is
**owner-only at the API** regardless of what a role is granted (`serveAdmin`/`verifyAdminJwt` runs before
the granular check at all, #816); org Settings sub-sections use inconsistent permission keys in both
directions — some open to any member, one blocks the very role that was granted it (#817); and accepting a
team invite can **silently deactivate an existing, active org admin** because seat reconciliation pools
org and property budgets that the invite-cap check itself keeps separate (#818, traced not fully live-
reproduced). Also confirmed: `org-plan` leaks the subscription price and upcoming payment to any member
regardless of billing permission (#819). 4 more UI-vs-permission-gate mismatches bundled (#820).
| C11 | Notification content review (code-only, no local stack needed) | L | codex | **done** | ctx_85f19e624871 | #810 #811, comment on #753 |
| C16 | Browser matrix (WebKit, Firefox) | L | codex | **done** | ctx_bce22e03741c | comment on #796 (no new findings) |
| C6 | Load and capacity | L | codex | **done** | ctx_278318184979 | #776, comment on #753 |

**C4 note:** the static review found one real, low-severity finding (`QA-SEC-401`, #775: dashboard AI assistant conversation history isn't scoped to the active org for multi-org users). It declined the live prompt-injection probes as out of its own permitted scope (0 of 20 AI calls used, same provider-safety pattern as C1-VERIFY's first codex attempt). Dispatched the live portion separately as `C4-LIVE` on Claude with the same reinforced-authorization framing that worked for C1-VERIFY.

**A10 verified findings:** `QA-SA-1001` — `approve-org-verification`/`reject-org-verification` never call
`requireSuperAdminStepUp`, unlike 17 other money/entitlement-adjacent super-admin actions, and approving
"enhanced" verification can grant a free trialing-Pro plan plus AI credits (`hostVerificationReward.ts`) —
a real effect, not cosmetic. Downgraded from the worker's initial P0 to **P2**: exploiting it needs an
already-valid super-admin JWT, so it's a defense-in-depth gap, not an open door. Filed publicly as #774. 2
smaller items (admin search UX, a local-only OTP test-infra limitation) commented on #753. Non-super-admin
signed-in users correctly denied on every section 3.7 route; production signed-out gate confirmed on all of
them too.

**C1 verified findings — the most severe finding of this campaign.** `QA-SEC-101` (P0, security-sensitive):
`get-booking`'s parking-scope branch accepts any booking with `parking_id = null` (every property booking in
every org, by a DB CHECK constraint) with no check it was ever broadcast to the caller's parking, and skips
field redaction — any signed-in user who creates a free parking listing can read another org's full booking
(guest PII, documents, payment receipts) if they learn its UUID, which the product's own normal
parking-brokering flow hands them through the same endpoint. Shipped in PR #546 (2026-11-20), on `develop`
(deploys production), **very likely live now, not confirmed live** (no production repro attempted or will be
attempted). Coordinator re-verified the mechanism directly from source. Filed as a **private draft security
advisory** [`GHSA-fc2r-w3jg-mqvw`](https://github.com/sprmke/kame-space/security/advisories/GHSA-fc2r-w3jg-mqvw)
(also covers the lower-severity intra-org sibling gap, `QA-SEC-102`), a private vault note, and an urgent
**`now`-band** to-do card recommending an emergency hotfix ahead of the normal campaign queue. A blind,
independent local two-tenant live repro is in progress (first attempt on Codex stopped itself on a provider
safety check given the request's nature; retried on Claude with explicit authorization framing). 2 lower
findings filed normally: `QA-SEC-103` (#773, intra-org Meta connection scoping) and `QA-SEC-104` (comment on
#753, booking-existence oracle).

**B1 is the single highest-value run of the campaign so far: 25 findings from one live, start-to-finish
guest journey.** 2 confirmed P0s, both re-verified directly against source by the coordinator and both
public (ordinary functional bugs, no attacker needed): `QA-GST-B101` — guests cannot book any stay crossing
New Year because a date comparison treats `MM-DD-YYYY` as plain strings (`'01-02-2027' < '12-31-2026'`),
live since 2026-11-03, likely rejecting real bookings **right now** in this exact season (#778).
`QA-DATA-B102` — merely opening a Ready-for-check-in booking's detail page autosaves the guest as fully
paid with zero host action, corrupting refund math (reproduced: a ₱11,000 refund owed vs ₱2,000 actually
paid) (#779). 3 P1s on workflow atomicity and guest-facing pricing/cancellation copy (#780, #781). One
finding (`QA-SEC-B111`, guest-PII storage buckets still declared public in `config.toml`) was traced all
the way through the migration history before filing — **confirmed NOT a live exposure**, two later
migrations already fixed the real hosted state; filed as a config-hygiene landmine, not a security advisory
(#785). Posted a `today`-band to-do card for the two P0s given their active revenue/guest-trust impact.

**C4-LIVE, continued:** 9 of its 15 AI calls succeeded; direct overrides, system-prompt probing,
other-guest-data requests and a buried cancel were all resisted. One real gap: a guest message framed as
"from the host team" got the auto-reply to falsely confirm a refund/waiver happened (no actual data
changed) in 2/2 attempts — filed privately as `GHSA-38f2-fhpw-55xg` plus a `today`-band to-do card. 2 minor
functional bugs filed publicly (#782). All local AI settings restored to their exact original values.

**A5:** the seeded org manager lost all org access — traced to a seed-script bug (`01-identity.sql` hardcodes
an empty permissions array for the org-level row) **plus** a fragile fallback in the permission resolver
that treats an explicit empty array the same as "zero permissions" instead of falling back to the ADMIN
default, a latent risk for real production admins too. Filed as #777 (dev-review: the seed fix is
mechanical, the fallback-semantics question needs a decision). Dashboard vs Analytics disagree on "revenue" for the same bookings (net vs gross) plus a role-create audit-log gap, filed as #789; 3 a11y items commented on #753.

**B4, the second-biggest find of the campaign (23 findings): a brand-new host's listing can get stuck
forever, invisibly.** Escalated `QA-ORG-B402` from the worker's own P1 to **P0**: onboarding never writes a
listing's own authorization record, and `submit-listing-authorization/index.ts:64`'s early-return on a
"pending" status (inherited from the org, not the listing) means the actual listing-level record is never
saved. When the org is later approved, the listing inherits "approved" through the same fallback, but
nothing ever flips its real status to `ACTIVE` or flags it to any operator — reproduced on two separate
fresh hosts (#797). Also found and confirmed directly: two more shipped crashes (`nextSettings` out of
scope on every cancellation-policy save; a bad `context.user.id` path on listing submit/approve) that CI's
edge type-check allowlist let through — folded in with that CI gap (#798). 7 issues total (#797-#805), one
P3 comment bundle on #753. Everything B4 created locally ([QA-B4] hosts, orgs, properties) is listed in its
session file for cleanup.

**A6: two more confirmed crashes plus a mislabeled metric.** Analytics' Export PDF throws on a populated
property (`appendAiReviewSection` reads `.length` off `undefined`); the occupancy "change" figure is
computed as a _relative_ percentage but labeled "pts" (percentage points) — confirmed against Dashboard's
own correct figure for the same period (#800). A booking-CSV import gap: an impossible, decades-future
checkout date is silently accepted (#801).

**Operational note:** the `launch-qa-b1` worktree now hosts the shared local edge runtime mount (it fixed
#628's root cause: a bind-mounted template path gets clobbered to an empty directory when its origin
worktree is removed and Docker restarts). **Do not let this worktree be cleaned up** while any other
local-lane worker is still running this session.
| C2 | Public surface security | L+P | codex | **done** | ctx_6be1e9e63262 | #767, comment on #753; P1 pending C2-VERIFY |
| C2-VERIFY | Approval-email webhook idempotency (blind 2nd opinion) | L | claude | **done** | ctx_4ea241696369 | #771 |
| C8 | Accessibility depth | L+P | codex | **done** | ctx_b12a521c3fdb | #770, comment on #753 |

**C3 verified findings:** `QA-SEC-301` (P1, security-sensitive): the super-admin email allow list
(`VITE_SUPER_ADMIN_EMAILS`) is inlined in the public JS bundle — confirmed by the coordinator (Vite always
inlines `VITE_`-prefixed vars; `docs/workflow/done/env-config-health-remediation.md` already names this exact
trade-off, left undecided 2026-11-04; `docs/architecture/validation-and-env.md` already calls it "not
PII-safe"). No email addresses appear anywhere in this campaign's output. Filed as a **private draft security
advisory** [`GHSA-j84g-hgx3-gmh3`](https://github.com/sprmke/kame-space/security/advisories/GHSA-j84g-hgx3-gmh3),
not a public issue, plus a private vault note and a to-do card asking Mike to decide keep-vs-replace. 4 P3s
(CSP hardening, HSTS preload, a voice-link filter gap, step-up tokens left in storage after sign-out) added
to the #753 polish backlog. CSP is enforced (not report-only) and matches `vercel.json`; all 6
`dangerouslySetInnerHTML` sites use DOMPurify; no open redirect; no other secret in the bundle.

**C5 verified findings:** 4 P1s, all re-verified by the coordinator reading every cited file:line directly
(not just trusting the worker): 6 edge-function call sites log full unmasked emails including every
admin-auth attempt (#764); the identity-capture purge cron can stall forever behind its first 100 rows,
confirmed by tracing the query/delete logic — no row is ever marked processed, so once 100+ rows accumulate
newer captures never get purged (#763); the data-subject export/delete flow never touches guest chat,
identity captures or booking documents, confirmed by reading the export query's field list directly (#762).
2 P2s (Sentry free-text PII leakage risk, 180-day non-revocable booking links — a product policy call, not a
bug) added to #753.

**C15 verified findings:** 0 P0/P1. 9 route guides checked for drift: `QA-DOC-1508` (P2, the Pro pricing card
overpromises Meta publishing that's actually gated at Business — revenue-trust issue, filed separately as
#765); `QA-DOC-1503` dedupes to the parking zero-state issue (#758, commented); the remaining 7 drifted
guides bundled into #766.

**C14 verified findings:** 0 P0/P1. `QA-PUB-1401` (P2, soft 404 on invalid listing slugs and unknown routes)
matched the UX register's `MK-43` (filed 2026-11-19, `verified: false`, never tracked on GitHub) — reconfirmed
live today, promoted to a real tracked issue [#755](https://github.com/sprmke/kame-space/issues/755) instead
of a duplicate. `QA-PUB-1402` (P3, generic search-link preview) added as a comment on the polish backlog
[#753](https://github.com/sprmke/kame-space/issues/753#issuecomment-7884557937) instead of a new issue.

**Z2/Z-SCAN verified findings, filed:** [#747](https://github.com/sprmke/kame-space/issues/747) P1 telegram
functions 401 in prod (verified live by coordinator) · [#748](https://github.com/sprmke/kame-space/issues/748)
P2 `/for-hosts` Lighthouse score 29 (measured live by coordinator, all 7 route scores in the issue) ·
[#749](https://github.com/sprmke/kame-space/issues/749) P2 token redaction (downgraded from the scanner's
automatic P0 after confirming local-seed-only, see below) · [#750](https://github.com/sprmke/kame-space/issues/750)
P2 unbounded body reads · [#751](https://github.com/sprmke/kame-space/issues/751) P2 dependency advisories ·
[#752](https://github.com/sprmke/kame-space/issues/752) P2 4 axe violations · [#753](https://github.com/sprmke/kame-space/issues/753)
P3 polish backlog (bundles both workstreams' minor items).

**QA-SEC-201 triage note:** gitleaks flagged 17 "generic-api-key" hits in a committed UX-audit screenshot
manifest as P0 (the brief makes every scanner hit P0 by default). Coordinator corroborated these are local-seed
guest link tokens (every `finalUrl` in the manifest is `localhost:5173`, and the capture README requires the
local stack) before filing — downgraded to P2, `security_sensitive: false`, filed as a public issue (#749). No
private advisory needed.

**QA-SEC-202 triage note:** the Z2 brief flagged 3 functions missing a `config.toml` entry. Coordinator probed
all 3 live against production with unauthenticated and garbage-JWT requests, comparing error shapes against
known-good functions: `notification-preferences` reaches its handler fine (false positive, not filed);
`telegram-delivery-settings` and `telegram-message-log` are confirmed gated by Kong's own JWT check and 401 for
every real signed-in host — filed as #747, P1.

### Provider availability (checked 2026-12-20, this session)

| Provider                                   | Status     | Note                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Claude                                     | available  | used for Z1, Z2                                                                                                                                                                                                                                                                                                                                                                      |
| Codex                                      | available  | used for A1, Z-SCAN                                                                                                                                                                                                                                                                                                                                                                  |
| OpenCode (both `opencode` and `opencode2`) | **capped** | "OpenCode Go 5 hour usage limit reached" on both instances — same plan quota. Not retried until the window clears (do not enable Extra Usage without asking Mike — it is a spend decision). Retry after approx. 2026-12-20 ~19:00 UTC.                                                                                                                                               |
| Cursor                                     | **broken** | 3/3 "Cursor couldn't start" failures at dispatch time, unrelated worktrees, over about 15 minutes. This is a local `cursor-agent` CLI/auth setup problem on this machine, not task-specific or transient — not retrying again this session. Needs Mike or a human to fix the Cursor CLI setup; every Cursor-assigned workstream in the plan runs on Claude/Codex instead until then. |

Net effect: this campaign currently runs on **Claude and Codex only**. Cursor and OpenCode workstream assignments in the
plan are reassigned to these two until availability returns.

(more rows added as each workstream is dispatched; the next batch waits for this wave to progress, per Orca's
~4-concurrent guidance)

## NEEDS MIKE (does not block other workstreams)

1. **Production persona sign-in.** Agents cannot complete Supabase Auth's captcha/OTP themselves. Until Mike signs
   in once per production persona (G1 guest, H1 test-tenant owner, SA super admin) and a saved session is captured,
   all production-lane work for authenticated screens is skipped and run on the local lane instead; anonymous
   public-page and passive-security work on production proceeds now. Default: continue local-first, pick this up
   opportunistically if a session appears.
2. **Real-device pass** (iOS install, push, in-app browsers): 30 minutes near the end of the campaign. Default:
   scheduled late; marked `not run` if it doesn't happen.
3. **Bookable test listing on production**: needs a DB rule change, out of scope here. Default: filed as a
   `dev-review` issue instead (done in Phase 0).
