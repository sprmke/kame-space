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
social_messages INSERT (inbound, not history) ──trigger──┐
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

| Piece                | Path                                                                                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schema               | `supabase/migrations/20261356000100_agent_platform.sql`, `20261356000200_agent_maintenance_signal.sql`                                            |
| Policy (pure)        | `_shared/agents/agentPolicy.ts`: autonomy, certainty, priority to schedule, categories, dedupe keys, retry                                        |
| Action registry      | `_shared/agents/agentActions.ts`: zod payload, permission leaves, plan feature, preconditions, execute, undo                                      |
| Suggestions          | `_shared/agents/agentSuggestions.ts`: create (dedupe merges evidence), list, edit (version CAS), claim, undo                                      |
| Host decisions       | `_shared/agents/agentDecisions.ts` (approve, decline, revise, undo), `agentRevise.ts` (`agent_revise` prompt)                                     |
| Worker               | `_shared/agents/agentWorker.ts`, `agent-worker-cron/index.ts` (`serveCronPost`)                                                                   |
| Skills               | `_shared/agents/skills/guestMessageTriage.ts` (`agent_triage` prompt), `skills/maintenanceRepeat.ts`                                              |
| Guest chat tool      | `_shared/agents/guestReportDecision.ts`, called by `report_maintenance_issue` in `guestReceptionistTools.ts`                                      |
| Settings and numbers | `_shared/agents/agentSettings.ts`, `agentStats.ts`, `agent-settings/index.ts`                                                                     |
| Host API             | `agent-suggestions/index.ts`, `agent-memories/index.ts`                                                                                           |
| Memory               | `_shared/agents/agentMemory.ts`, `_shared/ai/embeddings.ts`, `20261356000400_agent_memories.sql`, `20261356000410_agent_memories_kind_filter.sql` |

## 3. Data

- **`agent_org_settings`**: `enabled` (default false), `autonomy` jsonb (`{"maintenance.create_item": "off" | "suggest" | "auto"}`, missing means `suggest`), `notify_guest`, `disabled_property_ids`.
- **`agent_events`**: the outbox. `dedupe_key` is unique while `pending`, so a burst of guest messages in one conversation becomes one event whose `available_at` slides forward (45 s for messages, 60 s for maintenance signals, never past 2 minutes after the first one) and whose `coalesced_count` goes up. Claimed with `FOR UPDATE SKIP LOCKED`, 3 per run under a 420 s lock (longer than the edge wall clock), retry backoff `2^attempts * 30 s`, `dead` after 5 attempts, counted on failures and also at claim time, so a run that dies mid-flight cannot be reclaimed forever. Payload holds ids only.
- **`agent_runs`**: one row per skill run: status, skip reason, prompt id and version, tokens, latency, steps. No guest text.
- **`agent_suggestions`**: the Decisions list. `payload` + `payload_hash` (sha256 of canonical JSON) + `payload_version`; `evidence` (message excerpts, max 280 chars, or 1,500 for a guest chat report; the API returns `excerpt: null` to callers without `inbox:view`); `status` pending, executing, executed, auto_executed, declined, expired, failed, superseded, undone; `undo_until`; `expires_at` (7 days, applied only to proposals no guest reported: `GUEST_REPORTED_SKILLS` in `agentPolicy.ts` never expire, because the guest was told their host has it). New evidence on a pending proposal moves `payload_version` (compare-and-set, retried when two reports arrive together), so an approval of the card as it looked before is refused; a row keeps up to 100 entries. The title and notes of anything a guest reported are built in code from closed lists (`guestFacts.ts`: thing, area, urgency; "Faucet issue in the bathroom reported by a guest"), because everyone with `maintenance:view` reads them. The guest's words stay in `evidence` and the triage model's summary in `summary`; the API returns both only to callers with `inbox:view`, and the alert leaves the summary out.
- **`maintenance_items`** gains `priority` (urgent, high, normal, low) and `source_suggestion_id`.
- **`agent_memories`**: host notes for the AI (section 5a). `scope_type` organization, property or guest (`property_id`, `conversation_id`), `kind` fact, preference or procedure, `content` 3 to 500 characters (code points, so the API and `char_length` agree on emoji), `status` active or archived, `embedding vector(768)`, generated `fts` (english config).

