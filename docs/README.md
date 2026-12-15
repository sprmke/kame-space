---
title: 'Documentation index'
status: active
tags: [docs]
updated: 2026-11-15
---

# Documentation index

Navigation for **guest-form-management**.

> **Name note:** the product is **Kame Space**. It was called **Kame Space** before 2026-11. Older plans, archives and `done/` docs still quote the old name on purpose (historical records). Code identifiers such as the `kame-homes` repo, Vercel project and `kame-home` slugs are stable technical names, not branding.

**AI agents:** **[`.cursor/rules/README.md`](../.cursor/rules/README.md)** → **[`architecture/overview.md`](./architecture/overview.md)** (full-app picture, then topic files)

**Vocabulary:** [`GLOSSARY.md`](./GLOSSARY.md) — product names, casing and the identifiers that intentionally keep the old name.

**Product positioning:** [`product-positioning.md`](./product-positioning.md). Approved guest and host advantages, comparison framing, and marketing claim guardrails.

## Workflow (active feature work)

| Doc                                                                                                   | Purpose                                                                                                                                                                                                        |
| ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`workflow/ACTIVE-WORK-STATUS.md`](./workflow/ACTIVE-WORK-STATUS.md)                                  | **Resume board** — open PRs, dirty worktrees, merge priority, owner blockers (re-verified 2026-11-29)                                                                                                          |
| [`workflow/README.md`](./workflow/README.md)                                                          | Lifecycle: intake → planned → in-progress → for-testing → done · wont-do                                                                                                                                       |
| [`workflow/planned/`](./workflow/planned/)                                                            | Plans not yet shipped                                                                                                                                                                                          |
| [`workflow/in-progress/`](./workflow/in-progress/)                                                    | Active implementation. Shipped audits: [`tier-feature-alignment-audit.md`](./workflow/done/tier-feature-alignment-audit.md), [`pricing-portfolio-bundling.md`](./workflow/done/pricing-portfolio-bundling.md). |
| [`workflow/for-testing/`](./workflow/for-testing/)                                                    | Implementation complete — manual QA only                                                                                                                                                                       |
| [`workflow/done/`](./workflow/done/)                                                                  | Verified shipped plans                                                                                                                                                                                         |
| [`workflow/in-progress/production-readiness/`](./workflow/in-progress/production-readiness/README.md) | Launch readiness: checklist 00–38, audits, QA batch, operator inputs, evidence, ledger                                                                                                                         |
| [`workflow/in-progress/full-app-ux-audit/`](./workflow/in-progress/full-app-ux-audit/README.md)       | Full app UX/UI + functional audit (Nov 2026): every route, module reports, prioritized findings, screenshots. Remediation in open UX PRs                                                                       |

## Product backlog (GitHub Issues)

