---
stage: in-progress
title: 'Launch QA campaign: live dashboard'
status: active
tags: [qa, production-readiness, security, performance, a11y, ux, agents]
updated: 2026-12-20
kind: reference
---

# Launch QA campaign — live dashboard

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

| ID  | Title | Lane | Provider | Status | Dispatch | Findings filed |
| --- | ----- | ---- | -------- | ------ | -------- | -------------- |

(rows added as each workstream is dispatched)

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