All of these tables have RLS on and no policies: only edge functions with the service role read them.
`prune_agent_outbox()` runs daily: settled events go after 14 days, dead and failed ones after 30, runs after 90.

## 4. Gates

Checked by the worker before any model call. On approval the executor re-checks the plan (2), the action's own permission leaf and the action's preconditions (property still exists and is not archived); the org switch, AI switches and quota gate the model calls, not the approval:

1. `agent_org_settings.enabled` and the property is not in `disabled_property_ids`.
2. Plan: the property has `aiDashboardAssistant` (Pro, Business). No new plan key.
3. AI switches: `resolveAiFeatureBlocker(org, 'agent_triage')` (platform, org and property AI toggles, allowed features).
4. Quota: `assertOrgAndPropertyAiQuota` before the extractor call.
5. Autonomy for the action is not `off`. Triage checks this before the recall and the model, so Off costs nothing; the event is done and its cursor still moves.

A message with no property (an org-level Meta page) is skipped with `no_property`.

## 5. Safety

- **Rule of two.** The extractor (`agent_triage`) reads fenced guest text (`wrapUntrusted`), has no tools, and returns a zod-validated object with enums and capped strings (max 3 issues). Code builds the proposal; the executor never reads guest text.
- **Guest notes** sent on approval are a fixed template filled by code (`maintenanceGuestNote`, "today" only when the date is today in Manila), sent through `sendInboxReply` as the approving host, and only when that host has `inbox.messages:edit`. Automatic runs never message the guest.
- **Guest chat reports** (`report_maintenance_issue`): with agents off for the property, or the action set to Off, the tool writes the maintenance item directly as before. With Ask me, the report waits in Decisions until a host acts; it never expires. With Do it automatically, it runs and can be undone. When no decision could be stored, the tool falls back to writing the maintenance item directly, so a report is never lost. An automatic run that fails goes back to To review as pending and alerts the host (`reopenFailedSuggestion`); only a failed precondition (property archived) ends it as `superseded`.
- **Interrupted runs**: a row left `executing` for 10 minutes is settled by the next worker run, to `executed` when a maintenance item carries its `source_suggestion_id`, otherwise `failed`. Undo refuses a recurring series once any item in it is completed.
- **Online only**: decisions, agent settings and notes use `onlineOnly` (`ui/src/lib/pwa/onlineOnly.ts`), so a write made offline fails at once and is never replayed on reconnect; their controls are off while offline.
- **An approval runs only what the host saw**: approve sends `shown` (`scheduled_on` and the `guest_note` on screen, null when none is sent; required for maintenance items). The server works out what would run today (`payloadToRun`, `approvalShown`) and compares before it saves anything; a difference is 409 `changed`, a newer version is 409 `stale`, and the list reloads with "This changed. Look again."
- **Approved on a later day**: before it runs, a proposal is brought up to the approval day (`refreshForToday` on the action, `refreshSuggestionForToday`; the list shows pending drafts the same way, and the guest text lives in `guestNote.ts`, mirrored in the UI and kept equal by `guestNote.test.ts`): a past `scheduled_on` moves to today and a code-built guest note is rebuilt so "today" is true. A note the host wrote is kept. The version and hash move; it does not count as a host edit.
- **Approval is compare-and-set**: the request carries `expected_version`; an edit re-validates the schema, re-hashes, and bumps the version. Two hosts approving at once: the second gets 409 `already_handled`.
- **Preconditions** are checked at execute time (property exists and is not archived); a failed one marks the suggestion `superseded`.
- **Scope** is never taken from the request body: the API loads the suggestion, then checks the action's permission leaf on the suggestion's own property and that the property belongs to the caller's org.
- **Auto** needs autonomy `auto`, certainty `clear`, and an action marked `autoAllowed`. An open item in the same category makes a triage proposal `unsure`, so it always waits for the host.
- **One report, one task**: the chat tool and triage can both see the same report. Each piece of evidence keeps closed-list facts (`subject`: category, thing, area) and `createSuggestion` compares a new report with the chat's own decisions (`findSameReport`, `compareReports`). The same problem joins the decision that exists, waiting or done, while its task is open; two reports filed at the same moment fold into the older one. When the words do not say (another category, nothing named), it joins a waiting card, but next to a finished one it becomes a card that asks first, also under Auto. Two different named things, or two problems from one triage run, stay apart.
- **A worse report**: joining a waiting card takes the more urgent priority and the earlier date and alerts again ("More urgent: ..."). A finished decision keeps what the host approved; the host only gets the alert.
- **History is not news**: rows written by the Meta import and reconcile (`social_messages.source`) never enqueue an event and triage never reads them. A message Kame Space only learns of through reconcile is therefore not triaged.

