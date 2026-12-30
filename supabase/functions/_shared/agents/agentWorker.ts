/**
 * Agent worker: drains the outbox, runs skills, writes traces, files decisions.
 *
 * One bounded pass per invocation (cron every 30 s): claim a small batch with SKIP LOCKED,
 * process each event, then settle it (done, skipped, retry with backoff, or dead). Gates are
 * re-checked here, so turning agents off or losing the plan stops work immediately.
 */

import { buildActorContext, logActivity } from '../activityLog.ts';
import { AGENT_TRIAGE_PROMPT } from '../ai/prompts/agentTriage.ts';
import { resolveAiFeatureBlocker } from '../aiUsageService.ts';
import { manilaTodayYmd } from '../calendarAvailabilityManila.ts';
import { createServiceClient } from '../orgAuth.ts';
import { resolvePropertyEntitlements } from '../planEntitlements.ts';
import { getAgentAction } from './agentActions.ts';
import { recallHostNotes } from './agentMemory.ts';
import {
  GUEST_MESSAGE_TRIAGE_SKILL,
  MAX_EVENT_ATTEMPTS,
  resolveAutonomy,
  retryDelaySeconds,
  shouldAutoExecute,
} from './agentPolicy.ts';
import { agentsActiveForProperty, getAgentOrgSettings } from './agentSettings.ts';
import {
  type CreateSuggestionInput,
  createSuggestion,
  executeSuggestion,
  expireStaleSuggestions,
  notifyRaised,
  notifySuggestion,
  reopenFailedSuggestion,
  settleStuckExecutions,
} from './agentSuggestions.ts';
import {
  buildMaintenanceProposal,
  geminiTriageExtractor,
  type HostNote,
  loadTriageInput,
  type TriageExtractor,
} from './skills/guestMessageTriage.ts';
import {
  buildRepeatProposal,
  loadRepeatHistory,
  MAINTENANCE_REPEAT_SKILL,
} from './skills/maintenanceRepeat.ts';

export type AgentEventRow = {
  id: string;
  organization_id: string;
  property_id: string | null;
  parking_id: string | null;
  event_type: string;
  subject_type: string;
  subject_id: string;
  payload: Record<string, unknown>;
  dedupe_key: string;
  attempts: number;
};

export type HostNotesLoader = (input: {
  organizationId: string;
  propertyId: string;
  query: string;
}) => Promise<HostNote[]>;

export type AgentWorkerDeps = {
  extractor: TriageExtractor;
  hostNotes: HostNotesLoader;
  /** Platform + org AI kill switches. Injected in tests; production uses the shared resolver. */
  aiBlocker?: (organizationId: string) => Promise<string | null>;
  batchSize?: number;
};

export type Step = { name: string; ms: number; outcome: string };

type SkillRunOutcome = {
  skillId: string;
  status: 'proposed' | 'auto_executed' | 'noop' | 'skipped' | 'failed';
  skipReason?: string;
  model?: string;
  promptId?: string;
  promptVersion?: string;
  inputTokens?: number;
  outputTokens?: number;
  credits?: number;
  steps: Step[];
  suggestionIds: string[];
  /** Payload to keep on the settled event (e.g. the triage cursor). */
  eventPayload?: Record<string, unknown>;
};

export const defaultAgentWorkerDeps: AgentWorkerDeps = {
  extractor: geminiTriageExtractor,
  hostNotes: recallHostNotes,
};

async function timed<T>(steps: Step[], name: string, fn: () => Promise<T>): Promise<T> {
  const started = Date.now();
  try {
    const value = await fn();
    steps.push({ name, ms: Date.now() - started, outcome: 'ok' });
    return value;
  } catch (err) {
    steps.push({ name, ms: Date.now() - started, outcome: 'error' });
    throw err;
  }
}

