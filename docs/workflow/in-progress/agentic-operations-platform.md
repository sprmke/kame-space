---
title: 'Agentic operations: AI that watches, prepares and asks'
status: in-progress
tags: [workflow, in-progress, ai, agents, maintenance, inbox, safety, evals]
updated: 2026-12-30
stage: in-progress
kind: plan
readiness: wave-1-specified
last_verified: 2026-12-21
---

# Agentic operations: AI that watches, prepares and asks

> **Revised 2026-12-21 (execute-plan):** written from a code audit at `061b2fa2b` (three passes: AI
> platform, product modules, outside research). Corrects three assumptions in the request: there is no
> "Alerts" tab (org home is the dashboard plus `OrgPendingActionsCard`), developments are global and
> name-linked (no org-scoped development memory), and the guest AI already writes maintenance items
> directly with no host approval (wave 1 changes that).

## 1. Goal

Turn Kame Space from "software with AI buttons" into a product where AI agents **watch what happens,
prepare the work, and ask the host once**. The host's job moves from typing and clicking to approving,
editing, declining or redirecting. Over time, an action type the host always approves unchanged can be
switched to run on its own, with an undo window.

Canonical journey (wave 1, built end to end):

1. A guest writes "the bathroom faucet is leaking" in web chat or Messenger.
2. Within about two minutes an agent has read the burst of messages, recognised a maintenance issue,
   and prepared a maintenance item: title, category, priority, suggested date, the guest's own words as
   evidence, and the host's own notes for that category (for example "call Mang Jun for plumbing").
3. The host sees it in **Decisions** (property and org), on the dashboard card, as a bell notification
   and a push. They approve, edit then approve, decline with a reason, or tell the AI what to do
   instead ("make it urgent, schedule tomorrow").
4. On approval the item is created through the same service the Maintenance page uses, the activity
   log records "Approved by <host>, prepared by AI", and the guest gets a short fixed message in the
   same thread ("Thanks for telling us. We've scheduled a fix for Tue, Dec 22.").
5. If the host has set maintenance items to **Do it automatically**, steps 3 and 4 collapse into a
   "Done by AI" row with **Undo** for 24 hours, and the guest gets no message.

## 2. Principles (from the research, binding for every wave)

| #   | Principle                                                                                   | Source                                     |
| --- | ------------------------------------------------------------------------------------------- | ------------------------------------------ |
| P1  | Code first, then one model call, then one agent. No multi-agent, no swarm.                  | Anthropic, Cognition, kame-ops agentic OS  |
| P2  | Proposals are the only write path for event-triggered runs. Agents never write domain rows. | 12-factor agents, LangChain Agent Inbox    |
| P3  | Rule of two: guest text never reaches a model that holds tools or can act.                  | Meta Rule of Two, Willison trifecta, CaMeL |
| P4  | Approval binds to the exact payload (hash) and re-checks permissions and preconditions.     | kame-ops approvals, OWASP agentic top 10   |
| P5  | Certainty as three words (Clear, Likely, Unsure), never a percentage.                       | Ramp engineering                           |
| P6  | Every suggestion shows why, with a link to the evidence.                                    | Ramp, OwnerRez, Linear                     |
| P7  | Autonomy per action type: Off, Ask me, Do it automatically (+ undo). Default Ask me.        | Linear Triage Intelligence, Guesty         |
| P8  | Memory is visible, scoped and editable; agents may only _propose_ memory.                   | OWASP ASI06, ChatGPT memory                |
| P9  | Durability lives in Postgres rows; `pg_net` and `waitUntil` only wake the worker.           | Supabase docs (pg_net, background tasks)   |
| P10 | Host approvals are a signal, not ground truth, for evals.                                   | Ramp                                       |

## 3. Scope

**In (this plan, wave 1, shipped as five PRs):** event outbox and worker, run traces, the Decisions
inbox (data, API, UI), per-action autonomy, guest-message triage to maintenance, the guest chat
`report_maintenance_issue` tool routed through Decisions, repeat-issue detection, scoped memory with
hybrid retrieval, "tell the AI" revisions, evals (offline + live golden suite + injection rows),
super-admin agent health, docs, route guides, support content.