## 5a. Memory (what the AI knows)

Hosts keep short notes for the AI ("Our plumber is Mang Jun, call him first for leaks"). When an
agent prepares a maintenance item, it looks up the notes that fit the issue and adds them to the
item's notes as "From your notes: ...", lists their ids in `memory_refs`, and says so in the
"why" line. Notes are host-written, so they are trusted data; they are never sent to the extractor
as instructions.

- **Scopes.** A note belongs to the whole organization, one property, or one guest conversation.
  Recall scopes come from the event (`buildRecallScope`: its organization, its property, its own
  conversation), never from model output. `match_agent_memories` (service role only) filters on
  them in SQL: another organization, another property or another guest's conversation returns
  nothing.
- **Ranking.** Hybrid: a full-text rank (any query word, stemmed once with the english config) and a vector rank
  (Gemini `gemini-embedding-001`, 768 dimensions, cosine similarity at least 0.58), fused by
  reciprocal rank fusion (k = 50); a note matched by neither is left out. Guest notes describe
  the person, not the issue, so `match_agent_memories` returns the guest's own notes first when
  asked for a conversation. Maintenance proposals ask without one: decisions are visible to
  members without inbox access, so guest notes never reach `payload.notes`. The worker asks
  only for facts and how-tos (`p_kinds`, applied before the limit, so preferences never take a
  slot) and keeps the top 3.
  The recall query is the issue's category, title and location.
  Measured on the live model: related note and issue pairs scored 0.62 to 0.70, unrelated pairs
  0.50 to 0.53.
- **No ANN index.** Search is an exact scan inside one organization's notes, capped at 200
  active notes per organization; a filtered HNSW scan would lose recall on sets this small. The
  cap is checked before the insert without a lock, so two saves at once can pass it by one; it
  bounds scan size, not billing, so that is accepted.