**Source of truth:** [GitHub Issues](https://github.com/sprmke/kame-space/issues)  
**Shipped archive:** [`archive/todos/shipped/`](./archive/todos/shipped/)

See epics #101–#119 in historical [`archive/todos/BACKLOG_DRAFT.md`](./archive/todos/BACKLOG_DRAFT.md) or GitHub. Agent CLI: **`.cursor/skills/github-issues/SKILL.md`**.

## Architecture (live)

| Doc                                                                                      | Purpose                                                                                   |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| [`PROJECT.md`](./PROJECT.md)                                                             | Thin index into `architecture/`                                                           |
| [`architecture/overview.md`](./architecture/overview.md)                                 | **Start here** — full-app diagrams, stack, surfaces, auth, booking, deploy                |
| [`architecture/routing.md`](./architecture/routing.md)                                   | Routes and user flows                                                                     |
| [`architecture/data-model.md`](./architecture/data-model.md)                             | Postgres schema                                                                           |
| [`architecture/edge-functions.md`](./architecture/edge-functions.md)                     | Edge function inventory                                                                   |
| [`architecture/performance-before-after.md`](./architecture/performance-before-after.md) | **Measured** before/after for every performance change, with method                       |
| [`architecture/integrations.md`](./architecture/integrations.md)                         | Resend, Google, PDF                                                                       |
| [`architecture/validation-and-env.md`](./architecture/validation-and-env.md)             | Validation + env vars                                                                     |
| [`architecture/observability.md`](./architecture/observability.md)                       | Faults vs outcomes — Sentry errors, PostHog analytics, shared ids, scrub list             |
| [`architecture/deployment.md`](./architecture/deployment.md)                             | Deployment summary (links runbooks in archive)                                            |
| [`architecture/supabase-capacity.md`](./architecture/supabase-capacity.md)               | Pro-plan limits, measured baseline, capacity estimates, scaling triggers                  |
| [`architecture/ops-reports.md`](./architecture/ops-reports.md)                           | Weekly operations report: sources, schema, AI handoff, delivery, limits                   |
| [`architecture/agent-skill-stack.md`](./architecture/agent-skill-stack.md)               | Global skill library shared by Claude Code, Cursor, Codex and OpenCode                    |
| [`architecture/roadmap.md`](./architecture/roadmap.md)                                   | Roadmap / gaps                                                                            |
| [`architecture/ai-dashboard-assistant.md`](./architecture/ai-dashboard-assistant.md)     | AI dashboard assistant — full tool catalog, tiers, RBAC, exclusions                       |
| [`architecture/plans-feature-matrix.md`](./architecture/plans-feature-matrix.md)         | Plan/tier feature × entitlement matrix, client/server gate inventory                      |
| [`architecture/feature-availability.md`](./architecture/feature-availability.md)         | Super-admin platform feature on/off catalog, server 503 gates, UI hooks                   |
| [`architecture/pwa.md`](./architecture/pwa.md)                                           | PWA — service worker, Web Push, offline read + outbox, kill-switch                        |
| [`architecture/unsaved-changes.md`](./architecture/unsaved-changes.md)                   | Unsaved-changes guard — leave / close confirmation for every editable form                |
| [`architecture/modal-chrome.md`](./architecture/modal-chrome.md)                         | Modal chrome — canonical padding, header, close control for every dialog                  |
| [`architecture/seo.md`](./architecture/seo.md)                                           | SEO + AI search visibility — route registry, crawler snapshot, canonical, robots, sitemap |
| [`archive/operations/seo-runbook.md`](./archive/operations/seo-runbook.md)               | Monthly SEO checklist, console setup, IndexNow, what to do when indexing breaks           |
| [`architecture/contextual-help.md`](./architecture/contextual-help.md)                   | Contextual help — InfoHint, How it works panels, intro cards, copy registry               |
| [`architecture/static-analysis.md`](./architecture/static-analysis.md)                   | Fallow dead-code / dupes / health; workspace config and cleanup baselines                 |
| [`architecture/local-evidence.md`](./architecture/local-evidence.md)                     | QA screenshots/videos outside git (`.local-evidence`, migrate/rm-tracked, CI guard)       |

## Guides (live — per-route behavior)

| Doc                                                                                                          | Purpose                                                                      |
| ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| [`guides/README.md`](./guides/README.md)                                                                     | Route guides overview                                                        |
| [`guides/routes/README.md`](./guides/routes/README.md)                                                       | Route → file index                                                           |
| [`guides/testing/contract-expiry-lifecycle-manual.md`](./guides/testing/contract-expiry-lifecycle-manual.md) | Sublessee / Auth Rep contract-expiry manual E2E                              |
| [`guides/testing/smart-search-intents-manual.md`](./guides/testing/smart-search-intents-manual.md)           | Nearby / concept / literal search manual E2E                                 |
| [`guides/testing/custom-pages-module-manual.md`](./guides/testing/custom-pages-module-manual.md)             | Public Pages module + stay-guide redesign manual E2E                         |
| [`guides/testing/ai-dashboard-assistant-manual.md`](./guides/testing/ai-dashboard-assistant-manual.md)       | AI dashboard assistant manual E2E — read/actions/guardrails                  |
| [`guides/testing/parking-playwright.md`](./guides/testing/parking-playwright.md)                             | Parking Playwright harness — mocked guest/host E2E + side-by-side demo       |
| [`guides/testing/voucher-reveal-playwright.md`](./guides/testing/voucher-reveal-playwright.md)               | Voucher reveal styles — host settings + guest claim worlds (reel/wheel/flip) |
| [`guides/testing/property-team-rbac-playwright.md`](./guides/testing/property-team-rbac-playwright.md)       | Property team RBAC Playwright smoke — seeded template nav + redirects        |
| [`guides/testing/image-upload-optimization-manual.md`](./guides/testing/image-upload-optimization-manual.md) | Image/video upload optimization — functional + quality/OCR/perf gates        |

## Archive

| Folder                                         | Purpose                                                                                                                                                  |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`archive/README.md`](./archive/README.md)     | Archive index                                                                                                                                            |
| [`archive/reference/`](./archive/reference/)   | Project structure, admin walkthrough, receipt AI, Telegram, property catalog                                                                             |
| [`archive/operations/`](./archive/operations/) | Migration runbook, prod deploy, **dev/staging**, scheduled jobs, Meta inbox/review, [branch cleanup audit](./archive/operations/branch-cleanup-audit.md) |
| [`archive/planning/`](./archive/planning/)     | Booking redesign history (`NEW_FLOW*`)                                                                                                                   |
| [`archive/todos/`](./archive/todos/)           | Legacy backlog draft + shipped issue archive                                                                                                             |

## Agent tooling

| Resource                                                                      | Purpose                                                                                      |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [`.cursor/rules/README.md`](../.cursor/rules/README.md)                       | Rules + skills index                                                                         |
| [`.cursor/skills/docs-first/SKILL.md`](../.cursor/skills/docs-first/SKILL.md) | Docs-first workflow                                                                          |
| [`architecture/ai-code-review.md`](./architecture/ai-code-review.md)          | CodeRabbit AI PR review (free open-source plan), commands and limits                         |
| [`marketing/social/README.md`](../marketing/social/README.md)                 | Social creative studio (FB / IG / TikTok images + videos, Remotion), skill `social-creative` |