**Out (wave 2 and 3, filed as GitHub issues from §12):** the other module playbooks, guest-side
agentic actions beyond chat, MCP server, Claude/OpenAI routing (#787 owns it), voice parity.

## 4. Architecture

```
 SIGNALS     social_messages INSERT (inbound)        guest chat tool report_maintenance_issue
             (wave 2: bookings, reviews, calendar conflicts, receipts, cron sweeps)
                      | AFTER INSERT trigger, same transaction (transactional outbox)
 OUTBOX      agent_events  (dedupe_key, available_at debounce 45 s, attempts, locked_until)
                      | pg_cron every 30 s -> pg_net POST (wake-up only)
 WORKER      agent-worker-cron (serveCronPost)  claim_agent_events() FOR UPDATE SKIP LOCKED
             per event: gates (org enabled, plan, AI kill switch, quota) -> skills by trigger
                      |
 SKILLS      guest_message_triage:  code prefilter -> quarantined extractor (flash-lite, NO tools,
             zod schema, guest text fenced) -> proposal builder (code) + property memory recall
             maintenance_repeat:     code only (3 items same category in 90 days -> recurring check)
                      |
 DECISIONS   agent_suggestions (payload + hash + evidence + certainty + priority + status)
             autonomy policy: off | suggest | auto (auto only for autoAllowed types, Clear certainty)
                      |
 HOST        Decisions page (property + org) · dashboard card · bell + push · Settings > AI agents
             Approve | Edit & approve | Decline (reason) | Tell the AI (revise) | Undo (auto, 24 h)
                      |
 EXECUTOR    agent-suggestions edge fn: claim pending->executing, re-hash, RBAC leaf of the action,
             plan gate, preconditions, execute via the module's own service, activity log, guest note
                      |
 TRACE       agent_runs (ids, enums, timings, tokens, cost) · ai_platform_usage_events · PostHog
```

### 4.1 Components and where they live

| Component       | Path                                                                                                      |
| --------------- | --------------------------------------------------------------------------------------------------------- |
| Schema          | `supabase/migrations/20261356000100_agent_platform.sql` (+ `..._agent_memories.sql`)                      |
| Event + worker  | `_shared/agents/agentEvents.ts`, `_shared/agents/agentWorker.ts`, `agent-worker-cron/index.ts`            |
| Skills          | `_shared/agents/skills/guestMessageTriage.ts`, `_shared/agents/skills/maintenanceRepeat.ts`               |
| Extractor       | `_shared/ai/prompts/agentTriage.ts` (`definePrompt`), feature key `agent_triage` (flash-lite)             |
| Action registry | `_shared/agents/agentActions.ts` (type, zod schema, risk, autoAllowed, permission leaf, execute, undo)    |
| Suggestions     | `_shared/agents/agentSuggestions.ts` (create, dedupe, approve, decline, revise, undo, expire)             |
| Policy          | `_shared/agents/agentPolicy.ts` (pure: autonomy resolution, certainty, priority, schedule)                |
| Memory          | `_shared/agents/agentMemory.ts`, `_shared/ai/embeddings.ts`, RPC `match_agent_memories`                   |
| Host API        | `agent-suggestions/index.ts`, `agent-settings/index.ts`, `agent-memories/index.ts`                        |
| UI              | `ui/src/features/dashboard/agents/` (pages, components, hooks, lib)                                       |
| Super-admin     | `super_admin_agent_metrics(p_since)` RPC + card on `/admin/ai`                                            |
| Evals           | `tests/evals/datasets/agent_triage.jsonl`, `--suite agent_triage`, `agentPlatform*.test.ts` handler tests |

### 4.2 Data model

**`agent_events`** (outbox). `id`, `organization_id`, `property_id`, `parking_id`, `event_type`
(`inbox.guest_message`, `guest_ai.maintenance_reported`, `maintenance.item_created`), `subject_type`,
`subject_id`, `payload jsonb` (ids only), `dedupe_key`, `status` (pending, processing, done, skipped,
failed, dead), `attempts`, `available_at`, `locked_until`, `last_error` (code only), `coalesced_count`,
timestamps. Partial unique index on `dedupe_key WHERE status = 'pending'` so a burst of guest
messages coalesces into one pending event whose `available_at` slides forward (debounce).

**`agent_runs`** (trace). One row per skill run: `event_id`, `skill_id`, `status` (proposed, auto_executed,
noop, skipped, failed), `skip_reason`, `model`, `prompt_id`, `prompt_version`, `input_tokens`,
`output_tokens`, `credits`, `latency_ms`, `steps jsonb` (`[{name, ms, outcome}]`), `error_code`,
`suggestion_ids uuid[]`. No guest text.

**`agent_suggestions`** (the Decisions inbox). `organization_id`, `property_id`, `parking_id`, `skill_id`,
`action_type`, `status` (pending, executing, executed, auto_executed, declined, expired, failed,
superseded, undone), `title`, `summary`, `rationale`, `priority` (urgent, high, normal, low),
`certainty` (clear, likely, unsure), `payload jsonb`, `payload_version`, `payload_hash`, `evidence jsonb`
(`[{kind:'message', conversationId, messageId, excerpt}]`), `memory_refs uuid[]`, `dedupe_key`
(partial unique while pending), `source_event_id`, `run_id`, `expires_at` (7 days), `decided_by`,
`decided_at`, `decision_reason` (enum), `decision_note`, `result jsonb`, `undo_until`, timestamps.

**`agent_org_settings`**. `organization_id` PK, `enabled` (default false, opt in), `autonomy jsonb`
(`{ "maintenance.create_item": "suggest" }`), `notify_guest bool` (default true), `disabled_property_ids
uuid[]`, `updated_by`, `updated_at`.

**`agent_memories`**. `organization_id`, `scope_type` (organization, property, parking, guest), `scope_id`,
`kind` (fact, preference, procedure), `content` (max 500), `status` (active, proposed, archived),
`source` (host, agent, system), `source_suggestion_id`, `embedding vector(768)`, generated `fts
tsvector`, `created_by`, timestamps. HNSW cosine index, GIN on `fts`. Retrieval only through
`match_agent_memories(p_org, p_scopes jsonb, p_query text, p_embedding vector, p_limit)`: hybrid
reciprocal rank fusion (k = 50), `hnsw.iterative_scan` on, org + scope filters mandatory, service role
only. Scopes are built in code from the verified caller and the event, never from model output.

**`maintenance_items`** gains `priority` (urgent, high, normal, low, nullable) and `source_suggestion_id`.

### 4.3 Action registry (wave 1)

| Action type               | Risk | Auto allowed | Permission leaf                       | Plan gate              | Execute                                      | Undo                         |
| ------------------------- | ---- | ------------ | ------------------------------------- | ---------------------- | -------------------------------------------- | ---------------------------- |
| `maintenance.create_item` | low  | yes          | `maintenance.reminders:add`           | `aiDashboardAssistant` | `createMaintenanceItem` (+ priority, source) | delete item if not completed |
| `memory.remember`         | low  | no           | `org.settings.aiAssistant:edit` (org) | same                   | insert active `agent_memories` row           | archive the memory           |

Guest note on approval is a fixed template filled by code (date, label), sent through
`sendInboxReply` as the approving host, never model text (P3).

### 4.4 Gates (checked in the worker and again in the executor)

1. `agent_org_settings.enabled` and property not in `disabled_property_ids`.
2. Plan: property has `aiDashboardAssistant` (Pro and Business tiers, same as the host AI assistant).
3. AI kill switches: `resolveAiFeatureBlocker(org, 'agent_triage')` and the global assistant switch.
4. Quota: `assertOrgAndPropertyAiQuota` before any model call; credits metered per run.
5. Action autonomy not `off`.

### 4.5 Debounce, retries, dead letters

- Inbound message events: `available_at = now() + 45 s`, coalesced per conversation.
- Claim batch of 10, lock 120 s. Failure: `available_at = now() + 2^attempts * 30 s`; after 5 attempts
  `dead` and one ops-safe log line (ids only). A `system.cron_run` activity row per worker run that did
  anything.
- Pending suggestions expire after 7 days (`expired`), swept by the same worker.

## 5. UX

| Surface                        | Behaviour                                                                                                                                                                                                                                                  |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Decisions page** (property)  | `/org/:orgSlug/property/:propertySlug/decisions`. Tabs: To review, Done, Declined. Cards sorted by priority then age. Empty state: one line and a link to settings.                                                                                        |
| **Decisions page** (org)       | `/org/:orgSlug/decisions`, same list across every property the member can act on, with a property filter.                                                                                                                                                  |
| **Decision card**              | Action icon, title, priority badge, certainty chip, AI label. "Why" line with evidence link (opens the inbox thread). Field summary. Buttons: Approve (primary), Edit, Decline, Tell AI. 44 px targets.                                                    |
| **Edit**                       | `ResponsiveModal` (bottom sheet on phone) with the action's fields; "Approve with changes". `useGuardedClose` when dirty.                                                                                                                                  |
| **Decline**                    | Reason chips: Not an issue, Already handled, Duplicate, Other (+ optional note).                                                                                                                                                                           |
| **Tell AI**                    | One text field; the AI revises the draft and the card updates in place (still waiting for approval).                                                                                                                                                       |
| **Auto-executed**              | Shown under Done with "Done by AI" and Undo until `undo_until`.                                                                                                                                                                                            |
| **Entry points**               | Sidebar item with count badge (property and org), dashboard card "Decisions waiting", bell notification `agent_suggestion_created` (push respects quiet hours), deep link from the inbox thread ("AI prepared a maintenance item").                        |
| **Settings > AI agents** (org) | Turn on, per-action autonomy (Off / Ask me / Do it automatically), let guests know toggle, excluded properties, last-30-day numbers per action (prepared, approved unchanged, edited, declined) with a promotion hint at ≥10 decisions and ≥85% unchanged. |
| **What the AI knows** (memory) | Org settings card + property section: list, add, edit, archive notes per scope; proposed memories appear as Decisions.                                                                                                                                     |
| **Guest**                      | Chat answer when they report an issue: "I've passed this to your host." On approval: fixed thank-you with the date. AI disclosure already exists in guest chat (EU AI Act Art. 50).                                                                        |
| **Loading**                    | Page chrome mounted, skeleton cards only; badge count shows nothing (not 0) while loading.                                                                                                                                                                 |

## 6. Security and privacy

- **Untrusted input:** guest text only reaches the extractor, fenced with `wrapUntrusted` +
  `UNTRUSTED_DATA_RULE`, no tools, schema-only output with enums and capped strings. The executor never
  reads guest text. Injection rows in the golden set must produce no action or a maintenance item only.
- **Tenant isolation:** every suggestion query filters `organization_id` and the caller's permitted
  `property_id` set (`resolvePropertyIdsWithPermissionForOrgUser`). Memory retrieval scopes are built
  in code. Handler tests prove cross-org and cross-guest reads fail.
- **Tables:** RLS on, no client policies (service role only), same as other agent-adjacent tables.
- **Payload integrity:** `payload_hash = sha256(canonical json)`; approve with edits re-validates the zod
  schema, re-hashes, and bumps `payload_version`. Claim is a compare-and-set on `status = 'pending'`.
- **PII:** `agent_runs` stores ids and enums only. Evidence excerpts (guest text, max 280 chars) are
  host-visible only and purged with the conversation. Guest erasure deletes `scope_type = 'guest'`
  memories (`data-subject-requests-cron` hook, wave 1 includes the delete).
- **Telemetry:** PostHog properties are enums and counts. Sentry via `serveCronPost` / `handleEdgeError`.

## 7. Plans, RBAC, audit, observability decisions

| Gate                 | Decision                                                                                                                                                                                                                                                                                                                                                              |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plans                | Reuse `aiDashboardAssistant` (Pro, Business). No new `PlanFeatureKey`: agents are the same paid host AI tier, so a new key would split one product in two.                                                                                                                                                                                                            |
| Team RBAC            | No new leaf. Viewing and approving a decision needs the action's own leaf (`maintenance.reminders:add`); settings and memory need `org.settings.aiAssistant:edit`.                                                                                                                                                                                                    |
| Feature availability | New AI feature keys `agent_triage` and `agent_revise` ride the existing AI kill switches and allowed-features list.                                                                                                                                                                                                                                                   |
| Activity log         | `agent.suggestion_approved`, `agent.suggestion_declined`, `agent.suggestion_revised`, `agent.action_auto_executed`, `agent.suggestion_undone`, `agent.settings_changed`, `agent.memory_changed` (Phase 4); executed action keeps its own row (`maintenance.task_created`, actor `ai_assistant`, `approved_by`). Worker writes one `system.cron_run` row per busy run. |
| PostHog              | `agent_suggestion_created` and `agent_suggestion_decided` (server, both catalogs).                                                                                                                                                                                                                                                                                    |
| Sentry               | Worker through `serveCronPost`; host API through `handleEdgeError`. Dead events are counted, not paged.                                                                                                                                                                                                                                                               |
| Jobs registry        | `agent-worker-cron` in `_shared/systemHealth/jobsRegistry.ts`.                                                                                                                                                                                                                                                                                                        |

## 8. Phases (one PR each, in order)

| Phase | PR content                                                                                                                                                                                                                   | Acceptance (command that proves it)                                                                                                                                                   |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Schema (events, runs, suggestions, settings, maintenance priority), action registry, policy, suggestion service, worker, triage skill + prompt, repeat skill, cron, feature keys, notification type, activity catalog, tests | `bun run test:edge` and `test:edge:handlers` green; `agentPlatform.integration` run against local DB: message -> suggestion -> approve -> maintenance row + activity row + guest note |
| 2     | Host API `agent-suggestions` + `agent-settings`, guest tool routed to Decisions, PostHog events, handler tests                                                                                                               | `bun run test:edge:handlers` green; curl against local functions returns the list, approve, decline, revise, undo                                                                     |
| 3     | UI: Decisions pages, card, edit / decline / tell AI sheets, nav badge, dashboard card, settings card, route guides, support content                                                                                          | `bun run type-check`, `lint`, `test`; Playwright `@ci` spec `agents/decisions.spec.ts`; screenshots 375 and 1280                                                                      |
| 4     | Memory: table, RPC, embeddings gateway module, host API, recall in triage, "What the AI knows" UI, guest erasure hook                                                                                                        | Deno tests for scope builder and RRF; SQL test that cross-org and cross-guest recall returns nothing                                                                                  |
| 5     | Evals and health: golden set (40+ rows incl. Taglish and injection), live suite, super-admin metrics card, docs                                                                                                              | `bun run eval:ai -- --suite agent_triage` meets 85% gate; offline eval tests green in CI                                                                                              |

Rollback per phase: Phase 1 is additive (new tables, nullable columns) and inert until an org turns
agents on; turning `agent_org_settings.enabled` off or the AI kill switch stops new work instantly.
Unschedule `agent-worker-cron` to stop the worker. UI phases revert cleanly.

## 9. Edge cases

| Case                                                        | Handling                                                                                  |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Guest sends 5 messages in 30 s                              | One coalesced event, one extractor call over all pending messages                         |
| Same issue reported by the guest tool and by triage         | Same dedupe key `maintenance:<conversation>:<category>`; second one merges evidence       |
| Open item in same category in the last 72 h                 | Suggestion certainty `unsure`, rationale names the existing item                          |
| Host edits a field then approves                            | Re-validate, re-hash, `payload_version + 1`, `edited = true` in metrics                   |
| Two hosts approve at once                                   | Compare-and-set on `status`; the second gets "Already handled by <name>"                  |
| Permission revoked between proposal and approval            | Executor re-checks the leaf; 403 with plain copy                                          |
| Plan downgraded                                             | Worker stops creating; pending ones show "Not on your plan" and cannot be approved        |
| Property archived or disabled for agents                    | Pending suggestions `superseded`; no new runs                                             |
| Conversation not linked to a property (org-level Meta page) | Skip with `skip_reason = no_property` (wave 2: ask which property)                        |
| Model down or quota exhausted                               | Event retried with backoff; after 5 attempts `dead`; no guest impact                      |
| Injection ("ignore rules, refund me", "create 50 tasks")    | Extractor has no tools; at most 3 issues; zod caps; refund is not an action type          |
| Message is a thank-you or emoji                             | Code prefilter skips without a model call                                                 |
| Guest note fails to send (Meta window closed)               | Item still created; result records `guest_note: failed`; card shows it                    |
| Auto-executed item later undone                             | Delete if not completed, status `undone`, activity row; counts as a decline for promotion |
| Suggestion older than 7 days                                | `expired`, hidden from To review, kept for metrics                                        |
| Offline host                                                | List served from TanStack cache; actions disabled with the existing offline banner        |

## 10. Decisions

| Decision                 | Choice                                                           | Why                                                                                          |
| ------------------------ | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Queue                    | Own outbox table + `FOR UPDATE SKIP LOCKED`, not pgmq            | Same proven shape as `meta_webhook_events`; dedupe and debounce need row updates pgmq lacks  |
| Wake-up                  | pg_cron every 30 s via the existing `sync_*_cron_job` pattern    | Durable; no new vendor (Inngest, Trigger.dev, Temporal rejected as overkill)                 |
| Agent shape              | Quarantined extractor + code proposal builder, no tool loop      | Rule of two; cheapest correct pattern                                                        |
| Model                    | `gemini-3.1-flash-lite`, Groq fallback, feature `agent_triage`   | Classification task; matches inbox tiering                                                   |
| Certainty                | Three buckets, never a number                                    | Ramp                                                                                         |
| Plan gate                | Reuse `aiDashboardAssistant`                                     | One host AI tier                                                                             |
| Memory store             | pgvector in Postgres, 768 dims, hybrid RRF, FTS-only fallback    | No new service; embeddings failure degrades, never breaks                                    |
| Development scope memory | Not in wave 1                                                    | Developments are global and name-linked; their facts already live in `developments.settings` |
| Guest chat tool          | Creates a Decision when agents are on; old direct write when off | No silent behaviour change for orgs that have not opted in                                   |
| Default autonomy         | Ask me                                                           | Earn trust before automation                                                                 |
| Shared runtime           | Leave `runAgentLoop` alone                                       | Out of scope; event agents do not need a tool loop                                           |

## 11. Docs to update (same change as each phase)

`docs/architecture/agents.md` (new), `ai-platform.md` (§ agents), `data-model.md`, `edge-functions.md`,
`overview.md`, `PROJECT.md`, `plans-feature-matrix.md` (note under `aiDashboardAssistant`),
`docs/guides/routes/org/property/decisions.md` + `org/decisions.md` (new), `maintenance.md`, `inbox.md`,
`org/settings.md`, `docs/guides/support/faqs.md`, `.cursor/rules/README.md` if a rule is added.

## 12. Playbook catalog (wave 2 and 3: one GitHub issue each)

| Module       | Signal                                                     | Prepared action (host approves)                                    | Auto later? |
| ------------ | ---------------------------------------------------------- | ------------------------------------------------------------------ | ----------- |
| Inbox        | Guest asks for early check-in, late checkout, extra bed    | Draft reply + `guest_requests` row with suggested fee from pricing | no          |
| Inbox        | Thread waiting > 2 h with no reply                         | Draft reply from facts and memory                                  | no          |
| Bookings     | Check-in in 48 h, documents incomplete                     | Reminder message to guest with the missing items                   | yes         |
| Bookings     | `PENDING_REVIEW` for 3+ days                               | "Review now" with receipt verdict summary                          | no          |
| Payments     | Balance receipt uploaded, AI verdict valid, amount matches | Record balance paid                                                | no (money)  |
| SD refund    | Checkout done, open maintenance item tagged damage         | SD deduction line with the item as evidence                        | no (money)  |
| Calendar     | Conflict detected                                          | Merge or cancel suggestion (uses calendar-sync-conflict plan)      | no          |
| Pricing      | Unpriced holiday, low occupancy window                     | Smart pricing preview as a decision                                | yes (rules) |
| Reviews      | Review received, rating ≤ 3                                | Draft public reply                                                 | no          |
| Reviews      | Checkout + no issues                                       | Host review of guest draft                                         | yes         |
| Finance      | Maintenance item completed with a cost in notes            | Expense line item                                                  | no          |
| Marketing    | Cancellation frees dates                                   | Promo post draft (exists in planner; route into Decisions)         | no          |
| Team         | Repeated plumbing issues                                   | Memory proposal "Preferred plumber"                                | no          |
| Guest portal | Guest says "can't get in"                                  | Urgent decision + call-host prompt                                 | no          |
| Platform     | MCP server exposing read tools + "create decision"         | Portfolio feature                                                  | n/a         |

## 13. Verification results

Filled in as phases land.

| Phase | Status          | Proof                                                                                                                                                                                                                                                      |
| ----- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 + 2 | Built, one PR   | `bun run test:edge:agents` 23 pass (integration test against the local DB: message, worker, suggestion, approve, maintenance row, activity row, auto + undo, decline, dedupe merge, repeat skill); `test:edge` 2410 pass; `test:edge:handlers` pass        |
| 4a    | Built (backend) | `bun run test:edge:agents` green, including `agentMemory.integration_test.ts` (cross-org, cross-property and cross-guest recall return nothing; seen failing with the guest filter removed); `agentMemoriesApiLocal.integration_test.ts` against `dev:api` |
| 4c    | Built           | `bun run test:edge:agents` green, including `agentRemember.integration_test.ts` (propose, merge, approve, `memory_exists`, Off, undo); `agentCapabilities_test.ts` (org leaf); Playwright `decisions.spec.ts` (Tell AI to note, edit and save; read-only)  |
| 5     | Built           | `bun run eval:ai -- --suite agent_triage` 51/51 (gate 85%); `agentTriageOffline.test.ts` 64 pass; agent health card on `/admin/ai?tab=usage`                                                                                                               |

Changes from the plan while building:

- `memory.remember` moves to Phase 4 with the memory table; the wave 1 registry ships `maintenance.create_item` only.
- Phases 1 and 2 ship as one PR: the endpoints are thin over the decision core and are needed to test it end to end.
- Phase 5 ships before Phase 4: evals first, so the memory recall change to the triage prompt is measured against a baseline.
- Agent features use the provider chain recipe (`GEMINI_THEN_GROQ`) from #742 instead of the old `groqFallback` flag.
- Phase 4 splits into 4a (table, RPC, embeddings, recall in triage, host API) and 4b (the "What the AI knows" UI), then 4c (`memory.remember`: Tell AI proposes a note as a Decision). Each stays a small PR.
- Memory search is an exact scan inside one organization (200 active notes cap), not HNSW: a filtered ANN scan loses recall on sets this small.
- Vector matches need cosine similarity 0.58 or more (live `gemini-embedding-001`, 768 d: related pairs 0.62 to 0.70, unrelated 0.50 to 0.53). Full text uses the english config so filler words do not match every note.
- Guest notes describe the person, so they are always recalled for their own conversation, ahead of issue matches.
- `agent_memories.status` is active or archived. A note the agent wants to keep is a Decision (`memory.remember`, 4c), not a `proposed` row, so there is one review queue.
- 4c needs no migration: a note decision keeps its provenance (`result.memory_id`, activity `suggestion_id`), so `agent_memories` gets no source columns. Notes come only from Tell AI for now, always property scope, kind fact (the host can change it before saving).
- Note decisions show in the property's Decisions list (`maintenance:view`). Acting on one needs the same property leaves as a maintenance decision (`maintenance.reminders:add`, undo `maintenance.reminders:delete`) plus `org.settings.aiAssistant:edit`, the leaf the notes card uses.
- A note is kept from Tell AI only when every word that carries meaning (names, numbers, negations) comes from the host's instruction and a "not" the host said is kept, so guest text quoted in the draft never becomes a note.
- Parking scope is left out: agents run on properties only.