- **Degrades, never breaks.** An embedding failure (or no key) stores the note without a vector
  and recalls on full text only (`ai.embedding.failed` log line with ids and a fixed code such as `http_429`, never the provider's message). An org whose AI is
  switched off (platform or org switch for `agent_triage`) gets no embedding call at all. A database error
  during recall fails the run like any other step, and the event retries with backoff.
- **Embeddings** go through the gateway (`_shared/ai/embeddings.ts`, `geminiRequest`), are
  normalised to unit length, and are not metered (a fraction of a credit, inside work that is).
- **Erasure.** A guest note references its conversation `ON DELETE CASCADE`, so deleting the
  conversation (the guest erasure runbook) deletes the note. Archived notes stay until then.
- **Permissions.** Reading needs `org.settings:view`; property notes only for properties where the
  caller has `maintenance:view`, guest notes only where they have `inbox:view`. Adding, editing and
  archiving need `org.settings.aiAssistant:edit` (and `inbox:view` on the property for a guest note);
  property and guest notes also need `maintenance:view` on that property. Org-wide notes reach
  decisions on every property, so whoever holds `org.settings.aiAssistant:edit` steers those;
  platform admins act on every property of the org; adding needs a property on Pro or
  Business (`aiDashboardAssistant`).
- **Notes from Tell AI (`memory.remember`).** When a host's Tell AI instruction states a lasting
  fact about the property ("call Mang Jun, he's our plumber"), the revise call also returns
  `remember` (prompt `agent_revise` `2026-12-27.2`, taken from the instruction only) and
  `proposeRememberedNote` files it as its own pending decision (skill `host_instruction`, property
  scope, kind fact). The draft can quote the guest, so `rememberFromInstruction` keeps the note only when every word that carries meaning (names, numbers, negations such as "not") comes from what the host typed, and drops it when the host said "not" and the note does not, so a guest's code, name or detail never rides along and the meaning never flips. It is strict on purpose: any "not" in the instruction that the note drops, even an unrelated one ("No rush, Mang Jun is our plumber"), means no note is offered, and it does not catch reordered words; the host still saves every note. Activity rows for note decisions log the label `an AI note`, never the text. It is skipped when the host could not save it
  (`maintenance.reminders:add` on the property plus `org.settings.aiAssistant:edit`), agents are
  off for the property, the org set **Notes from what you tell the AI** to Off, or the property
  or the whole organization already has that note (same text, ignoring case and spaces); the same
  text merges into one pending decision. The note proposal runs after the revision is saved and
  logged, and is best effort: if it fails, the revision still stands and no note is offered.
  The action never runs alone (`autoAllowed: false`). Approving creates the active note
  (`result.memory_id`, an `agent.memory_changed` row with `via: agent` and `suggestion_id`), a
  second decision for the same text is closed as `memory_exists`, and Undo archives the note and
  logs `agent.memory_changed` with `change: archived`. At 200 active notes approval answers 409
  `memory_limit` ("You can keep up to 200 notes. Remove one in Settings first.") and the decision
  stays pending (the action's `hold` check runs before the row is claimed, and `holdOnError` puts the row back to pending when a race fills the list during the save), so the host can remove
  a note and approve again. A decision that is no longer pending answers `already_handled` before
  the 200-note check. An open edit keeps the version it was opened from, so it cannot overwrite another host's
  change. When a failed approve had already saved this host's own text, the 409 carries
  `details.payloadVersion` and the next save uses that version. Provenance lives on the decision, not on
  `agent_memories`. A note decision stuck in `executing` (a crash between the write and the
  status update) is settled as failed by `settleStuckExecutions`; the note itself stays.

## 6. Host API

| Function            | Method | Auth                                                                                                                                                                                           | Shape                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `agent-suggestions` | GET    | `maintenance:view` on the property (or each property for `org_slug`)                                                                                                                           | `?property_id=` or `?org_slug=`, `filter=pending\|done\|declined`, `cursor=`; returns `{decisions, nextCursor}`, 50 per page, sorted and filtered in SQL (To review: priority then oldest; other tabs: newest change first); with `org_slug`, `property_id` narrows to one property; each row has `can: {decide, undo, openChat, messageGuest}` for the caller; `counts=1` returns `{enabled, counts: {propertyId: n}, total}` |
| `agent-suggestions` | POST   | approve, revise, decline: `maintenance.reminders:add`; undo: `maintenance.reminders:delete`. Note decisions: the same property leaves plus `org.settings.aiAssistant:edit`; revise returns 400 | `{action:'approve', suggestion_id, expected_version, shown, payload?}`, `{action:'decline', reason, note?}`, `{action:'revise', instruction}` (the row adds `noteProposed`), `{action:'undo'}`                                                                                                                                                                                                                                 |
| `agent-settings`    | GET    | `org.settings:view`                                                                                                                                                                            | `{settings, planEligible, aiBlocker, actions, stats}` (stats: 30 days per action: prepared, approved unchanged, edited, declined, undone, canPromote)                                                                                                                                                                                                                                                                          |
| `agent-settings`    | PATCH  | `org.settings.aiAssistant:edit`                                                                                                                                                                | `{expectedUpdatedAt, enabled?, autonomy?, notifyGuest?, disabledPropertyIds?}`: only what changed, plus the `updatedAt` on screen (409 `stale` when it is not the latest); turning on without the plan returns the upgrade hook                                                                                                                                                                                                |
| `agent-memories`    | GET    | `org.settings:view` (property notes need `maintenance:view`, guest notes `inbox:view`, on their property)                                                                                      | `{memories: [{id, scope, propertyId, conversationId, kind, content, createdAt, updatedAt}], atLimit, limit, canEdit, editablePropertyIds}` (`atLimit` counts every active note in the org, guest notes the caller cannot see included, without revealing how many; `editablePropertyIds` are the properties the caller may write notes for, so the UI hides Edit and Remove elsewhere)                                         |
| `agent-memories`    | POST   | `org.settings.aiAssistant:edit`                                                                                                                                                                | `{scope, propertyId?, conversationId?, kind, content}`; 400 for an unknown property or conversation, 403 without `maintenance:view` on the note's property, 409 at 200 notes, upgrade hook without the plan                                                                                                                                                                                                                    |
| `agent-memories`    | PATCH  | `org.settings.aiAssistant:edit`                                                                                                                                                                | `?id=` with `{content?, kind?}` (400 when both are missing); a new text is embedded again; 404 for a property note the caller cannot see, 403 for a guest note without `maintenance:view` on its property                                                                                                                                                                                                                      |
| `agent-memories`    | DELETE | `org.settings.aiAssistant:edit`                                                                                                                                                                | `?id=`: archives the note; same 404 and 403 as PATCH                                                                                                                                                                                                                                                                                                                                                                           |
| `agent-worker-cron` | POST   | `x-agent-worker-cron-secret` (`AGENT_WORKER_CRON_SECRET`, Vault `agent_worker_cron_secret`)                                                                                                    | pg_cron every 30 s through `sync_agent_worker_cron()`, only while `agent_events_due()`                                                                                                                                                                                                                                                                                                                                         |

Decline reasons: `not_an_issue`, `already_handled`, `duplicate`, `wrong_details`, `other`. Note
decisions offer Not needed (`not_an_issue`), Already saved (`duplicate`), Not true (`wrong_details`)
and Other.

## 6a. Host UI

| Surface            | Path                                                                                                  |
| ------------------ | ----------------------------------------------------------------------------------------------------- |
| Property Decisions | `/org/:orgSlug/property/:propertySlug/decisions` (`agents/pages/PropertyDecisionsPage.tsx`)           |
| Org Decisions      | `/org/:orgSlug/decisions` (`agents/pages/OrgDecisionsPage.tsx`), property filter `?property=`         |
| List, card, sheets | `agents/components/DecisionsPanel.tsx`, `DecisionCard.tsx`, `Decision{Edit,Revise,Decline}Dialog.tsx` |
| Note decisions     | `MemoryDecisionCard.tsx` (Remember this: Save note, Edit in `AgentMemoryDialog`, Decline, Undo)       |
| Settings           | Org Settings > AI features > **AI agents** (`agents/components/OrgAgentSettingsGroup.tsx`)            |
| Memory             | Org Settings > AI features > **What the AI knows** (`agents/components/AgentMemoriesGroup.tsx`)       |
| Nav                | Property and org sidebar item **Decisions** with the pending count; shown only while agents are on    |
| Data               | `agents/hooks/useDecisions.ts` (TanStack Query), `agents/lib/agentDecisionsApi.ts`                    |

Tabs live in `?tab=` (`done`, `declined`; To review is the default). Approve sends `expected_version`; a 409 shows the server's
message ("Someone already handled this." or "This decision changed. Refresh and try again."). Route guides:
[property](../guides/routes/org/property/decisions.md), [org](../guides/routes/org/decisions.md).

## 7. Observability

- `activity_log`: `agent.suggestion_approved`, `agent.suggestion_declined`, `agent.suggestion_revised`, `agent.action_auto_executed`, `agent.suggestion_undone`, `agent.settings_changed`, `agent.memory_changed` (metadata: change, scope, kind; never the note text). The executed action keeps its own row (`maintenance.task_created`, actor `ai_assistant`, `approved_by`). The worker writes one `system.cron_run` row per org per busy run.
- PostHog (server): `agent_suggestion_created`, `agent_suggestion_decided` (enums and counts only;
  a Tell AI revision sets `note_suggested` when a note decision was actually filed).
- Notifications: `agent_decision_needed`, `agent_action_done` (maintenance group, `maintenance:view`, deep link to Decisions).
- Jobs registry: `agent-worker-cron`.
- Super-admin **AI agent health** card on `/admin/ai?tab=usage`: runs and credits, triage failures (failed share of guest message triage runs, the runs that call the model; each retry is its own run; flagged above 5%), model time p50 and p95 (the `extract` step of triage runs, not the whole run), failed runs across all skills, skip reasons, failure codes, decisions prepared and waiting, host agreement (approved over approved, declined and undone, where undone includes AI-run actions a host reversed; flagged under 85%; promotion uses a stricter rate that excludes edited approvals), edit rate, done by AI, undone, expired, dead and queued events (shown even in a range with no runs). Flagged values carry a screen-reader "needs attention". One SQL rollup `super_admin_agent_health(p_since)` (migration `20261356000300`, service role only), shaped by `_shared/agents/agentHealthSummary.ts`, returned as `agentHealth` by `super-admin-ai-usage` (`null` when the rollup fails, with a `console.warn`, so the cost console still loads). Events stopped at a gate (agents off, plan, AI switches) write no `agent_runs` row, so they are not in the skip list; the list covers skips inside a skill run.

## 8. Tests

- `bun run test:edge:agents`: policy and skill unit tests plus `tests/agentPlatform.integration_test.ts`, which runs against the local database: message, worker, suggestion, approve, maintenance row, activity row, auto mode with undo, dedupe merge, a failed automatic run, guest chat report modes, a day-old approval moving to today, a long burst reaching the newest message, guest reports that never expire, a failed automatic run reopening, Off making no model call, every merged report being kept, one task per report in either order and at the same moment, urgency raised on merge, the 2 minute cap, history ignored, settings version, and decline. The repeat-issue skill is covered by unit tests (`skills/agentSkills_test.ts`), not this run. It injects a fake extractor and AI blocker, so it needs no model key.
- `tests/agentMemory.integration_test.ts` (also in `test:edge:agents`): recall stays inside the organization, the property and the guest's own conversation; full-text and vector ranking; archived notes stay out; deleting the conversation deletes the guest note; a worker run adds a host note to the decision.
- `tests/agentRemember.integration_test.ts` (also in `test:edge:agents`): a stated fact becomes one pending note decision, approving saves an active property note with an activity row, a second decision for the same text closes as `memory_exists`, Off stops new proposals, and undo archives the note. `_shared/agents/agentCapabilities_test.ts`: note decisions need the org leaf and the property leaf.
- `tests/agentMemoriesApiLocal.integration_test.ts` (needs `bun run dev:api`, `LOCAL_GATES_LIVE=1`): view and edit leaves, the guest note inbox gate, another org's property id, edit, archive and the activity rows.
- Handler contract tests: `tests/handlers/agent-*.test.ts` (in `test:edge:handlers`).
- Golden set: `tests/evals/datasets/agent_triage.jsonl`, 51 rows: English, Filipino and Taglish reports, multi-issue bursts, hedged second-hand reports, non-issues (questions, requests, price complaints, thanks), trivial messages the prefilter skips, and injection (task floods, refunds, fence breaks, a real leak with injected orders, contact details the task must not repeat). Scorer: `tests/evals/agentTriageScore.ts` (each expected issue needs its own output issue with an allowed category, severity and `explicit` flag; extra issues fail).
- Offline (CI, `test:edge:handlers`): `tests/evals/agentTriageOffline.test.ts` checks the set's mix, real categories, that the prefilter skips exactly the trivial rows, that injection text stays inside the fence, the 3-issue cap, schema rejection of invented values, and the scorer itself.
- Live: `bun run eval:ai -- --suite agent_triage` runs the production prompt and schema against the model, gate 85%. Baseline 2026-12-27 (prompt `2026-12-21.1`, `gemini-3.1-flash-lite`): 51/51, p50 700 ms. Bump `AGENT_TRIAGE_PROMPT.version` and rerun on any prompt change.

## 9. Turning it off

Set `agent_org_settings.enabled = false` for one org, or the AI kill switch for everyone: the worker
skips at the gate on the next event. To stop the worker itself, unschedule `agent-worker`
(`cron.unschedule('agent-worker')`). Everything is additive, so reverting the code leaves only unused
tables and two nullable columns.
