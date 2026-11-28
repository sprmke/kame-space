---
title: 'Active work status board'
status: active
tags: [workflow, status, branches, prs, agents]
updated: 2026-11-29
kind: reference
baseline_sha: '353fa31d1'
baseline_note: 'origin/develop tip — fix(ui): default create bookings on when connecting a calendar feed (#608)'
---

# Active work status board

**Snapshot:** 2026-11-29 (cleanup pass). Verified against `origin/develop` `353fa31d1`.
`origin/main` already contains this develop tip via [#609](https://github.com/sprmke/kame-space/pull/609)
(main-only commits are merge commits).

**WIP hygiene (same day):** every dirty worktree was committed onto `wip/20261129-*`
(pushed to origin except `wip/20261129-072603-payment-plans-billing-snapshot`, blocked by
GitHub workflow OAuth scope). The 35 live stashes were cleared; recover from
`archive/stash-*` only. ~22 merged/done worktrees and their local branches were removed.
Tip SHAs: [`../archive/operations/branch-cleanup-audit.md`](../archive/operations/branch-cleanup-audit.md).

**Agents:** read this page first when resuming work after a gap. Pair with
[`in-progress/production-readiness/qa/MODULE-DISPOSITION.md`](./in-progress/production-readiness/qa/MODULE-DISPOSITION.md)
for the long-lived module disposition, and with
[`in-progress/full-app-ux-audit/`](./in-progress/full-app-ux-audit/README.md) for the Nov 2026 UX audit
(181 issues; remediation lives in the open UX PRs below).

**Do not** mass-rebase or delete worktrees from this doc alone. Preserve dirty trees with
`bun run wip:save <name>` first. Owner decides merges.

---

## Priority order (owner)

| Priority | What                                                                   | Why                                                          | Owner action                                                            |
| -------- | ---------------------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------- |
| **P0**   | Merge green UX audit PRs into `develop` (batch A below)                | Closes guest/host P0–P1 findings; CI green; ~1 commit behind | Approve merges one by one (or squash in priority order)                 |
| **P0**   | Fix red CI on #604, #602, #597, #596, #588 then merge                  | Same audit wave; blocked only by `e2e-ci` / `static-guards`  | Rebase onto develop, re-run CI, merge                                   |
| **P1**   | Retarget #600 (notifications) from `main` → `develop`                  | Wrong base; will skip the multi-tenant lane                  | Change base, rebase, merge                                              |
| **P1**   | Open PRs for local-only ready work: team (# lungfish-team), finance-ux | Code exists, no PR or wrong PR pairing                       | Push + `gh pr create --base develop`                                    |
| **P1**   | Preserve dirty worktrees (table below)                                 | Uncommitted work can vanish across Orca worktrees            | `bun run wip:save` or commit on each dirty tree                         |
| **P2**   | Conflict pass on #554 (mobile v3) and decide #488 (AI Studio)          | Stale: 159 / 3670 commits behind; CONFLICTING                | Explicit revive, split, or close                                        |
| **P2**   | Operator / product blockers (table at bottom)                          | Code waiting on keys, listings, lawyer, `kamewave`           | Supply inputs or unlock                                                 |
| **P3**   | QA batches in `for-testing/`                                           | Implementation done; only verification left                  | Walk [`QA-BATCH.md`](./in-progress/production-readiness/qa/QA-BATCH.md) |
| **P3**   | Dependabot into `main` (#504–#512, #570)                               | Separate from feature work                                   | Decide bump-by-bump later                                               |
| **Park** | #354 multi-residence, #495 landing, #353 talking mascot                | Draft / DO NOT MERGE                                         | Leave parked                                                            |

---

## Batch A — merge-ready UX audit PRs (`develop`)

All **MERGEABLE**, review required. Behind develop by **1 commit** (#608) unless noted.
Safe to merge with GitHub squash/merge (GitHub will include #608).

| PR                                                    | Module                                  | CI    | Ahead | Notes                                              |
| ----------------------------------------------------- | --------------------------------------- | ----- | ----- | -------------------------------------------------- |
| [#606](https://github.com/sprmke/kame-space/pull/606) | OWASP guest data / SSRF / secrets       | green | 1     | Security; merge early                              |
| [#607](https://github.com/sprmke/kame-space/pull/607) | Guest journey P0/P1                     | green | 2     | Closes audit P0s (auth gate, payment cost)         |
| [#605](https://github.com/sprmke/kame-space/pull/605) | New listing flow honesty                | green | 7     |                                                    |
| [#603](https://github.com/sprmke/kame-space/pull/603) | Reviews UX                              | green | 11    |                                                    |
| [#601](https://github.com/sprmke/kame-space/pull/601) | Messages / guest inbox UX               | green | 6     |                                                    |
| [#599](https://github.com/sprmke/kame-space/pull/599) | Super admin UX audit                    | green | 10    |                                                    |
| [#598](https://github.com/sprmke/kame-space/pull/598) | Templates UX                            | green | 14    |                                                    |
| [#593](https://github.com/sprmke/kame-space/pull/593) | AI receptionist phase 1–2               | green | 20    | Large; merge after smaller UX PRs if conflict risk |
| [#580](https://github.com/sprmke/kame-space/pull/580) | Finance module UX review                | green | 9     | 4 behind develop; rebase recommended               |
| [#566](https://github.com/sprmke/kame-space/pull/566) | Cancellation / refund / lifecycle edges | green | 19    | 38 behind; rebase before merge                     |
| [#576](https://github.com/sprmke/kame-space/pull/576) | Mascot waiting loop                     | green | 2     | 41 behind; low risk polish                         |
| [#579](https://github.com/sprmke/kame-space/pull/579) | AI receptionist UI audit + booth        | green | 9     | 38 behind; may overlap #593                        |

---

## Batch B — same wave, CI red (fix then merge)

| PR                                                    | Module                    | Failures                         | Behind | Next                                          |
| ----------------------------------------------------- | ------------------------- | -------------------------------- | ------ | --------------------------------------------- |
| [#604](https://github.com/sprmke/kame-space/pull/604) | Help / support UX         | `static-guards`                  | 1      | Fix guard; dirty wt has 1 untracked audit dir |
| [#602](https://github.com/sprmke/kame-space/pull/602) | Settings UX complete      | `e2e-ci (2/4)`                   | 1      | Re-run / fix flake or real e2e                |
| [#597](https://github.com/sprmke/kame-space/pull/597) | Bookings UX review        | `e2e-ci (2/4)`                   | 1      | Same                                          |
| [#596](https://github.com/sprmke/kame-space/pull/596) | Maintenance reminder + UX | `e2e-ci (2/4)`                   | 1      | Same                                          |
| [#588](https://github.com/sprmke/kame-space/pull/588) | Analytics UX review       | `e2e-ci (1/4)` + `static-guards` | 1      | Fix guards + e2e                              |

---

## Wrong base / no PR / local-only

| Work                       | Branch / worktree                                          | State                                                 | Next                                                   |
| -------------------------- | ---------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------ |
| Notifications UX           | `fix/notifications-ux-audit` → **#600 into `main`**        | MERGEABLE but wrong target                            | Retarget to `develop`                                  |
| Team module UX             | `feat/team-module-ux-fixes` @ `lungfish-team`              | 1 commit ahead, **no PR**, 5 dirty files              | Commit, push, open PR                                  |
| Finance UX fixes           | `fix/finance-ux-fixes` @ `lungfish-finance`                | 16 ahead local, **no PR** (pairs with #580?)          | Diff vs #580; open PR or fold into #580                |
| Pricing availability UIUX  | `fix/pricing-availability-uiux`                            | At develop tip, **21 dirty files**, no unique commits | Commit or `wip:save`, then PR                          |
| Telegram notifications     | `sprmke/improve-telegram-notification` @ `polyp`           | At develop tip, **23 dirty files**                    | Commit against `telegram-delivery-and-history` plan    |
| Turtle mascot              | `sprmke/feat-turtle-mascot-integration` @ `tang`           | 4 ahead / 64 behind, 10 dirty                         | Rebase or close if superseded by #587/#594             |
| Close-button / chrome      | `sprmke/add-close-button` @ `proteus`                      | 0 unique commits, **74 dirty**, 37 behind             | `wip:save` then rebase or discard after review         |
| Payment plans billing      | `sprmke/refine-payment-plans-billing` @ `sockeye`          | 0 unique, **158 dirty**, 285 behind                   | Treat as stale snapshot; `wip:save` before any cleanup |
| Marketing planner leftover | `feat/marketing-planner-job-loop` @ `ghostshark`           | Merged via #583; 4 untracked screenshots              | Save shots or delete wt                                |
| Host parking pricing       | `feat/host-set-parking-pricing`                            | Merged; wt still open                                 | Safe to retire after confirm                           |
| Public landing             | `feat/public-landing-redesign` → #495 (draft, base = #488) | 24 dirty (mostly Obsidian)                            | Park until #488 decision                               |

---

## Stale / conflicting — do not merge as-is

| PR                                                                                 | Behind | Mergeable         | Verdict                                                                                 |
| ---------------------------------------------------------------------------------- | ------ | ----------------- | --------------------------------------------------------------------------------------- |
| [#554](https://github.com/sprmke/kame-space/pull/554) mobile-native v3             | 159    | CONFLICTING       | Conflict pass + UI re-verify at 375/768/1024, or close if v2 in `for-testing` is enough |
| [#488](https://github.com/sprmke/kame-space/pull/488) Marketing AI Studio overhaul | 3670   | CONFLICTING       | Revive, split, or close                                                                 |
| [#354](https://github.com/sprmke/kame-space/pull/354) multi-residence phase 0      | 3802   | CONFLICTING draft | **DO NOT MERGE** until owner clears                                                     |
| [#353](https://github.com/sprmke/kame-space/pull/353) talking mascot preview       | 641    | MERGEABLE draft   | Prototype only                                                                          |
| [#495](https://github.com/sprmke/kame-space/pull/495) landing below hero           | n/a    | draft on #488     | Parked with #488                                                                        |

---

## Workflow stage counts (repo docs)

| Stage       | Count (top-level plan files) | Folder                       |
| ----------- | ---------------------------- | ---------------------------- |
| Done        | 131                          | `docs/workflow/done/`        |
| For testing | 43                           | `docs/workflow/for-testing/` |
| In progress | 30                           | `docs/workflow/in-progress/` |
| Planned     | 21                           | `docs/workflow/planned/`     |
| Intake      | 6                            | `docs/workflow/intake/`      |

`main` ↔ `develop`: develop tip is on production path (`main` has develop; 5 main-only merge commits).

---

## Module snapshot (what matters right now)

### Done recently (landed on develop since ~2026-11-21)

- Calendar feed default "create bookings" (#608)
- For-hosts mascot landing (#594)
- Host dashboard UX polish / ops board (#589, #581, #577)
- Mascot asset library (#587)
- Marketing planner job loop (#583), trending music (#582), phone video editor (#574)
- Local owner test login (#575), WIP preservation (#565), auth/profile restore (#564)
- Booking chat deep-link plan closed (#531 merged)

### In progress (code still open)

See [`in-progress/README.md`](./in-progress/README.md). Highest leverage leftovers:

| Module                        | Remaining                     | Blocker                                    |
| ----------------------------- | ----------------------------- | ------------------------------------------ |
| Guest Inbox Meta sync         | Phases 2–8                    | Engineering                                |
| Multi-channel calendar        | Phase 0 live feeds + Phase 1b | **Host:** Agoda + Booking.com listing URLs |
| Telegram delivery             | Migration apply               | **`kamewave`**                             |
| Settings cleanup Phase 6      | Schema drop                   | Release soak + **`kamewave`**              |
| AI Studio sample assets       | Paid key                      | **Operator:** Gemini/Veo billing           |
| App speed overhaul            | Phases 1–10                   | Hosted measure / token                     |
| Production readiness umbrella | Launch gates 21/22 residuals  | Operator + tests                           |
| Full-app UX audit remediation | Open PRs in Batch A/B         | Merge queue above                          |

### For testing (QA only)

Start at [`QA-BATCH.md`](./in-progress/production-readiness/qa/QA-BATCH.md). Notable waits:

- Activity log + OTP + team permissions (batches #6–#8) need signed-in walks
- Calendar sync live verification needs real OTA feeds
- Marketing AI video needs Veo billing
- Legal coverage needs lawyer review (product)
- PWA device QA on real phones

### Planned (not started)

[`planned/README.md`](./planned/README.md) — calendar conflict resolution, guest form recovery,
guest trust/safety, dashboard mobile v2, multi-residence, AI credits top-up, etc.

---

## Preserved WIP branches (was dirty / stash)

| Branch                                               | What it holds                           |
| ---------------------------------------------------- | --------------------------------------- |
| `wip/20261129-072502-public-landing-redesign-dirty`  | Landing + Obsidian + e2e leftovers      |
| `wip/20261129-072537-pricing-availability-uiux`      | Pricing calendar / channel sync UX      |
| `wip/20261129-072542-marketing-planner-screenshots`  | Planner QA screenshots                  |
| `wip/20261129-072545-help-support-messages-audit`    | Messages audit dir                      |
| `wip/20261129-072549-team-module-ux-fixes`           | Team invite / RBAC edits                |
| `wip/20261129-072552-telegram-notification-improve`  | Telegram delivery WIP                   |
| `wip/20261129-072557-add-close-button-chrome`        | Modal chrome / close control pass       |
| `wip/20261129-072603-payment-plans-billing-snapshot` | Plans/billing snapshot (**local only**) |
| `wip/20261129-072608-desktop-mobile-attach-admin`    | attach-local-admin tweak                |
| `wip/20261129-072612-turtle-mascot-integration`      | Mascot guest empties leftovers          |
| `wip/20261129-072616-ai-receptionist-before-matrix`  | Before-matrix Playwright harness        |
| `wip/20261129-072621-release-2026-11-19-backups`     | Pre-ship schema dump                    |

Live stash stack: **empty** (recover from `archive/stash-*` only). Dirty worktrees: **none**.

---

## Blockers on the owner

1. **Merge approvals** for Batch A (and Batch B after CI).
2. **Retarget #600** to `develop` (or close and re-open).
3. **Decide #554 and #488** (conflict pass vs close).
4. **Push** `wip/20261129-072603-payment-plans-billing-snapshot` with a token that has `workflow` scope (or strip the workflow file and push).
5. **Agoda + Booking.com** calendar feed URLs for live multi-channel verification.
6. **`kamewave`** when ready for Telegram migration / settings Phase 6 / activity-log prod leftovers.
7. **Gemini/Veo paid key** for AI Studio samples and live video QA.
8. **Lawyer review** for legal/privacy (for-testing).

---

## Sync protocol for agents (per branch)

When continuing a module:

1. `git fetch origin --prune`
2. If the worktree is dirty → `bun run wip:save <short-name>` or commit; never stash-and-forget
3. Rebase or merge `origin/develop` into the feature branch
4. Fix conflicts; run `bun run test:fast` (or targeted e2e) before push
5. Update this board's row + the module's workflow doc `updated:` frontmatter
6. Open or refresh the PR into **`develop`** (never push straight to `develop`/`main`)

Mass-updating every open PR in one session is optional and must be owner-approved because of
dirty trees and conflict risk on #554 / #488 / #566 / #579.

---

Back to [`workflow/README.md`](./README.md) · disposition
[`MODULE-DISPOSITION.md`](./in-progress/production-readiness/qa/MODULE-DISPOSITION.md).