/** File the proposals, applying the host's autonomy mode per action type. */
export async function fileProposals(
  proposals: CreateSuggestionInput[],
  autonomy: Record<string, unknown>,
  steps: Step[]
): Promise<{ ids: string[]; autoExecuted: number }> {
  const ids: string[] = [];
  let autoExecuted = 0;
  for (const proposal of proposals) {
    const action = getAgentAction(proposal.actionType);
    const mode = resolveAutonomy(autonomy, proposal.actionType, action.autoAllowed);
    if (mode === 'off') {
      steps.push({ name: 'file', ms: 0, outcome: 'autonomy_off' });
      continue;
    }
    const { row, created, raised } = await timed(steps, 'file', () =>
      createSuggestion(proposal, { count: proposals.length, ids })
    );
    ids.push(row.id);
    if (raised) await notifyRaised(row);
    if (!created) continue;
    if (shouldAutoExecute(mode, row.certainty)) {
      try {
        const { row: done } = await timed(steps, 'auto_execute', () =>
          executeSuggestion(
            row,
            { approver: null },
            { expectedVersion: row.payload_version, mode: 'auto' }
          )
        );
        autoExecuted += 1;
        await logActivity({
          action: 'agent.action_auto_executed',
          organizationId: done.organization_id,
          propertyId: done.property_id,
          actor: { actorType: 'ai_assistant', source: 'ai_assistant', displayName: 'AI agent' },
          targetId: done.id,
          targetLabel: done.title,
          metadata: {
            action_type: done.action_type,
            skill_id: done.skill_id,
            priority: done.priority,
          },
        });
        await notifySuggestion(done, 'auto_done');
        continue;
      } catch (err) {
        console.warn('[agentWorker] auto execute failed:', (err as Error).message);
        const current = await reopenFailedSuggestion(row.id);
        if (current?.status !== 'pending') continue;
      }
    }
    await notifySuggestion(row, 'created');
  }
  return { ids, autoExecuted };
}

