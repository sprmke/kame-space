# Branch cleanup audit

**Last run:** 2026-11-14 · **Base:** `develop` (`c73b67615`), `main` (`67660b928`)
**Previous run:** 2026-11-04 · **Base:** `develop` (`3b41e15a`), `main` (`babe1985`)

Every local and remote branch was compared against `develop` before anything was deleted.
The audit answers one question per branch: **does this branch still hold a change that
`develop` does not already have?**

## Method

| Check                   | Command                                                                               | What it proves                                                                  |
| ----------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Already merged          | `git merge-base --is-ancestor <branch> develop`                                       | Branch tip is in `develop`'s history                                            |
| Content already applied | `git cherry develop <branch>`                                                         | Every patch has an equivalent commit in `develop` (covers squash/rebase merges) |
| Unique files            | `git diff --name-status <merge-base>..<branch>` then `git cat-file -e develop:<path>` | A file the branch added is absent from `develop`                                |
| Superseded files        | compare the branch's blobs with `develop`'s                                           | The branch's version is an older state that `develop` has since replaced        |

A branch was deleted only when **all** of these held:

1. No unapplied patch (`git cherry` shows no `+`), **or** every unapplied patch was traced to a
   successor commit in `develop`, and
2. Every file it added exists in `develop` (or was renamed/moved there), and
3. Every file it modified is either identical to `develop` or an older revision of it.

## Result

| Verdict                                    | Count              |
| ------------------------------------------ | ------------------ |
| Merged or content-merged, deleted (local)  | 95                 |
| Merged or content-merged, deleted (remote) | 79                 |
| Kept: still unmerged                       | 4 local + 3 remote |

PR #204 (`docs/readiness-dashboard-2026-11-01`) closed automatically when its branch was deleted;
its patch was already in `develop` (`git cherry` showed it as applied). PR #153
(`ci/pin-actions-sha`) is untouched and still open.

## 2026-11-20 cleanup (booking detail edge read)

Base: `develop` (`3069f595b`), `main` (`248976723`). Post-prod cleanup after PRs #546 / #548.

| Removed                                              | Tip         | Why it was safe                                                                                      |
| ---------------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------- |
| `fix/booking-detail-edge-read` (local + remote)      | `336a99d9f` | Squash-merged as #546 → `develop` (`3069f595b`) and #548 → `main`. Key files identical to `develop`. |
| `release/booking-detail-edge-read` (remote; earlier) | `095f532af` | Squash-merged as #548 → `main`; remote already gone after merge `--delete-branch`.                   |

Also removed a temporary `supabase/.env.dev.local` symlink created for the prod edge deploy. No dedicated worktree for this change. Route / edge docs already updated in the same PRs.

## 2026-11-17 cleanup (after the phone-search release)

Base: `develop` (`30169f062`). Only branches whose PRs were already merged were deleted.

| Removed                                                   | Tip         | Why it was safe                                                                                                 |
| --------------------------------------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------- |
| `chore/backport-mobile-search` (local + remote)           | `de3c896ca` | PR #490 merged; `git cherry` showed 0 unapplied patches                                                         |
| `release/2026-11-16-mobile-search` (local + remote)       | `87092a69b` | PR #489 merged into `develop`; the same content also landed through #490                                        |
| Worktree `.claude/worktrees/feat-mobile-search-airbnb-ux` | `de3c896ca` | Clean tree, checked out on the deleted merged branch                                                            |
| `codex/core-product-advantages` (local + remote)          | `86f5c7426` | PR #487 merged into `develop` as `8c6aabc29`; worktree `kame-homes-product-positioning` removed after the merge |

Kept on purpose:

