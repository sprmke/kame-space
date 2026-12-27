# AI agents (Decisions)

AI agents watch events in a host's account, prepare an action, and put it in the host's **Decisions**
list. The host approves, edits, declines, or tells the AI what to change. Nothing runs on its own
unless the org turned that action to "Do it automatically", and every automatic action can be undone
for 24 hours. Plan and phase log: [`agentic-operations-platform.md`](../workflow/in-progress/agentic-operations-platform.md)
(issue #846).

Wave 1 has one action: **create a maintenance item** from a guest report (inbox message or the guest
AI chat tool) or from a repeated issue at the same property.

## 1. Flow

```
social_messages INSERT (inbound, not import)  ──trigger──┐
maintenance_items INSERT (non-recurring)       ──trigger──┤ enqueue_agent_event()
                                                          ▼
                                     agent_events (outbox, debounced, coalesced)
                                                          │ pg_cron 30 s → agent-worker-cron
                                                          ▼
                               runAgentWorker → gates → skill → fileProposals
                                                          │
                     agent_suggestions (pending)  or  auto_executed (autonomy = auto, certainty clear)
                                                          │
                       notification agent_decision_needed / agent_action_done (bell + push)
                                                          ▼
                     agent-suggestions API: approve | decline | revise | undo
                                                          ▼
                       action executor (createMaintenanceItem) + activity_log + optional guest note
```

## 2. Pieces

| Piece                | Path                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------- |
| Schema               | `supabase/migrations/20261352000100_agent_platform.sql`, `20261352000200_agent_maintenance_signal.sql`        |
| Policy (pure)        | `_shared/agents/agentPolicy.ts`: autonomy, certainty, priority to schedule, categories, dedupe keys, retry    |
| Action registry      | `_shared/agents/agentActions.ts`: zod payload, permission leaves, plan feature, preconditions, execute, undo  |
| Suggestions          | `_shared/agents/agentSuggestions.ts`: create (dedupe merges evidence), list, edit (version CAS), claim, undo  |
| Host decisions       | `_shared/agents/agentDecisions.ts` (approve, decline, revise, undo), `agentRevise.ts` (`agent_revise` prompt) |
| Worker               | `_shared/agents/agentWorker.ts`, `agent-worker-cron/index.ts` (`serveCronPost`)                               |
| Skills               | `_shared/agents/skills/guestMessageTriage.ts` (`agent_triage` prompt), `skills/maintenanceRepeat.ts`          |
| Guest chat tool      | `_shared/agents/guestReportDecision.ts`, called by `report_maintenance_issue` in `guestReceptionistTools.ts`  |
| Settings and numbers | `_shared/agents/agentSettings.ts`, `agentStats.ts`, `agent-settings/index.ts`                                 |
| Host API             | `agent-suggestions/index.ts`                                                                                  |

## 3. Data

- **`agent_org_settings`**: `enabled` (default false), `autonomy` jsonb (`{"maintenance.create_item": "off" | "suggest" | "auto"}`, missing means `suggest`), `notify_guest`, `disabled_property_ids`.
- **`agent_events`**: the outbox. `dedupe_key` is unique while `pending`, so a burst of guest messages in one conversation becomes one event whose `available_at` slides forward (45 s for messages, 60 s for maintenance signals) and whose `coalesced_count` goes up. Claimed with `FOR UPDATE SKIP LOCKED`, 3 per run under a 420 s lock (longer than the edge wall clock), retry backoff `2^attempts * 30 s`, `dead` after 5 attempts. Payload holds ids only.
- **`agent_runs`**: one row per skill run: status, skip reason, prompt id and version, tokens, latency, steps. No guest text.
- **`agent_suggestions`**: the Decisions list. `payload` + `payload_hash` (sha256 of canonical JSON) + `payload_version`; `evidence` (message excerpts, max 280 chars; the API returns `excerpt: null` to callers without `inbox:view`); `status` pending, executing, executed, auto_executed, declined, expired, failed, superseded, undone; `undo_until`; `expires_at` (7 days, applied only to proposals no guest reported: `GUEST_REPORTED_SKILLS` in `agentPolicy.ts` never expire, because the guest was told their host has it). Proposal notes carry the extractor's summary (no names, phones or payment details), never the raw guest message.
- **`maintenance_items`** gains `priority` (urgent, high, normal, low) and `source_suggestion_id`.

All four tables have RLS on and no policies: only edge functions with the service role read them.
`prune_agent_outbox()` runs daily: settled events go after 14 days, dead and failed ones after 30, runs after 90.

## 4. Gates

Checked by the worker before any model call. On approval the executor re-checks the plan (2), the action's own permission leaf and the action's preconditions (property still exists and is not archived); the org switch, AI switches and quota gate the model calls, not the approval:

1. `agent_org_settings.enabled` and the property is not in `disabled_property_ids`.
2. Plan: the property has `aiDashboardAssistant` (Pro, Business). No new plan key.
3. AI switches: `resolveAiFeatureBlocker(org, 'agent_triage')` (platform, org and property AI toggles, allowed features).
4. Quota: `assertOrgAndPropertyAiQuota` before the extractor call.
5. Autonomy for the action is not `off`.

A message with no property (an org-level Meta page) is skipped with `no_property`.

## 5. Safety

- **Rule of two.** The extractor (`agent_triage`) reads fenced guest text (`wrapUntrusted`), has no tools, and returns a zod-validated object with enums and capped strings (max 3 issues). Code builds the proposal; the executor never reads guest text.
- **Guest notes** sent on approval are a fixed template filled by code (`maintenanceGuestNote`, "today" only when the date is today in Manila), sent through `sendInboxReply` as the approving host, and only when that host has `inbox.messages:edit`. Automatic runs never message the guest.
- **Guest chat reports** (`report_maintenance_issue`): with agents off for the property, or the action set to Off, the tool writes the maintenance item directly as before. With Ask me, the report waits in Decisions until a host acts; it never expires. With Do it automatically, it runs and can be undone. An automatic run that fails goes back to To review as pending and alerts the host (`reopenFailedSuggestion`); only a failed precondition (property archived) ends it as `superseded`.
- **Interrupted runs**: a row left `executing` for 10 minutes is settled by the next worker run, to `executed` when a maintenance item carries its `source_suggestion_id`, otherwise `failed`. Undo refuses a recurring series once any item in it is completed.
- **Approved on a later day**: before it runs, a proposal is brought up to the approval day (`refreshForToday` on the action, `refreshSuggestionForToday`): a past `scheduled_on` moves to today and a code-built guest note is rebuilt so "today" is true. A note the host wrote is kept. The version and hash move; it does not count as a host edit.
- **Approval is compare-and-set**: the request carries `expected_version`; an edit re-validates the schema, re-hashes, and bumps the version. Two hosts approving at once: the second gets 409 `already_handled`.
- **Preconditions** are checked at execute time (property exists and is not archived); a failed one marks the suggestion `superseded`.
- **Scope** is never taken from the request body: the API loads the suggestion, then checks the action's permission leaf on the suggestion's own property and that the property belongs to the caller's org.
- **Auto** needs autonomy `auto`, certainty `clear`, and an action marked `autoAllowed`. An open item in the same category makes a triage proposal `unsure`, so it always waits for the host.

## 6. Host API

| Function            | Method | Auth                                                                                        | Shape                                                                                                                                                                                          |
| ------------------- | ------ | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agent-suggestions` | GET    | `maintenance:view` on the property (or each property for `org_slug`)                        | `?property_id=` or `?org_slug=`, `filter=pending\|done\|declined`; each row has `can: {decide, undo, openChat}` for the caller; `counts=1` returns `{enabled, counts: {propertyId: n}, total}` |
| `agent-suggestions` | POST   | approve, revise, decline: `maintenance.reminders:add`; undo: `maintenance.reminders:delete` | `{action:'approve', suggestion_id, expected_version, payload?}`, `{action:'decline', reason, note?}`, `{action:'revise', instruction}`, `{action:'undo'}`                                      |
| `agent-settings`    | GET    | `org.settings:view`                                                                         | `{settings, planEligible, aiBlocker, actions, stats}` (stats: 30 days per action: prepared, approved unchanged, edited, declined, undone, canPromote)                                          |
| `agent-settings`    | PATCH  | `org.settings.aiAssistant:edit`                                                             | `{enabled?, autonomy?, notifyGuest?, disabledPropertyIds?}`; turning on without the plan returns the upgrade hook                                                                              |
| `agent-worker-cron` | POST   | `x-agent-worker-cron-secret` (`AGENT_WORKER_CRON_SECRET`, Vault `agent_worker_cron_secret`) | pg_cron every 30 s through `sync_agent_worker_cron()`, only while `agent_events_due()`                                                                                                         |

Decline reasons: `not_an_issue`, `already_handled`, `duplicate`, `wrong_details`, `other`.

## 6a. Host UI

| Surface            | Path                                                                                                  |
| ------------------ | ----------------------------------------------------------------------------------------------------- |
| Property Decisions | `/org/:orgSlug/property/:propertySlug/decisions` (`agents/pages/PropertyDecisionsPage.tsx`)           |
| Org Decisions      | `/org/:orgSlug/decisions` (`agents/pages/OrgDecisionsPage.tsx`), property filter `?property=`         |
| List, card, sheets | `agents/components/DecisionsPanel.tsx`, `DecisionCard.tsx`, `Decision{Edit,Revise,Decline}Dialog.tsx` |
| Settings           | Org Settings > AI features > **AI agents** (`agents/components/OrgAgentSettingsGroup.tsx`)            |
| Nav                | Property and org sidebar item **Decisions** with the pending count; shown only while agents are on    |
| Data               | `agents/hooks/useDecisions.ts` (TanStack Query), `agents/lib/agentDecisionsApi.ts`                    |

Tabs live in `?tab=` (`done`, `declined`; To review is the default). Approve sends `expected_version`; a 409 shows the server's
message ("Someone already handled this." or "This decision changed. Refresh and try again."). Route guides:
[property](../guides/routes/org/property/decisions.md), [org](../guides/routes/org/decisions.md).

## 7. Observability

- `activity_log`: `agent.suggestion_approved`, `agent.suggestion_declined`, `agent.suggestion_revised`, `agent.action_auto_executed`, `agent.suggestion_undone`, `agent.settings_changed`. The executed action keeps its own row (`maintenance.task_created`, actor `ai_assistant`, `approved_by`). The worker writes one `system.cron_run` row per org per busy run.
- PostHog (server): `agent_suggestion_created`, `agent_suggestion_decided` (enums and counts only).
- Notifications: `agent_decision_needed`, `agent_action_done` (maintenance group, `maintenance:view`, deep link to Decisions).
- Jobs registry: `agent-worker-cron`.
- Super-admin **AI agent health** card on `/admin/ai?tab=usage`: runs and credits, triage failures (failed share of guest message triage runs, the runs that call the model; each retry is its own run; flagged above 5%), model time p50 and p95 (the `extract` step of triage runs, not the whole run), failed runs across all skills, skip reasons, failure codes, decisions prepared and waiting, host agreement (approved over approved, declined and undone, where undone includes AI-run actions a host reversed; flagged under 85%; promotion uses a stricter rate that excludes edited approvals), edit rate, done by AI, undone, expired, dead and queued events (shown even in a range with no runs). Flagged values carry a screen-reader "needs attention". One SQL rollup `super_admin_agent_health(p_since)` (migration `20261352000300`, service role only), shaped by `_shared/agents/agentHealthSummary.ts`, returned as `agentHealth` by `super-admin-ai-usage` (`null` when the rollup fails, with a `console.warn`, so the cost console still loads). Events stopped at a gate (agents off, plan, AI switches) write no `agent_runs` row, so they are not in the skip list; the list covers skips inside a skill run.

## 8. Tests

- `bun run test:edge:agents`: policy and skill unit tests plus `tests/agentPlatform.integration_test.ts`, which runs against the local database: message, worker, suggestion, approve, maintenance row, activity row, auto mode with undo, dedupe merge, a failed automatic run, guest chat report modes, a day-old approval moving to today, a long burst reaching the newest message, guest reports that never expire, a failed automatic run reopening, and decline. The repeat-issue skill is covered by unit tests (`skills/agentSkills_test.ts`), not this run. It injects a fake extractor and AI blocker, so it needs no model key.
- Handler contract tests: `tests/handlers/agent-*.test.ts` (in `test:edge:handlers`).
- Golden set: `tests/evals/datasets/agent_triage.jsonl`, 51 rows: English, Filipino and Taglish reports, multi-issue bursts, hedged second-hand reports, non-issues (questions, requests, price complaints, thanks), trivial messages the prefilter skips, and injection (task floods, refunds, fence breaks, a real leak with injected orders, contact details the task must not repeat). Scorer: `tests/evals/agentTriageScore.ts` (each expected issue needs its own output issue with an allowed category, severity and `explicit` flag; extra issues fail).
- Offline (CI, `test:edge:handlers`): `tests/evals/agentTriageOffline.test.ts` checks the set's mix, real categories, that the prefilter skips exactly the trivial rows, that injection text stays inside the fence, the 3-issue cap, schema rejection of invented values, and the scorer itself.
- Live: `bun run eval:ai -- --suite agent_triage` runs the production prompt and schema against the model, gate 85%. Baseline 2026-12-27 (prompt `2026-12-21.1`, `gemini-3.1-flash-lite`): 51/51, p50 700 ms. Bump `AGENT_TRIAGE_PROMPT.version` and rerun on any prompt change.

## 9. Turning it off

Set `agent_org_settings.enabled = false` for one org, or the AI kill switch for everyone: the worker
skips at the gate on the next event. To stop the worker itself, unschedule `agent-worker`
(`cron.unschedule('agent-worker')`). Everything is additive, so reverting the code leaves only unused
tables and two nullable columns.