async function previousTriageCursor(dedupeKey: string): Promise<string | null> {
  const { data } = await createServiceClient()
    .from('agent_events')
    .select('payload')
    .eq('dedupe_key', dedupeKey)
    .eq('status', 'done')
    .order('processed_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const cursor = (data?.payload as Record<string, unknown> | undefined)?.cursor;
  return typeof cursor === 'string' ? cursor : null;
}

async function runTriage(
  event: AgentEventRow,
  autonomy: Record<string, unknown>,
  notifyGuest: boolean,
  deps: AgentWorkerDeps
): Promise<SkillRunOutcome> {
  const steps: Step[] = [];
  const base = { skillId: GUEST_MESSAGE_TRIAGE_SKILL, steps, suggestionIds: [] as string[] };
  const conversationId = String(event.payload.conversationId ?? event.subject_id);
  const today = manilaTodayYmd();
  const loaded = await timed(steps, 'load', async () =>
    loadTriageInput({
      organizationId: event.organization_id,
      conversationId,
      previousCursor: await previousTriageCursor(event.dedupe_key),
      todayYmd: today,
    })
  );
  if (loaded.kind === 'skip') return { ...base, status: 'skipped', skipReason: loaded.reason };

  const eventPayload = { ...event.payload, cursor: loaded.cursor };
  // Off costs nothing: stop before the model and the recall. The cursor still moves, so turning
  // it back on does not triage old messages.
  if (resolveAutonomy(autonomy, 'maintenance.create_item', true) === 'off') {
    return { ...base, status: 'noop', skipReason: 'autonomy_off', eventPayload };
  }
  const extracted = await timed(steps, 'extract', () =>
    deps.extractor({
      organizationId: event.organization_id,
      propertyId: loaded.propertyId,
      propertyName: loaded.propertyName,
      stayStatus: loaded.stayStatus,
      todayYmd: today,
      messages: loaded.messages.map((m) => m.body),
    })
  );
  const usage = {
    model: extracted.model,
    promptId: AGENT_TRIAGE_PROMPT.id,
    promptVersion: AGENT_TRIAGE_PROMPT.version,
    inputTokens: extracted.inputTokens,
    outputTokens: extracted.outputTokens,
    credits: extracted.credits,
  };
  if (extracted.issues.length === 0) {
    return { ...base, ...usage, status: 'noop', eventPayload };
  }

  const proposals: CreateSuggestionInput[] = [];
  for (const issue of extracted.issues) {
    const memories = await timed(steps, 'recall', () =>
      deps.hostNotes({
        organizationId: event.organization_id,
        propertyId: loaded.propertyId,
        query: `${issue.category} ${issue.title} ${issue.location ?? ''}`,
      })
    );
    proposals.push(
      buildMaintenanceProposal(issue, loaded.messages, {
        organizationId: event.organization_id,
        propertyId: loaded.propertyId,
        conversationId,
        stayStatus: loaded.stayStatus,
        todayYmd: today,
        notifyGuest,
        openItems: loaded.openItems,
        memories,
        sourceEventId: event.id,
      })
    );
  }
  const filed = await fileProposals(proposals, autonomy, steps);
  return {
    ...base,
    ...usage,
    status: filed.autoExecuted > 0 ? 'auto_executed' : filed.ids.length > 0 ? 'proposed' : 'noop',
    suggestionIds: filed.ids,
    eventPayload,
  };
}

async function runRepeat(
  event: AgentEventRow,
  autonomy: Record<string, unknown>
): Promise<SkillRunOutcome> {
  const steps: Step[] = [];
  const base = { skillId: MAINTENANCE_REPEAT_SKILL, steps, suggestionIds: [] as string[] };
  const category = typeof event.payload.category === 'string' ? event.payload.category : '';
  if (!event.property_id || !category)
    return { ...base, status: 'skipped', skipReason: 'no_category' };
  const history = await timed(steps, 'history', () =>
    loadRepeatHistory({
      organizationId: event.organization_id,
      propertyId: event.property_id!,
      category,
    })
  );
  const proposal = buildRepeatProposal({
    organizationId: event.organization_id,
    propertyId: event.property_id,
    category,
    history,
    todayYmd: manilaTodayYmd(),
    sourceEventId: event.id,
  });
  if (!proposal) return { ...base, status: 'noop' };
  const filed = await fileProposals([proposal], autonomy, steps);
  return {
    ...base,
    status: filed.autoExecuted > 0 ? 'auto_executed' : filed.ids.length > 0 ? 'proposed' : 'noop',
    suggestionIds: filed.ids,
  };
}

/** Gates every event: org switch, property exclusion, plan, AI kill switches. */
async function gateFor(
  event: AgentEventRow,
  deps: AgentWorkerDeps
): Promise<
  | { ok: true; autonomy: Record<string, unknown>; notifyGuest: boolean }
  | { ok: false; reason: string }
> {
  const settings = await getAgentOrgSettings(event.organization_id);
  if (!agentsActiveForProperty(settings, event.property_id))
    return { ok: false, reason: 'agents_off' };
  if (!event.property_id) return { ok: false, reason: 'no_property' };
  const entitlements = await resolvePropertyEntitlements(event.property_id);
  if (!entitlements.aiDashboardAssistant) return { ok: false, reason: 'plan' };
  const blocker = deps.aiBlocker
    ? await deps.aiBlocker(event.organization_id)
    : await resolveAiFeatureBlocker(event.organization_id, 'agent_triage');
  if (blocker) return { ok: false, reason: `ai_off_${blocker}` };
  return { ok: true, autonomy: settings.autonomy, notifyGuest: settings.notifyGuest };
}

async function recordRun(
  event: AgentEventRow,
  outcome: SkillRunOutcome,
  latencyMs: number,
  errorCode?: string
) {
  const sb = createServiceClient();
  const { data } = await sb
    .from('agent_runs')
    .insert({
      organization_id: event.organization_id,
      property_id: event.property_id,
      event_id: event.id,
      skill_id: outcome.skillId,
      status: outcome.status,
      skip_reason: outcome.skipReason ?? null,
      model: outcome.model ?? null,
      prompt_id: outcome.promptId ?? null,
      prompt_version: outcome.promptVersion ?? null,
      input_tokens: outcome.inputTokens ?? 0,
      output_tokens: outcome.outputTokens ?? 0,
      credits: outcome.credits ?? 0,
      latency_ms: latencyMs,
      steps: outcome.steps,
      error_code: errorCode ?? null,
      suggestion_ids: outcome.suggestionIds,
    })
    .select('id')
    .single();
  if (data?.id && outcome.suggestionIds.length > 0) {
    await sb
      .from('agent_suggestions')
      .update({ run_id: data.id })
      .in('id', outcome.suggestionIds)
      .is('run_id', null);
  }
}

async function settleEvent(
  event: AgentEventRow,
  status: 'done' | 'skipped' | 'pending' | 'dead',
  patch: { payload?: Record<string, unknown>; lastError?: string; delaySeconds?: number } = {}
) {
  const update = (nextStatus: typeof status | 'failed') =>
    createServiceClient()
      .from('agent_events')
      .update({
        status: nextStatus,
        payload: patch.payload ?? event.payload,
        last_error: patch.lastError ? patch.lastError.slice(0, 200) : null,
        locked_until: null,
        available_at:
          nextStatus === 'pending'
            ? new Date(Date.now() + (patch.delaySeconds ?? 30) * 1000).toISOString()
            : undefined,
        processed_at: nextStatus === 'pending' ? null : new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', event.id);
  const { error } = await update(status);
  // A newer pending event for the same conversation already exists: it re-reads these messages
  // (the cursor did not move), so this one can close as failed instead of retrying.
  if (error?.code === '23505' && status === 'pending') await update('failed');
}

function errorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'name' in err && typeof err.name === 'string') {
    return err.name === 'Error' ? 'error' : err.name;
  }
  return 'error';
}

export type ProcessedEvent = { id: string; type: string; status: string; reason?: string };

export async function processAgentEvent(
  event: AgentEventRow,
  deps: AgentWorkerDeps = defaultAgentWorkerDeps
): Promise<ProcessedEvent> {
  const started = Date.now();
  try {
    const gate = await gateFor(event, deps);
    if (!gate.ok) {
      await settleEvent(event, 'skipped', { lastError: gate.reason });
      return { id: event.id, type: event.event_type, status: 'skipped', reason: gate.reason };
    }
    let outcome: SkillRunOutcome;
    if (event.event_type === 'inbox.guest_message') {
      outcome = await runTriage(event, gate.autonomy, gate.notifyGuest, deps);
    } else if (event.event_type === 'maintenance.item_created') {
      outcome = await runRepeat(event, gate.autonomy);
    } else {
      await settleEvent(event, 'skipped', { lastError: 'unknown_event_type' });
      return {
        id: event.id,
        type: event.event_type,
        status: 'skipped',
        reason: 'unknown_event_type',
      };
    }
    await recordRun(event, outcome, Date.now() - started);
    await settleEvent(event, outcome.status === 'skipped' ? 'skipped' : 'done', {
      payload: outcome.eventPayload,
      lastError: outcome.skipReason,
    });
    return {
      id: event.id,
      type: event.event_type,
      status: outcome.status,
      reason: outcome.skipReason,
    };
  } catch (err) {
    const code = errorCode(err);
    console.warn('[agentWorker] event failed:', event.event_type, code, (err as Error)?.message);
    await recordRun(
      event,
      { skillId: event.event_type, status: 'failed', steps: [], suggestionIds: [] },
      Date.now() - started,
      code
    );
    if (event.attempts >= MAX_EVENT_ATTEMPTS) {
      await settleEvent(event, 'dead', { lastError: code });
      return { id: event.id, type: event.event_type, status: 'dead', reason: code };
    }
    await settleEvent(event, 'pending', {
      lastError: code,
      delaySeconds: retryDelaySeconds(event.attempts),
    });
    return { id: event.id, type: event.event_type, status: 'retry', reason: code };
  }
}

/** Each event can take two model calls; 3 of them finish well inside the lock. */
const WORKER_BATCH_SIZE = 3;
/** Longer than the 400 s edge function wall clock, so a live run is never reclaimed. */
const WORKER_LOCK_SECONDS = 420;

export async function runAgentWorker(
  deps: AgentWorkerDeps = defaultAgentWorkerDeps
): Promise<Record<string, unknown>> {
  const [expired, settled] = await Promise.all([expireStaleSuggestions(), settleStuckExecutions()]);
  const { data, error } = await createServiceClient().rpc('claim_agent_events', {
    p_limit: deps.batchSize ?? WORKER_BATCH_SIZE,
    p_lock_seconds: WORKER_LOCK_SECONDS,
    p_max_attempts: MAX_EVENT_ATTEMPTS,
  });
  if (error) throw new Error(`claim_agent_events failed: ${error.message}`);
  const events = (data ?? []) as AgentEventRow[];

  const results: ProcessedEvent[] = [];
  for (const event of events) {
    results.push(await processAgentEvent(event, deps));
  }

  const byOrg = new Map<string, number>();
  for (const event of events) {
    byOrg.set(event.organization_id, (byOrg.get(event.organization_id) ?? 0) + 1);
  }
  for (const [organizationId, count] of byOrg) {
    const orgResults = results.filter(
      (r) => events.find((e) => e.id === r.id)?.organization_id === organizationId
    );
    await logActivity({
      action: 'system.cron_run',
      organizationId,
      actor: buildActorContext('cron', { cron: 'agent-worker-cron' }),
      metadata: {
        message: 'AI agents checked new activity',
        count,
        proposed: orgResults.filter((r) => r.status === 'proposed').length,
        auto_executed: orgResults.filter((r) => r.status === 'auto_executed').length,
        failed: orgResults.filter((r) => r.status === 'retry' || r.status === 'dead').length,
      },
    });
  }

  return {
    claimed: events.length,
    expired,
    settled,
    proposed: results.filter((r) => r.status === 'proposed').length,
    autoExecuted: results.filter((r) => r.status === 'auto_executed').length,
    skipped: results.filter((r) => r.status === 'skipped').length,
    retried: results.filter((r) => r.status === 'retry').length,
    dead: results.filter((r) => r.status === 'dead').length,
  };
}