| Branch / PR                                                                  | Why                                                                       |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `feat/multi-channel-calendar-sync` (#493)                                    | Open, green, waiting for review                                           |
| `feat/marketing-ai-studio-overhaul` (#488)                                   | Open, conflicts with `develop`                                            |
| `feat/public-landing-redesign`                                               | Local feature work, 8 commits plus uncommitted files                      |
| `feat/multi-residence-config-decoupling` (#354)                              | Draft marked DO NOT MERGE                                                 |
| `codex/mascot-talking-preview` (#353)                                        | Draft preview, not reviewed                                               |
| `recover/pre-reset-20261110`, `backup/multi-residence-pre-rebase-1794322170` | Safety snapshots with unique history; keep until the owner says otherwise |

## Kept branches

| Branch                                                                                    | Why it stays                                                                                                                                                                                                                                                                | Next step                                                                                                          |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `ci/pin-actions-sha` (local + remote)                                                     | Real unmerged work: pins every GitHub Action to a full commit SHA. `develop` still uses floating tags (`@v4`). Open PR #153. Cannot merge as-is because it edits `cd-dev.yml` / `cd-preprod.yml`, which no longer exist.                                                    | Rebase onto `develop`, re-apply to the current 6 workflow files, run CI, merge.                                    |
| `wip/snapshot-20261102` (local)                                                           | Safety snapshot of a cloud session (643 files). Content verified superseded by `develop`, but it is the only copy of that session's working tree.                                                                                                                           | Keep as an archive, or delete once you are satisfied the 2026-11-02 session is fully landed.                       |
| `wip/local-uncommitted-20261103` (local)                                                  | Safety snapshot of the local working tree before a resync (414 files). Same reasoning.                                                                                                                                                                                      | Same as above.                                                                                                     |
| `ui/mobile-native-sizing` (local) + its worktree `.claude/worktrees/mobile-native-sizing` | The branch tip is merged, but that worktree holds **144 uncommitted files** plus an untracked plan (`docs/workflow/in-progress/public-native-density.md`). It sits on an October base, so the diff against `develop` is mostly noise, but nothing there has been committed. | Review it, commit what is still wanted onto a fresh branch off `develop`, then remove the worktree and the branch. |
| `dependabot/bun/minor-and-patch-c833299ba8` (remote)                                      | Closed PR #194, but the branch still holds newer dependency versions than `develop` (45 UI deps, 9 root deps).                                                                                                                                                              | Reopen or regenerate the bump, or delete if you do not want it.                                                    |
| `dependabot/bun/pdfjs-dist-6.4.299` (remote)                                              | Closed PR #203. Major bump `pdfjs-dist` 4.10.38 → 6.4.299, not in `develop`.                                                                                                                                                                                                | Decide whether to take the major bump, then delete.                                                                |

## Deleted branches

Tip SHA recorded so any branch can be restored with
`git branch <name> <sha>` (local) or `git push origin <sha>:refs/heads/<name>` (remote),
as long as the object is still in the local repository.

### Local

| Branch                                            | Tip      | Last commit | Not in develop | Unapplied patches | Ancestor of develop |
| ------------------------------------------------- | -------- | ----------- | -------------- | ----------------- | ------------------- |
| `backup/develop-pre-date-split`                   | e7a0a840 | 2026-10-20  | 63             | 0                 | no                  |
| `backup/develop-pre-sync-20260912-1656`           | 09351cda | 2026-09-11  | 0              | 0                 | yes                 |
| `backup/develop-pre-sync-20261103`                | 4bb562cb | 2026-11-03  | 5              | 3                 | no                  |
| `chore/deps-security-patches`                     | 40d32ee0 | 2026-10-19  | 1              | 0                 | no                  |
| `chore/docs-obsidian-tooling-sync`                | d8a4ada4 | 2026-08-02  | 0              | 0                 | yes                 |
| `chore/merge-main-into-develop`                   | 99be5e14 | 2026-11-03  | 0              | 0                 | yes                 |
| `chore/react-router-v7`                           | ecd8bda5 | 2026-10-19  | 37             | 0                 | no                  |
| `chore/vite5-vitest3`                             | 9b1180b9 | 2026-10-19  | 44             | 0                 | no                  |
| `codebase-restructure`                            | 1cabe01e | 2025-02-09  | 0              | 0                 | yes                 |
| `cursor/intake-guest-review-superadmin-plan-088f` | 201d6530 | 2026-08-31  | 0              | 0                 | yes                 |
| `cursor/remove-kame-branding-d1cd`                | 749acb74 | 2026-08-31  | 0              | 0                 | yes                 |
| `docs/close-legacy-dates`                         | b0bf7583 | 2026-11-04  | 1              | 0                 | no                  |
| `docs/close-legacy-dates-push`                    | b0bf7583 | 2026-11-04  | 1              | 0                 | no                  |
| `docs/close-phase`                                | 3df2b9a6 | 2026-11-04  | 1              | 0                 | no                  |
| `docs/close-phase-push`                           | 3df2b9a6 | 2026-11-04  | 1              | 0                 | no                  |
| `docs/legacy-stay-dates`                          | 34004cc0 | 2026-11-03  | 2              | 2                 | no                  |
| `docs/legacy-stay-reconstruction`                 | d6955e4c | 2026-11-03  | 1              | 1                 | no                  |
| `docs/module-card-evidence`                       | 4df2c072 | 2026-11-03  | 1              | 0                 | no                  |
| `docs/prod-deploy-verify`                         | c1004b89 | 2026-11-02  | 2              | 2                 | no                  |
| `docs/prod-post-deploy`                           | 4449c7dc | 2026-11-02  | 1              | 1                 | no                  |
| `docs/prod-seo-findings`                          | 70aa3c07 | 2026-11-02  | 1              | 0                 | no                  |
| `docs/production-audit`                           | 70aa3c07 | 2026-11-02  | 1              | 0                 | no                  |
| `docs/production-readiness-consolidation`         | 458c367d | 2026-10-19  | 5              | 0                 | no                  |
| `docs/readiness-dashboard-2026-11-01`             | 238b61cf | 2026-11-01  | 1              | 0                 | no                  |
| `docs/readiness-merge-status`                     | f6e6ba7c | 2026-10-19  | 46             | 0                 | no                  |
| `docs/readiness-round-3`                          | bf7ef247 | 2026-10-20  | 60             | 0                 | no                  |
| `docs/readiness-round-4`                          | 15a8660f | 2026-10-20  | 62             | 0                 | no                  |
| `docs/readiness-status-and-tooling`               | c643c4bc | 2026-11-02  | 1              | 0                 | no                  |
| `docs/repair-verified`                            | 7aa72e66 | 2026-11-03  | 1              | 0                 | no                  |
| `docs/repair-verified-push`                       | 7aa72e66 | 2026-11-03  | 1              | 0                 | no                  |
| `docs/same-day-prod-verified`                     | 2ecfef17 | 2026-11-03  | 1              | 0                 | no                  |
| `docs/same-day-verified`                          | 2ecfef17 | 2026-11-03  | 1              | 0                 | no                  |
| `feat/same-day-stays`                             | 4ade9024 | 2026-11-03  | 2              | 2                 | no                  |
| `feature/ai-voice-receptionist`                   | 7fe6b5ae | 2026-07-30  | 0              | 0                 | yes                 |
| `feature/architecture-phase-1`                    | 2849c0d8 | 2026-09-23  | 20             | 19                | no                  |
| `feature/marketing-ai-image-quality-hardening`    | 2849c0d8 | 2026-09-23  | 20             | 19                | no                  |
| `feature/pet-details-settings`                    | d753f849 | 2026-06-17  | 0              | 0                 | yes                 |
| `feature/production-readiness-00-05`              | 252f2346 | 2026-09-17  | 0              | 0                 | yes                 |
| `feature/production-readiness-06-10`              | 252f2346 | 2026-09-17  | 0              | 0                 | yes                 |
| `feature/reskin-app`                              | cd82d192 | 2026-05-30  | 0              | 0                 | yes                 |
| `feature/support-multi-users-and-properties`      | 55c246c8 | 2026-08-07  | 0              | 0                 | yes                 |
| `feature/todos-management-and-restructure`        | 552675ff | 2025-05-27  | 0              | 0                 | yes                 |
| `fix/auth-card-cls`                               | 3c8a5dbf | 2026-10-19  | 2              | 0                 | no                  |
| `fix/axe-sweep-ci-timeout`                        | b18731b4 | 2026-11-02  | 1              | 0                 | no                  |
| `fix/backup-pg17-docker`                          | e3a5e20c | 2026-11-01  | 0              | 0                 | yes                 |
| `fix/brand-text-contrast`                         | 389a1e25 | 2026-10-19  | 0              | 0                 | yes                 |
| `fix/cd-backup-and-restore-drill`                 | 3fea7d5a | 2026-11-03  | 1              | 0                 | no                  |
| `fix/cd-prod-linked-project-kind`                 | b12c3f3c | 2026-11-01  | 0              | 0                 | yes                 |
| `fix/ci-green-guards`                             | 3e269a98 | 2026-10-19  | 0              | 0                 | yes                 |
| `fix/ci-pwa-and-reviews`                          | 3e5f322a | 2026-11-02  | 1              | 0                 | no                  |
| `fix/ci-pwa-project-and-reviews`                  | 3e5f322a | 2026-11-02  | 1              | 0                 | no                  |
| `fix/ci-tslib-lock`                               | ec400338 | 2026-11-01  | 0              | 0                 | yes                 |
| `fix/csp-enforce-ready`                           | b7e58f56 | 2026-10-19  | 48             | 0                 | no                  |
| `fix/db-push-confirm-remote`                      | c40712b9 | 2026-11-03  | 1              | 0                 | no                  |
| `fix/db-push-linked`                              | dccef4c5 | 2026-11-03  | 1              | 0                 | no                  |
| `fix/db-push-yes`                                 | c40712b9 | 2026-11-03  | 1              | 0                 | no                  |
| `fix/deno-lock-tslib`                             | e81c1bd3 | 2026-11-01  | 0              | 0                 | yes                 |
| `fix/deploy-ci-yes`                               | a79d3268 | 2026-11-03  | 1              | 0                 | no                  |
| `fix/deploy-db-push-linked`                       | dccef4c5 | 2026-11-03  | 1              | 0                 | no                  |
| `fix/deploy-noninteractive-yes`                   | a79d3268 | 2026-11-03  | 1              | 0                 | no                  |
| `fix/dev-noindex`                                 | 99e07ca5 | 2026-10-19  | 58             | 0                 | no                  |
| `fix/functions-lock-tslib`                        | 66a675c4 | 2026-11-01  | 0              | 0                 | yes                 |
| `fix/guest-down-payment`                          | 6a4f5f8e | 2026-10-19  | 0              | 0                 | yes                 |
| `fix/hero-search-names-and-zap-rescan`            | c643c4bc | 2026-11-02  | 1              | 0                 | no                  |
| `fix/migration-replay-lint`                       | 0c0cf85d | 2026-11-03  | 0              | 0                 | yes                 |
| `fix/prod-readiness-qa-nits`                      | 5c760b44 | 2026-10-19  | 0              | 0                 | yes                 |
| `fix/prod-robots-and-frame-headers`               | 4894c657 | 2026-11-02  | 1              | 0                 | no                  |
| `fix/property-page-view-tracking`                 | 113b95b2 | 2026-10-19  | 0              | 0                 | yes                 |
| `fix/restore-applied-migrations`                  | 4d633c49 | 2026-11-03  | 0              | 0                 | yes                 |
| `fix/robots-union-defaults`                       | 0595d153 | 2026-11-02  | 1              | 0                 | no                  |
| `fix/safe-redirect-backslash`                     | 8daa6ef5 | 2026-10-19  | 0              | 0                 | yes                 |
| `fix/seed-org-for-fresh-replay`                   | 497c7772 | 2026-11-01  | 0              | 0                 | yes                 |
| `fix/ssrf-guard-user-urls`                        | 36ffa658 | 2026-11-02  | 0              | 0                 | yes                 |
| `fix/stale-chunk-recovery`                        | 220f13bc | 2026-10-19  | 23             | 0                 | no                  |
| `fix/upload-mime-sniff`                           | af70d302 | 2026-10-19  | 0              | 0                 | yes                 |
| `fix/upload-sniff-remaining`                      | e343edb4 | 2026-10-19  | 0              | 0                 | yes                 |
| `fix/wcag-aa-sweep`                               | eb29110a | 2026-11-02  | 2              | 0                 | no                  |
| `fix/workflow-email-failures-visible`             | 9e6228e5 | 2026-10-19  | 0              | 0                 | yes                 |
| `new-changes`                                     | c4fee112 | 2026-05-12  | 0              | 0                 | yes                 |
| `payment-receipt-ai-validation`                   | 3d08774c | 2026-06-17  | 0              | 0                 | yes                 |
| `perf/entry-dashboard-rest`                       | 975d14de | 2026-10-19  | 1              | 0                 | no                  |
| `perf/landing-hero-srcset`                        | d0bc1633 | 2026-10-19  | 0              | 0                 | yes                 |
| `perf/lazy-dashboard-shells`                      | 88cfdfdb | 2026-10-19  | 0              | 0                 | yes                 |
| `perf/public-property-latency`                    | 0ce15dac | 2026-10-19  | 56             | 0                 | no                  |
| `production`                                      | 5bd8443d | 2026-08-08  | 0              | 0                 | yes                 |
| `qa/dev-integration`                              | 843f3f9b | 2026-10-19  | 3              | 0                 | no                  |
| `release/same-day-picker`                         | 6ad14c31 | 2026-11-04  | 3              | 3                 | no                  |
| `test/axe-sweep-bounded`                          | cf5d9865 | 2026-11-03  | 1              | 0                 | no                  |
| `test/axe-sweep-ci-timeout`                       | b18731b4 | 2026-11-02  | 1              | 0                 | no                  |
| `test/e2e-dev-warmup`                             | c281f14d | 2026-10-19  | 46             | 0                 | no                  |
| `test/gate-visible-timeout`                       | 7388390a | 2026-10-19  | 52             | 0                 | no                  |
| `test/marketing-collage-specs`                    | 765eb8e2 | 2026-11-02  | 1              | 0                 | no                  |
| `test/marketing-remaining-fixmes`                 | 3e2452a5 | 2026-11-03  | 1              | 1                 | no                  |
| `test/marketing-studio-specs`                     | 765eb8e2 | 2026-11-02  | 1              | 0                 | no                  |
| `wip/cloud-session-resync-20261102`               | e2409b50 | 2026-11-02  | 0              | 0                 | yes                 |

### Remote (`origin/`)

| Branch                                               | Tip      | Last commit | Not in develop | Unapplied patches | Ancestor of develop |
| ---------------------------------------------------- | -------- | ----------- | -------------- | ----------------- | ------------------- |
| `bugfix/fix-verification-requirements-flow`          | 99bb280f | 2026-09-05  | 0              | 0                 | yes                 |
| `chore/deps-security-patches`                        | 4fab9d4d | 2026-10-19  | 3              | 0                 | no                  |
| `chore/react-router-v7`                              | ecd8bda5 | 2026-10-19  | 37             | 0                 | no                  |
| `chore/vite5-vitest3`                                | 9b1180b9 | 2026-10-19  | 44             | 0                 | no                  |
| `codebase-restructure`                               | 1cabe01e | 2025-02-09  | 0              | 0                 | yes                 |
| `cursor/intake-guest-review-superadmin-plan-088f`    | 201d6530 | 2026-08-31  | 0              | 0                 | yes                 |
| `cursor/remove-kame-branding-d1cd`                   | 749acb74 | 2026-08-31  | 0              | 0                 | yes                 |
| `docs/close-legacy-dates-push`                       | b0bf7583 | 2026-11-04  | 1              | 0                 | no                  |
| `docs/close-phase-push`                              | 3df2b9a6 | 2026-11-04  | 1              | 0                 | no                  |
| `docs/legacy-stay-dates`                             | 34004cc0 | 2026-11-03  | 2              | 2                 | no                  |
| `docs/module-card-evidence`                          | 4df2c072 | 2026-11-03  | 1              | 0                 | no                  |
| `docs/prod-deploy-verify`                            | c1004b89 | 2026-11-02  | 2              | 2                 | no                  |
| `docs/production-audit`                              | 70aa3c07 | 2026-11-02  | 1              | 0                 | no                  |
| `docs/production-readiness-consolidation`            | 458c367d | 2026-10-19  | 5              | 0                 | no                  |
| `docs/readiness-dashboard-2026-11-01`                | 238b61cf | 2026-11-01  | 1              | 0                 | no                  |
| `docs/readiness-merge-status`                        | f6e6ba7c | 2026-10-19  | 46             | 0                 | no                  |
| `docs/readiness-round-3`                             | bf7ef247 | 2026-10-20  | 60             | 0                 | no                  |
| `docs/readiness-round-4`                             | 15a8660f | 2026-10-20  | 62             | 0                 | no                  |
| `docs/readiness-status-and-tooling`                  | eb29110a | 2026-11-02  | 2              | 0                 | no                  |
| `docs/repair-verified-push`                          | 7aa72e66 | 2026-11-03  | 1              | 0                 | no                  |
| `docs/same-day-verified`                             | 2ecfef17 | 2026-11-03  | 1              | 0                 | no                  |
| `feat/same-day-stays`                                | 4ade9024 | 2026-11-03  | 2              | 2                 | no                  |
| `feature/architecture-phase-1`                       | 2849c0d8 | 2026-09-23  | 20             | 19                | no                  |
| `feature/finance`                                    | 60be0e48 | 2026-06-09  | 0              | 0                 | yes                 |
| `feature/help-&-support`                             | d8b02f12 | 2026-08-17  | 0              | 0                 | yes                 |
| `feature/observability-sentry-posthog-split`         | 74bb7822 | 2026-11-02  | 0              | 0                 | yes                 |
| `feature/production-readiness-00-05`                 | 252f2346 | 2026-09-17  | 0              | 0                 | yes                 |
| `feature/reskin-app`                                 | cd82d192 | 2026-05-30  | 0              | 0                 | yes                 |
| `feature/support-multi-users-and-properties`         | 2dfd07dd | 2026-08-08  | 1              | 0                 | no                  |
| `fix-google-calendar-related-issues`                 | f7b75ca0 | 2026-06-16  | 0              | 0                 | yes                 |
| `fix/auth-card-cls`                                  | 3c8a5dbf | 2026-10-19  | 2              | 0                 | no                  |
| `fix/backup-pg17-docker`                             | e3a5e20c | 2026-11-01  | 0              | 0                 | yes                 |
| `fix/brand-text-contrast`                            | f0b61903 | 2026-10-19  | 2              | 0                 | no                  |
| `fix/cd-backup-and-restore-drill`                    | 3fea7d5a | 2026-11-03  | 1              | 0                 | no                  |
| `fix/cd-prod-linked-project-kind`                    | b12c3f3c | 2026-11-01  | 0              | 0                 | yes                 |
| `fix/ci-green-guards`                                | 3e269a98 | 2026-10-19  | 0              | 0                 | yes                 |
| `fix/ci-pwa-and-reviews`                             | 3e5f322a | 2026-11-02  | 1              | 0                 | no                  |
| `fix/ci-tslib-lock`                                  | ec400338 | 2026-11-01  | 0              | 0                 | yes                 |
| `fix/cors-probe-blocked-origin`                      | 03c95083 | 2026-11-01  | 1              | 0                 | no                  |
| `fix/csp-enforce-ready`                              | b7e58f56 | 2026-10-19  | 48             | 0                 | no                  |
| `fix/db-push-confirm-remote`                         | c40712b9 | 2026-11-03  | 1              | 0                 | no                  |
| `fix/deno-lock-tslib`                                | e81c1bd3 | 2026-11-01  | 0              | 0                 | yes                 |
| `fix/deploy-ci-yes`                                  | a79d3268 | 2026-11-03  | 1              | 0                 | no                  |
| `fix/deploy-db-push-linked`                          | dccef4c5 | 2026-11-03  | 1              | 0                 | no                  |
| `fix/dev-noindex`                                    | 99e07ca5 | 2026-10-19  | 58             | 0                 | no                  |
| `fix/functions-lock-tslib`                           | 66a675c4 | 2026-11-01  | 0              | 0                 | yes                 |
| `fix/guest-down-payment`                             | e2bfe985 | 2026-10-19  | 2              | 0                 | no                  |
| `fix/hero-search-names-and-zap-rescan`               | c643c4bc | 2026-11-02  | 1              | 0                 | no                  |
| `fix/marketing-low-spec-signals`                     | 79766629 | 2026-11-01  | 1              | 0                 | no                  |
| `fix/marketing-media-library-plan-tiers`             | b8beeb82 | 2026-11-01  | 4              | 4                 | no                  |
| `fix/notifications-feed-and-ci-e2e`                  | c2ad3c0f | 2026-11-01  | 1              | 0                 | no                  |
| `fix/prod-readiness-qa-nits`                         | 8a6813aa | 2026-10-19  | 2              | 0                 | no                  |
| `fix/prod-robots-and-frame-headers`                  | 4894c657 | 2026-11-02  | 1              | 0                 | no                  |
| `fix/property-page-view-tracking`                    | 14ec0513 | 2026-10-19  | 2              | 0                 | no                  |
| `fix/restore-applied-migrations`                     | 4d633c49 | 2026-11-03  | 0              | 0                 | yes                 |
| `fix/rls-probe-denied-tables`                        | 73627f2a | 2026-11-01  | 1              | 0                 | no                  |
| `fix/robots-union-defaults`                          | 0595d153 | 2026-11-02  | 1              | 0                 | no                  |
| `fix/safe-redirect-backslash`                        | fed90dd0 | 2026-10-19  | 2              | 0                 | no                  |
| `fix/ssrf-guard-user-urls`                           | 53674648 | 2026-11-02  | 1              | 0                 | no                  |
| `fix/stale-chunk-recovery`                           | 220f13bc | 2026-10-19  | 23             | 0                 | no                  |
| `fix/upload-mime-sniff`                              | 098a91f3 | 2026-10-19  | 2              | 0                 | no                  |
| `fix/upload-sniff-remaining`                         | 82c0d21c | 2026-10-19  | 2              | 0                 | no                  |
| `fix/wcag-aa-sweep`                                  | 5d2f141d | 2026-11-02  | 1              | 0                 | no                  |
| `fix/workflow-email-failures-visible`                | a14daaaa | 2026-10-19  | 2              | 0                 | no                  |
| `improvement/refine-onboarding-&-verification-flow`  | d6836b57 | 2026-08-17  | 0              | 0                 | yes                 |
| `improvements/update-onboarding-&-verification-flow` | b19fb87e | 2026-08-31  | 0              | 0                 | yes                 |
| `new-changes`                                        | c4fee112 | 2026-05-12  | 0              | 0                 | yes                 |
| `payment-receipt-ai-validation`                      | 3d08774c | 2026-06-17  | 0              | 0                 | yes                 |
| `perf/entry-dashboard-rest`                          | b5551367 | 2026-10-19  | 3              | 0                 | no                  |
| `perf/landing-hero-srcset`                           | d49bbd59 | 2026-10-19  | 2              | 0                 | no                  |
| `perf/lazy-dashboard-shells`                         | b4244d7c | 2026-10-19  | 2              | 0                 | no                  |
| `perf/public-property-latency`                       | 0ce15dac | 2026-10-19  | 56             | 0                 | no                  |
| `production`                                         | 5bd8443d | 2026-08-08  | 0              | 0                 | yes                 |
| `release/same-day-picker`                            | 6ad14c31 | 2026-11-04  | 3              | 3                 | no                  |
| `test/axe-sweep-bounded`                             | cf5d9865 | 2026-11-03  | 1              | 0                 | no                  |
| `test/axe-sweep-ci-timeout`                          | b18731b4 | 2026-11-02  | 1              | 0                 | no                  |
| `test/e2e-dev-warmup`                                | c281f14d | 2026-10-19  | 46             | 0                 | no                  |
| `test/gate-visible-timeout`                          | 7388390a | 2026-10-19  | 52             | 0                 | no                  |
| `test/marketing-collage-specs`                       | 765eb8e2 | 2026-11-02  | 1              | 0                 | no                  |

## Findings that came out of the audit

- **`main` is 56 commits behind `develop`.** No work is lost, but production has not received
  the 2026-11-02 → 11-04 batch. Promotion needs a `develop` → `main` PR, not a branch cleanup.
- **`main` has 2 commits `develop` does not** (`babe1985` brand name resolver, `dcd484a9` PWA
  manifest name). Their files are byte-identical in `develop` (the PWA rewrite replaced them),
  so `develop` already carries the fix. A `develop` → `main` merge will not revert them.
- **`ui/vercel.json` on `develop` has a duplicated `redirects` key** (top-level keys:
  `framework, installCommand, buildCommand, redirects, devCommand, outputDirectory, redirects,
rewrites, headers`). JSON parsers keep the last one, so the first redirect block is dead.
  This is a merge artifact, not branch clutter. Fix it separately.
- `ci/pin-actions-sha` is the only branch with a real, still-relevant change that is not merged.

## 2026-11-04 follow-up

| Branch          | Tip SHA     | Checks                                                                                         | Action             |
| --------------- | ----------- | ---------------------------------------------------------------------------------------------- | ------------------ |
| `debug/pwa-e2e` | `6f2df4014` | ancestor of `develop`; `git cherry` empty; no unique files; no open PR; no worktree; no remote | Deleted local only |

## 2026-11-06 release cleanup

Every branch below was merged into `develop` and promoted to `main` in the same session (#303,
#308-#316). Each was checked with `git merge-base --is-ancestor <branch> develop`, `git cherry
develop <branch>` (no `+` lines) and `git branch-audit.sh` before deletion.

| Branch                                     | Tip SHA     | Checks                                                                    | Action                           |
| ------------------------------------------ | ----------- | ------------------------------------------------------------------------- | -------------------------------- |
| `feat/cancellation-paid-refund`            | `0ce391e4d` | merged via #313; no unpublished patches; no worktree                      | Deleted local + remote           |
| `fix/settings-clean-navigation`            | `7cb8e03ac` | merged via #314; remote deleted; **worktree has active uncommitted work** | Remote deleted, local kept       |
| `feat/mobile-app-chrome`                   | `af315c99c` | merged via #315; worktree clean                                           | Worktree removed, branch deleted |
| `feat/settings-cleanup-and-clarity`        | `611776b60` | merged via #312; worktree clean                                           | Worktree removed, branch deleted |
| `feat/property-lifecycle-p0`               | `1b39a44e7` | merged via #311; worktree clean                                           | Worktree removed, branch deleted |
| `feat/parking-substep-no-revert`           | `12da2eec4` | merged via #310; no worktree                                              | Deleted local + remote           |
| `fix/airbnb-pricing-display`               | `980277e40` | merged via #309; worktree clean                                           | Worktree removed, branch deleted |
| `fix/ai-example-card-height`               | `e2a480976` | merged via #308; worktree clean                                           | Worktree removed, branch deleted |
| `feat/finance-maintenance-category-picker` | `7befc590b` | merged via #303; no worktree                                              | Deleted local + remote           |
| `feat/weekly-ops-report`                   | `a31244062` | already contained in `develop`; remote was gone                           | Deleted local                    |
| `fix/help-icon-alignment`                  | `6a8a9038a` | identical to `develop` (work landed as #304)                              | Deleted local                    |
| `ui/mobile-native-sizing`                  | `96023251e` | ancestor of `develop`                                                     | Deleted local                    |

Kept on purpose:

- `wip/guest-landing-v3` (`642cb737b`) - parked preview, its own commit says it is not part of a
  release and still needs a route guide.
- `fix/settings-clean-navigation` - merged, but the main worktree holds uncommitted document-review
  and notifications work from another session. Delete the branch once that work is committed to its
  own branch.
- `dependabot/*` remotes - unmerged major bumps owned by open PRs into `main`.

Result: one worktree (the main checkout), `develop` and `main` in sync with `origin`, and no stale
merged branch left except the one blocked by uncommitted work.

## Re-running this audit

```bash
git fetch origin --prune
# merged?
git merge-base --is-ancestor <branch> develop
# content applied? (no "+" lines = fully applied)
git cherry develop <branch>
# added files missing from develop
git diff --name-status $(git merge-base develop <branch>)..<branch> | awk '$1=="A"{print $2}'
```

The `branch-lifecycle` skill (`.agent/skills/branch-lifecycle/`) wraps this into a repeatable
checklist and defines when a branch must be deleted.

## 2026-11-11 parking module cleanup

The parking module branches were landed and cleaned in one pass. Every deleted branch was merged
into `develop` first (`git merge-base --is-ancestor <branch> develop` or `git cherry develop
<branch>` with no `+` lines), and the worktree was clean before removal.

| Branch                                | Tip SHA     | Checks                                          | Action                           |
| ------------------------------------- | ----------- | ----------------------------------------------- | -------------------------------- |
| `feat/parking-final-cleanup`          | `4fc093d91` | merged via #360; worktree clean                 | Worktree removed, branch deleted |
| `feat/parking-telegram-alerts`        | `d3f49e881` | merged via #394; worktree clean                 | Worktree removed, branch deleted |
| `docs/parking-completion-final`       | `4fab5251f` | merged via #395                                 | Deleted local + remote           |
| `test/parking-host-mobile-smoke`      | `26e85f173` | merged via #396                                 | Deleted local + remote           |
| `fix/parking-assistant-conflict-copy` | `b4e691fbc` | merged via #398                                 | Deleted local + remote           |
| `feat/parking-production-completion`  | `7034da787` | already contained in `develop`; remote was gone | Deleted local                    |
| `feat/parking-e2e-flows`              | `d9ee05935` | merged via #323; remote deleted                 | Local branch already gone        |
| `release/2026-11-11-parking`          | `a58fa5742` | merged via #389; production build Ready         | Worktree removed, branch deleted |
| `release/2026-11-11-lock`             | `925a997fa` | merged via #403; build-time lock only           | Worktree removed, branch deleted |
| `feat/parking-commission`             | `466e27e83` | merged via #391                                 | Worktree removed, branch deleted |
| `release/2026-11-11-final`            | `d22a20d61` | merged via #406                                 | Worktree removed, branch deleted |
| `release/2026-11-11-commission`       | `365011e90` | merged via #408                                 | Worktree removed, branch deleted |

Production state:

- Backend: the `develop` CD deploy after #391 succeeded, so the parking functions and migrations
  (`20261327000000`, `20261328000000`, `20261329000000`) are live.
- UI: the production Vercel build from the #408 release is Ready and aliased to `kamespace.com`.
  The temporary build-rate limit cleared before that release; later builds no longer need a retry.

## 2026-11-12 tier A and post-booking releases

Two batches shipped in one day, each as one PR into `develop` and one release PR into `main`.
Every deleted branch was verified first: an ancestor of `develop`/`main`, or `git cherry` with no
`+` lines, and a clean worktree. Blob-hash checks confirmed all 192 tier A files and all 170 batch
two files survived the merges, with zero deletions in either release.

| Release                         | Contents                                                                                                                                 | Result                                                              |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Tier A (#428, #429)             | #427 settings nav labels, #424 listing lifecycle sheets, #386 mascot library, #421 modal chrome, #364 agent skills, #426 boot-truth docs | Production UI released, no backend change                           |
| Post-booking (#433, #434, #436) | #384 post-booking journey, #423 cookie banner, three pending plans and lighthouse evidence, migration renumbering                        | 5 migrations applied to production, functions deployed, UI released |

Closed without shipping:

- #380 `codex/f5-brand-assets` - 61 of its 76 brand files are byte-identical on `develop` and the
  other 15 are older than `develop`; its docs commit would regress the planned backlog. Closed and
  branch deleted.

Deleted branches (local and remote): `fix/settings-section-nav-labels`,
`fix/property-listing-lifecycle-modals`, `codex/mascot-character-library`, `feat/modal-chrome`,
`chore/global-agent-skills`, `chore/tier-a-batch`, `release/2026-11-12-tier-a`,
`feat/guest-post-booking-journey`, `fix/cookie-banner-compact`, `chore/batch-2`,
`release/2026-11-12-batch-2`, `codex/f5-brand-assets`, `feat/seo-foundation`,
`feat/guest-inbox-meta-sync`, `test/finance-recurrence`, `chore/deploy-prod-1111`,
`release/2026-11-12-batch-2`.

Removed worktrees: `tier-a`, `batch-2`, `seo-foundation`, `guest-inbox-meta-sync`,
`listing-modals`, `section-nav`, `mascot-character-library`, `modal-chrome`, `cookie-ux`,
`/private/tmp/seo-baseline`.

Primary checkout reset from the merged `fix/edge-tslib-lock` to `develop`. Its 25 dirty files were
either already shipped or machine noise; the four plan docs and the lighthouse evidence were
salvaged into the post-booking batch first.

Kept on purpose, still open: `#383` marketing trends (conflicted), `#379` marketing planner,
`#354` multi-residence (draft, do not merge), `#353` mascot talking preview (draft),
`test/full-app-test-architecture` (two doc commits, no PR), 13 dependabot PRs, and the
`backup/` and `recover/` safety snapshots.

## 2026-11-14 run — one release for the ready work

Four finished branches were consolidated into PR #481 and merged in one release commit
(`8913e0772`): `fix/landing-hero-quality` (uncommitted work committed on the branch),
`perf/burst-collapse` (#480), `feat/marketing-planner-v2` (#379) and
`feat/marketing-trending-topics` (#383). GitHub marked all three child PRs merged.

Two migration hotfixes followed after the first production deploy failed on
`notifications_type_check`: #482 added `booking_receipt_uploaded`, #483 added `booking_trip_viewed`.
The constraint now lists the union of every type any migration has ever allowed.

Deleted, local and remote:

`fix/landing-hero-quality`, `perf/burst-collapse`, `feat/marketing-planner-v2`,
`feat/marketing-trending-topics`, `test/full-app-test-architecture`, `perf/fix-boot-counting`,
`perf/hero-responsive`, `perf/lean-app-settings`, `perf/listing-lcp`, `perf/slow-pages`,
`docs/lcp-after`, `docs/lean-measured`, `docs/stale-time-measured`, `docs/journey-cron-secrets-done`,
`docs/journey-open-items`, `feat/guest-trip-view-notification`, `fix/cron-failure-reason`,
`fix/deploy-config-only-changes`, `fix/guest-journey-cron-health`, `feat/marketing-planner`
(superseded by v2, PR #350 closed), and four stale dependabot branches whose PRs are closed.

Removed worktrees: `marketing-planner`, `marketing-trending-topics`, `perf-collapse`, `test-arch`,
and the unregistered leftover directory `.worktrees/parking-final-cleanup`.

Kept on purpose:

| Branch                                                | Why                                    |
| ----------------------------------------------------- | -------------------------------------- |
| `feat/multi-residence-config-decoupling` (+ worktree) | PR #354 is a draft marked DO NOT MERGE |
| `codex/mascot-talking-preview` (+ worktree)           | PR #353 is a draft visual prototype    |
| `backup/multi-residence-pre-rebase-1794322170`        | pre-rebase safety snapshot             |
| `recover/pre-reset-20261110`                          | pre-reset safety snapshot              |

Kept in the stash, not shipped: `stash@{0}` (on `perf/fix-boot-counting`, `wip-before-hero-fix`)
holds the planned AI Studio quality overhaul, the listing-slug reservation migrations and the
full-app QA audit plan. Those plans are still `status: planned`, so folding them into a production
release would have been unsafe. They need their own session.

## 2026-11-19 landing hero release

PR #536 carries the aligned day/night landing hero and its responsive asset cleanup. Its squash
merge landed on `develop` as `4109b6f44a639a81a74c3946215b761a406ffeee`.

The feature branch `fix/landing-mascot-alignment` reached
`21a3456e0cb8eb90f9fa298ce8d5a376fa483620` before its post-merge deletion. Restore it with
`git branch fix/landing-mascot-alignment 21a3456e0cb8eb90f9fa298ce8d5a376fa483620` if needed.

PR #538 shipped the same squash commit to `main` as
`1e24f40c1acabb9972fc81149337c4095204c6e5`. Its release branch `release/2026-11-19-landing-hero`
was cut from `main` and recorded at `00a521a1a` before deletion. Restore it with
`git branch release/2026-11-19-landing-hero 00a521a1a` if needed.

## 2026-11-21 module and branch sync

Read-only audit first (`bun run branch:audit`), then delete only branches that were fully merged
or fully applied, with no unapplied patch and no worktree. Deleted, local and remote:

| Branch                                           | Tip SHA                                    | Why safe                                               |
| ------------------------------------------------ | ------------------------------------------ | ------------------------------------------------------ |
| `release/2026-11-19-host-parking-pricing`        | `833e1812e8f61b84a08b185e94c694d1be9bae05` | Ancestor of `develop` (shipped in #533)                |
| `release/2026-11-19-multi-channel-calendar-sync` | `2114402865d9af07b38bbfc59f6c1915fa64aa3f` | Ancestor of `develop` (shipped in #524)                |
| `release/2026-11-19-ui-improvements`             | `54d4994101f1fd3bc144e8ce01f26f38c33aeca8` | Ancestor of `develop` (shipped in #551)                |
| `sprmke/flyingfish`                              | `3068d654cbf351e541076dd494c402cd3903bea5` | Worktree ports change shipped in #542                  |
| `sprmke/audit-modules-worktrees-prs`             | `18c84051821b00c14a9be48f2c08b399c83d7cd6` | Fully applied; no PR                                   |
| `docs/calendar-sync-release-record`              | `cffd67fe6d4c6914cd87b244c81eb0973b85fb1a` | Fully applied; superseded by the live verification doc |
| `chore/parking-pricing-test-followups`           | `d0375b6defb9098fb6f8671daaf25d532204e541` | Shipped in #537; no new files                          |
| `fix/preview-existing-worktrees` (remote only)   | `684d47a18`                                | Fully applied via #547; local worktree stays           |
| `sprmke/analyze-editable-public-pages` (remote)  | `042ef0116`                                | Fully applied; local worktree stays                    |

Restore any of them with `git branch <name> <sha>` while the objects survive.

Kept on purpose: everything with an open PR or unapplied patch
(`feat/multi-channel-calendar-sync`, `feat/host-set-parking-pricing`,
`test/host-set-parking-pricing-coverage`, `docs/calendar-sync-live-verification-db-checks`,
`sprmke/desktop-screens-mobile-redesign`, `feat/marketing-ai-studio-overhaul`,
`feat/multi-residence-config-decoupling`, `codex/mascot-talking-preview`), the
`backup/` and `recover/` snapshots, and the two worktrees holding uncommitted edits
(`release/2026-11-19-prod-ship`, `sprmke/refine-payment-plans-billing`).

Worktrees that still point at merged branches (`arowana`, `bass`, `coelacanth`, `cutlassfish`,
`dulse`, `sculpin`, `anemone`) were **not** removed: removing one closes an Orca workspace, which
is the owner's call. Their branches can be deleted as soon as the worktree is retired.

## 2026-11-21 production release

Owner unlocked with **`kamewave`**. Merged in risk order, each after green checks:

| PR                                   | Squash commit on `develop` | Deployed                                              |
| ------------------------------------ | -------------------------- | ----------------------------------------------------- |
| #558 docs sync                       | `b2e830eab`                | Docs only                                             |
| #531 booking chat plan               | `2f321465c`                | Docs only                                             |
| #529 calendar sync verification      | `2440c2b80`                | Docs only                                             |
| #535 parking pricing tests           | `3a1d29f8f`                | Tests only                                            |
| #557 mascot poses                    | `d4d79412b`                | UI; shipped earlier in #559                           |
| #556 guest-document purge            | `5dcacc85f`                | Backend deploy `44810944536` success                  |
| #555 sign-out cache + injection      | `7845acb36`                | Backend deploy `44817564438` success                  |
| #544 CSP, captcha, AI ceiling        | `a11f41c7e`                | Backend deploy `44820155136` success                  |
| #553 money, webhook, alerts, privacy | `a389a27e8`                | Backend deploy `44824503476` success, four migrations |

Release PR #561 (`develop` → `main`) merged as `e0caab2aa`. Vercel Production deployment
`7954836569` succeeded. Production check: `https://kamespace.com/` returns 200 and sends an
enforcing `Content-Security-Policy` header, not Report-Only.

Conflicts resolved during the release:

- #555 and #553 against the shared readiness `LEDGER.md` tables: kept the merged statuses and
  re-applied each PR's own rows.
- #544 against `README.md`, `LEDGER.md`, checklist 22 and LLM Top 10: kept the newer merged rows
  and re-applied the CSP/captcha/AI status.
- #553 against `ALL-GOOD.md`, `LEDGER.md`, `README.md` and `TO-FIX.md`: kept the release state
  and added the double-booking, parking refund and webhook idempotency entries.
- #561 passed on rerun after the known `voiceReceptionistConsent` smoke flake and two parking
  specs flaked once and passed on rerun; no code change was needed.

Branches deleted after the release (remote, plus local where not checked out): all nine PR
branches, `feat/multi-channel-calendar-sync`, `feat/host-set-parking-pricing`,
`feat/local-dev-test-login`, and the earlier merged release branches. Kept: #554, #488, #495,
#354, #353, the `backup/` and `recover/` snapshots, and the dirty `refine-payment-plans-billing`
worktree.

## 2026-11-21 auth/profile restore and WIP guard

**#564** restored the auth brand-bar alignment and the dashboard Profile modal "On this device"
card, plus the read-only cursor, slug hint, sign-in legal copy, settings order and Turnstile
collapse. Merged `6fde56fc6`.

**#565** added the WIP preservation rule, skill, `wip:save` / `wip:audit`, Cursor and Claude Code
shell guards, OpenCode `ask` rules, a session-start WIP audit, and archived every existing stash
as `archive/stash-*` (see [`stash-archive.md`](./stash-archive.md)). Merged `e68f12610`; backend
pipeline `44870566636` succeeded.

**#568** released both to production as `a720ff081` through `release/2026-11-21-auth-profile`.
Vercel Production deployment `7959362384` succeeded. Live checks: `kamespace.com` returns 200
with an enforcing CSP; the auth logo left inset is 32px at desktop and 16px on phone, matching
the marketing nav; the production `AppInfoCard` chunk contains "On this device" and
"Clear saved data".

**Root cause:** the UI batch was written on 2026-11-16 but only existed in `stash@{1}` and the
unmerged AI Studio branch (#488). An unrelated release shipped without it. The guard above now
blocks that path.

## 2026-11-29 WIP preserve + done-module cleanup

Preserved dirty trees onto `wip/20261129-*` (pushed except payment-plans snapshot:
remote rejected workflow scope). Stashes already mirrored as `archive/stash-*`.

| Branch / worktree | Tip SHA | Action |
| ----------------- | ------- | ------ |

## 2026-11-29 WIP preserve + done-module cleanup

Preserved dirty trees onto `wip/20261129-*` (pushed except payment-plans snapshot:
remote rejected workflow scope). Stashes already mirrored as `archive/stash-*`.

| Branch / worktree                                     | Tip SHA                                    | Action          |
| ----------------------------------------------------- | ------------------------------------------ | --------------- |
| `sprmke/analyze-editable-public-pages` @ ``           | `042ef0116e075bf77a3c8a11efb5568005e38e57` | worktree remove |
| `sprmke/docs-review-app-value` @ ``                   | `f72b605675aa210093e01c7036abde0144ea7ae6` | worktree remove |
| `fix/local-owner-test-login` @ ``                     | `dfadb135b2092fa0e31e81c3a5a5cf4d86f2e5f2` | worktree remove |
| `docs/record-auth-profile-restore` @ ``               | `97a982f0937a6f23b58cbe7f0d626548594f8678` | worktree remove |
| `sprmke/feat-update-logo-two` @ ``                    | `588c0432af40b95ada36023250c9045d616008ba` | worktree remove |
| `sprmke/landing-redesign-draft-pr` @ ``               | `30169f062859a242cc3a3c35c1c6bef1f23183a8` | worktree remove |
| `sprmke/review-for-hosts-landing` @ ``                | `de57addd1a87c624979b0b3c9ecd57dec3c75d8f` | worktree remove |
| `sprmke/candidate-prescreening-questionnaire` @ ``    | `bc225674f01933d26fffe5f492cfedf764324b90` | worktree remove |
| `release/2026-11-19-prod-ship` @ ``                   | `515eb0dca702513f6e82d546178abe222271f22e` | worktree remove |
| `sprmke/refine-marketing-video-editor` @ ``           | `d583db1740afe856799fb02a729d8df1f846742f` | worktree remove |
| `chore/booking-chat-doc-done` @ ``                    | `4b492006bddb44c34c5c1708eeebedcb8e5ab449` | worktree remove |
| `HEAD` @ ``                                           | `a432a01c905c62a338a9be6706b0d2ed803972a0` | worktree remove |
| `sprmke/analyze-kame-projects-preparation` @ ``       | `a84bfc51cbc87ce0a72a33be73c0af5d552ffd62` | worktree remove |
| `HEAD` @ ``                                           | `9b3f3719fb3bde1d4255a21c4967731fa0927c84` | worktree remove |
| `sprmke/video-trending-music` @ ``                    | `ae7d7a1ca0a3a5a9cecc2a1722cef69fde027b26` | worktree remove |
| `release/2026-11-23-dashboard-ops` @ ``               | `6f0d824a5bd260173ea48a242e23899cea7e896a` | worktree remove |
| `feat/marketing-planner-job-loop` @ ``                | `bbab899ee8315a95d05fbf22bebda6b61d98a096` | worktree remove |
| `feat/host-set-parking-pricing` @ ``                  | `9fdfa126a08c1c9ef71680679eecdf430e4dc6b6` | worktree remove |
| `sprmke/feat-turtle-mascot-integration` @ ``          | `544a838bfbbc340d7e754a83ee22d0ad87d56185` | worktree remove |
| `sprmke/super-admin-audit-issues` @ ``                | `a50be8ea45acff9ef8120bfcf499b3dbfebb26be` | worktree remove |
| `codex/mascot-library-expansion` @ ``                 | `d3d66542d24f2bfc4388a07256dc3d6455a9c974` | worktree remove |
| `docs/calendar-sync-live-verification-db-checks` @ `` | `24fc41f7065eb821d2a94a3a238f442b6967d5be` | worktree remove |

### Local branch deletes

| Branch                                           | Tip SHA                                    | Action       |
| ------------------------------------------------ | ------------------------------------------ | ------------ |
| `sprmke/analyze-editable-public-pages`           | `042ef0116e075bf77a3c8a11efb5568005e38e57` | local delete |
| `sprmke/docs-review-app-value`                   | `f72b605675aa210093e01c7036abde0144ea7ae6` | local delete |
| `fix/local-owner-test-login`                     | `dfadb135b2092fa0e31e81c3a5a5cf4d86f2e5f2` | local delete |
| `docs/record-auth-profile-restore`               | `97a982f0937a6f23b58cbe7f0d626548594f8678` | local delete |
| `sprmke/feat-update-logo-two`                    | `588c0432af40b95ada36023250c9045d616008ba` | local delete |
| `sprmke/landing-redesign-draft-pr`               | `30169f062859a242cc3a3c35c1c6bef1f23183a8` | local delete |
| `sprmke/review-for-hosts-landing`                | `de57addd1a87c624979b0b3c9ecd57dec3c75d8f` | local delete |
| `sprmke/candidate-prescreening-questionnaire`    | `bc225674f01933d26fffe5f492cfedf764324b90` | local delete |
| `release/2026-11-19-prod-ship`                   | `515eb0dca702513f6e82d546178abe222271f22e` | local delete |
| `sprmke/refine-marketing-video-editor`           | `d583db1740afe856799fb02a729d8df1f846742f` | local delete |
| `chore/booking-chat-doc-done`                    | `4b492006bddb44c34c5c1708eeebedcb8e5ab449` | local delete |
| `sprmke/analyze-kame-projects-preparation`       | `a84bfc51cbc87ce0a72a33be73c0af5d552ffd62` | local delete |
| `sprmke/video-trending-music`                    | `ae7d7a1ca0a3a5a9cecc2a1722cef69fde027b26` | local delete |
| `release/2026-11-23-dashboard-ops`               | `6f0d824a5bd260173ea48a242e23899cea7e896a` | local delete |
| `feat/marketing-planner-job-loop`                | `bbab899ee8315a95d05fbf22bebda6b61d98a096` | local delete |
| `feat/host-set-parking-pricing`                  | `9fdfa126a08c1c9ef71680679eecdf430e4dc6b6` | local delete |
| `sprmke/feat-turtle-mascot-integration`          | `544a838bfbbc340d7e754a83ee22d0ad87d56185` | local delete |
| `sprmke/super-admin-audit-issues`                | `a50be8ea45acff9ef8120bfcf499b3dbfebb26be` | local delete |
| `codex/mascot-library-expansion`                 | `d3d66542d24f2bfc4388a07256dc3d6455a9c974` | local delete |
| `docs/calendar-sync-live-verification-db-checks` | `24fc41f7065eb821d2a94a3a238f442b6967d5be` | local delete |
| `feat/local-dev-test-login`                      | `4af114fee767b19cd1b3a3767e6b8ae10f75c329` | local delete |
| `release/marketing-planner-to-main`              | `bcd440321d6ed13fbff1cb4c1ed60f928792ae64` | local delete |
| `ghostshark-cleanup`                             | `bcd440321d6ed13fbff1cb4c1ed60f928792ae64` | local delete |
| `release/2026-11-21-auth-profile`                | `a65bdf6f7a591c91e46af956d5011c5fa276a058` | local delete |
