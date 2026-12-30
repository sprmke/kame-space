/**
 * Decisions inbox storage: create (with dedupe merge), list, claim, execute, decline, undo and
 * expire AI-prepared actions. Callers authorize first; this module trusts its inputs' scope.
 */

import { createNotification } from '../notificationService.ts';
import { createServiceClient } from '../orgAuth.ts';
import { capturePostHogEvent } from '../posthog.ts';
import { manilaTodayYmd } from '../calendarAvailabilityManila.ts';
import {
  type AgentActionType,
  type AgentCertainty,
  type AgentPriority,
  canonicalJson,
  clipText,
  type DeclineReason,
  GUEST_MESSAGE_TRIAGE_SKILL,
  GUEST_REPORTED_SKILLS,
  isAgentActionType,
  payloadHash,
  SUGGESTION_TTL_DAYS,
  UNDO_WINDOW_HOURS,
} from './agentPolicy.ts';
import { compareReports, type ReportSubject, urgencyLine } from './guestFacts.ts';
import {
  type AgentExecutionContext,
  getAgentAction,
  refreshAgentPayloadForToday,
  validateAgentEdit,
  validateAgentPayload,
} from './agentActions.ts';

export type SuggestionStatus =
  | 'pending'
  | 'executing'
  | 'executed'
  | 'auto_executed'
  | 'declined'
  | 'expired'
  | 'failed'
  | 'superseded'
  | 'undone';

export type SuggestionEvidence = {
  kind: 'message' | 'maintenance_item' | 'guest_report';
  /** Host-visible only. Guest text, clipped. */
  excerpt?: string | null;
  conversationId?: string | null;
  messageId?: string | null;
  maintenanceItemId?: string | null;
  at?: string | null;
  /** Closed-list facts of this report, to recognise the next one about the same thing. */
  subject?: ReportSubject;
};

export type AgentSuggestionRow = {
  id: string;
  organization_id: string;
  property_id: string | null;
  parking_id: string | null;
  skill_id: string;
  action_type: AgentActionType;
  status: SuggestionStatus;
  title: string;
  summary: string | null;
  rationale: string | null;
  priority: AgentPriority;
  priority_rank: number;
  certainty: AgentCertainty;
  payload: Record<string, unknown>;
  payload_version: number;
  payload_hash: string;
  evidence: SuggestionEvidence[];
  memory_refs: string[];
  dedupe_key: string;
  source_event_id: string | null;
  run_id: string | null;
  expires_at: string;
  edited: boolean;
  revision_count: number;
  decided_by: string | null;
  decided_at: string | null;
  decision_reason: DeclineReason | null;
  decision_note: string | null;
  result: Record<string, unknown> | null;
  undo_until: string | null;
  created_at: string;
  updated_at: string;
};

const SUGGESTION_COLUMNS =
  'id, organization_id, property_id, parking_id, skill_id, action_type, status, title, summary, rationale, priority, priority_rank, certainty, payload, payload_version, payload_hash, evidence, memory_refs, dedupe_key, source_event_id, run_id, expires_at, edited, revision_count, decided_by, decided_at, decision_reason, decision_note, result, undo_until, created_at, updated_at';

export type CreateSuggestionInput = {
  organizationId: string;
  propertyId: string;
  skillId: string;
  actionType: AgentActionType;
  title: string;
  summary?: string | null;
  rationale?: string | null;
  priority: AgentPriority;
  certainty: AgentCertainty;
  payload: Record<string, unknown>;
  evidence: SuggestionEvidence[];
  memoryRefs?: string[];
  dedupeKey: string;
  sourceEventId?: string | null;
  runId?: string | null;
};

export type CreateSuggestionOutcome = {
  row: AgentSuggestionRow;
  created: boolean;
  /** An existing decision got a report more urgent than any before it. */
  raised: boolean;
};

/** High enough that a host never loses a report; it only bounds the row's size. */
const MAX_EVIDENCE = 100;

function mergeEvidence(a: SuggestionEvidence[], b: SuggestionEvidence[]): SuggestionEvidence[] {
  const keyOf = (item: SuggestionEvidence) =>
    `${item.kind}:${item.messageId ?? item.maintenanceItemId ?? item.excerpt ?? ''}`;
  const seen = new Set(a.map(keyOf));
  const added = b.filter((item) => !seen.has(keyOf(item)));
  return added.length > 0 ? [...a, ...added].slice(-MAX_EVIDENCE) : a;
}

export function cleanEvidence(items: SuggestionEvidence[]): SuggestionEvidence[] {
  return items.slice(0, MAX_EVIDENCE).map((e) => ({
    ...e,
    excerpt: e.excerpt ? clipText(e.excerpt, e.kind === 'guest_report' ? 1500 : 280) : null,
  }));
}

/**
 * Inserts a pending suggestion, or merges evidence into the pending one with the same dedupe
 * key (a second sighting of the same issue never creates a second decision). New evidence moves
 * the version, so an approval of the card as it looked before does not go through.
 *
 * A guest's report also joins the decision its chat already has about the same problem, waiting
 * or done, so the chat tool and triage never make two tasks of one report. `siblings` are the
 * decisions of the same run: a run that names two problems means two.
 */
export async function createSuggestion(
  proposal: CreateSuggestionInput,
  siblings: { count: number; ids: string[] } = { count: 1, ids: [] }
): Promise<CreateSuggestionOutcome> {
  const sb = createServiceClient();
  const known = await findSameReport(proposal, siblings);
  const input = known?.match === 'maybe' ? askFirst(proposal, known.row) : proposal;
  const validated = validateAgentPayload(input.actionType, input.payload);
  if (!validated.ok) throw new Error(`invalid agent payload: ${validated.issues.join('; ')}`);
  const evidence = cleanEvidence(input.evidence);
  const insert = {
    organization_id: input.organizationId,
    property_id: input.propertyId,
    skill_id: input.skillId,
    action_type: input.actionType,
    status: 'pending',
    title: clipText(input.title, 160),
    summary: input.summary ? clipText(input.summary, 600) : null,
    rationale: input.rationale ? clipText(input.rationale, 600) : null,
    priority: input.priority,
    certainty: input.certainty,
    payload: validated.payload,
    payload_hash: await payloadHash(validated.payload),
    evidence,
    memory_refs: input.memoryRefs ?? [],
    dedupe_key: input.dedupeKey,
    source_event_id: input.sourceEventId ?? null,
    run_id: input.runId ?? null,
    expires_at: new Date(Date.now() + SUGGESTION_TTL_DAYS * 86400_000).toISOString(),
  };
  // Another report can merge, or a host can decide, between the read and the write: try again.
  let joins = known?.match === 'same' ? known.row : null;
  for (let attempt = 0; attempt < 5; attempt++) {
    if (joins) {
      const joined = await joinDecision(joins, input, evidence);
      if (joined) return { ...joined, created: false };
      joins = await getSuggestion(joins.id);
      if (joins && JOINABLE.includes(joins.status)) continue;
      joins = null;
    }
    const { data, error } = await sb
      .from('agent_suggestions')
      .insert(insert)
      .select(SUGGESTION_COLUMNS)
      .single();
    if (!error) {
      const row = data as AgentSuggestionRow;
      // The chat tool and triage can file at the same moment: the later row gives way.
      const twin = await findSameReport(proposal, {
        ...siblings,
        ids: [...siblings.ids, row.id],
      });
      if (twin?.match !== 'same' || twin.row.created_at > row.created_at) {
        return { row, created: true, raised: false };
      }
      await sb.from('agent_suggestions').delete().eq('id', row.id).eq('status', 'pending');
      joins = twin.row;
      continue;
    }
    if (error.code !== '23505') throw new Error(`create suggestion failed: ${error.message}`);

    const { data: existing } = await sb
      .from('agent_suggestions')
      .select(SUGGESTION_COLUMNS)
      .eq('organization_id', input.organizationId)
      .eq('dedupe_key', input.dedupeKey)
      .eq('status', 'pending')
      .maybeSingle();
    joins = (existing as AgentSuggestionRow | null) ?? null;
  }
  throw new Error('create suggestion failed: dedupe race');
}

const JOINABLE: SuggestionStatus[] = ['pending', 'executing', 'executed', 'auto_executed'];
/** How long an unclear second report is still taken for the first one. */
const SAME_REPORT_HOURS = 72;

/** The chat's decision this report belongs to (`same`), or a finished one it may repeat (`maybe`). */
async function findSameReport(
  input: CreateSuggestionInput,
  siblings: { count: number; ids: string[] }
): Promise<{ row: AgentSuggestionRow; match: 'same' | 'maybe' } | null> {
  const subject = input.evidence[0]?.subject;
  if (!subject) return null;
  const sb = createServiceClient();
  const chat = input.payload.conversation_id;
  const { data, error } = await sb
    .from('agent_suggestions')
    .select(SUGGESTION_COLUMNS)
    .eq('organization_id', input.organizationId)
    .eq('property_id', input.propertyId)
    .eq('action_type', input.actionType)
    .in('status', JOINABLE)
    .eq(
      typeof chat === 'string' ? 'payload->>conversation_id' : 'dedupe_key',
      typeof chat === 'string' ? chat : input.dedupeKey
    )
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) throw new Error(`same report lookup failed: ${error.message}`);
  const rows = ((data ?? []) as AgentSuggestionRow[]).filter((r) => !siblings.ids.includes(r.id));
  const doneIds = rows.filter((r) => r.status.endsWith('executed')).map((r) => r.id);
  const { data: open, error: openError } = doneIds.length
    ? await sb
        .from('maintenance_items')
        .select('source_suggestion_id')
        .in('source_suggestion_id', doneIds)
        .is('completed_at', null)
        .limit(1000)
    : { data: [], error: null };
  if (openError) throw new Error(`open task lookup failed: ${openError.message}`);
  const openIds = new Set((open ?? []).map((item) => item.source_suggestion_id));
  const recent = Date.now() - SAME_REPORT_HOURS * 3600_000;

  let maybe: AgentSuggestionRow | null = null;
  for (const row of rows) {
    if (doneIds.includes(row.id) && !openIds.has(row.id)) continue;
    const matches = row.evidence.flatMap((e) =>
      e.subject ? compareReports(e.subject, subject) : []
    );
    if (matches.includes('same')) return { row, match: 'same' };
    if (matches.includes('maybe') && siblings.count === 1 && Date.parse(row.created_at) > recent) {
      maybe ??= row;
    }
  }
  if (!maybe) return null;
  // A waiting card shows every message, so an unclear one can join it. A finished one cannot.
  return { row: maybe, match: maybe.status === 'pending' ? 'same' : 'maybe' };
}

/** It may repeat a finished decision, so a host looks before a second task is made. */
function askFirst(input: CreateSuggestionInput, done: AgentSuggestionRow): CreateSuggestionInput {
  return {
    ...input,
    certainty: 'unsure',
    rationale:
      `${input.rationale ?? ''} This chat already has an open task: "${clipText(done.title, 80)}". It may be the same problem.`.trim(),
  };
}

const URGENCY: AgentPriority[] = ['urgent', 'high', 'normal', 'low'];
const moreUrgent = (a: AgentPriority, than: AgentPriority) =>
  URGENCY.indexOf(a) < URGENCY.indexOf(than);

/**
 * Adds a report to a decision that exists. A waiting one takes the more urgent priority and the
 * earlier date. A finished one keeps what the host approved; `raised` tells them instead.
 * Null when the row changed in between.
 */
async function joinDecision(
  row: AgentSuggestionRow,
  input: CreateSuggestionInput,
  evidence: SuggestionEvidence[]
): Promise<{ row: AgentSuggestionRow; raised: boolean } | null> {
  const all = mergeEvidence(row.evidence ?? [], evidence);
  if (all === row.evidence) return { row, raised: false };
  const raised = moreUrgent(input.priority, row.priority);
  const payload = raised && row.status === 'pending' ? raisedPayload(row, input) : row.payload;
  const { data, error } = await createServiceClient()
    .from('agent_suggestions')
    .update({
      evidence: all,
      priority: raised ? input.priority : row.priority,
      payload,
      payload_hash: await payloadHash(payload),
      payload_version: row.payload_version + 1,
      updated_at: new Date().toISOString(),
    })
    .eq('id', row.id)
    .eq('status', row.status)
    .eq('payload_version', row.payload_version)
    .select(SUGGESTION_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`merge suggestion failed: ${error.message}`);
  return data ? { row: data as AgentSuggestionRow, raised } : null;
}

function raisedPayload(
  row: AgentSuggestionRow,
  input: CreateSuggestionInput
): Record<string, unknown> {
  const dates = [row.payload.scheduled_on, input.payload.scheduled_on].map(String).sort();
  const next = {
    ...row.payload,
    priority: input.priority,
    scheduled_on: dates[0],
    notes:
      typeof row.payload.notes === 'string'
        ? row.payload.notes.replace(/^Urgency: .*$/m, urgencyLine(input.priority))
        : row.payload.notes,
  };
  const validated = validateAgentEdit(input.actionType, row.payload, next);
  if (!validated.ok) throw new Error(`invalid raised payload: ${validated.issues.join('; ')}`);
  return validated.payload;
}

export async function getSuggestion(id: string): Promise<AgentSuggestionRow | null> {
  const { data, error } = await createServiceClient()
    .from('agent_suggestions')
    .select(SUGGESTION_COLUMNS)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(`read suggestion failed: ${error.message}`);
  return (data as AgentSuggestionRow | null) ?? null;
}

export type SuggestionListFilter = 'pending' | 'done' | 'declined';

const FILTER_STATUSES: Record<SuggestionListFilter, SuggestionStatus[]> = {
  pending: ['pending', 'executing'],
  done: ['executed', 'auto_executed', 'undone', 'failed'],
  declined: ['declined', 'expired', 'superseded'],
};

const LIST_PAGE_SIZE = 50;

/** Sort position of the last row of a page: `<rank>_<created_at>_<id>` or `<updated_at>_<id>`. */
const CURSOR_PATTERN: Record<'pending' | 'settled', RegExp> = {
  pending: /^([0-3])_(\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:\d{2}))_([0-9a-f-]{36})$/,
  settled: /^(\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:\d{2}))_([0-9a-f-]{36})$/,
};

/** PostgREST `or` filter for "after this cursor", or null when the cursor is not one of ours. */
export function listCursorFilter(filter: SuggestionListFilter, cursor: string): string | null {
  if (filter === 'pending') {
    const match = CURSOR_PATTERN.pending.exec(cursor);
    if (!match) return null;
    const [, rank, at, id] = match;
    return [
      `priority_rank.gt.${rank}`,
      `and(priority_rank.eq.${rank},created_at.gt."${at}")`,
      `and(priority_rank.eq.${rank},created_at.eq."${at}",id.gt.${id})`,
    ].join(',');
  }
  const match = CURSOR_PATTERN.settled.exec(cursor);
  if (!match) return null;
  const [, at, id] = match;
  return `updated_at.lt."${at}",and(updated_at.eq."${at}",id.lt.${id})`;
}

/**
 * One page, in the order the host works: To review is most urgent first, then oldest first;
 * the other tabs are latest change first. A cursor (not an offset) keeps pages from skipping a
 * row when someone approves or a new report arrives between two requests.
 */
export async function listSuggestions(input: {
  organizationId: string;
  propertyIds: string[];
  filter: SuggestionListFilter;
  cursor?: string | null;
  limit?: number;
}): Promise<{ rows: AgentSuggestionRow[]; nextCursor: string | null }> {
  if (input.propertyIds.length === 0) return { rows: [], nextCursor: null };
  const limit = input.limit ?? LIST_PAGE_SIZE;
  const pending = input.filter === 'pending';
  let query = createServiceClient()
    .from('agent_suggestions')
    .select(SUGGESTION_COLUMNS)
    .eq('organization_id', input.organizationId)
    .in('property_id', input.propertyIds)
    .in('status', FILTER_STATUSES[input.filter])
    .limit(limit + 1);
  const after = input.cursor ? listCursorFilter(input.filter, input.cursor) : null;
  if (after) query = query.or(after);
  query = pending
    ? query.order('priority_rank').order('created_at').order('id')
    : query.order('updated_at', { ascending: false }).order('id', { ascending: false });
  const { data, error } = await query;
  if (error) throw new Error(`list suggestions failed: ${error.message}`);
  const found = (data ?? []) as AgentSuggestionRow[];
  const rows = found.slice(0, limit);
  const last = rows.at(-1);
  if (found.length <= limit || !last) return { rows, nextCursor: null };
  return {
    rows,
    nextCursor: pending
      ? `${last.priority_rank}_${last.created_at}_${last.id}`
      : `${last.updated_at}_${last.id}`,
  };
}

export async function countPendingSuggestions(input: {
  organizationId: string;
  propertyIds: string[];
}): Promise<Record<string, number>> {
  if (input.propertyIds.length === 0) return {};
  const { data, error } = await createServiceClient()
    .from('agent_suggestions')
    .select('property_id')
    .eq('organization_id', input.organizationId)
    .in('property_id', input.propertyIds)
    .eq('status', 'pending')
    .limit(1000);
  if (error) throw new Error(`count suggestions failed: ${error.message}`);
  const counts: Record<string, number> = {};
  for (const row of data ?? []) {
    const id = String((row as { property_id: string }).property_id);
    counts[id] = (counts[id] ?? 0) + 1;
  }
  return counts;
}

export class SuggestionConflictError extends Error {
  readonly code: string;
  /**
   * The version this request itself left on the row, when it failed after saving the host's edit.
   * Only that host may retry on it; a newer version is someone else's.
   */
  savedVersion?: number;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export const staleConflict = () =>
  new SuggestionConflictError('stale', 'This changed. Look again before approving.');

/** Why a compare-and-set write matched no row. */
async function lostRace(id: string): Promise<SuggestionConflictError> {
  const fresh = await getSuggestion(id);
  return fresh && fresh.status !== 'pending'
    ? new SuggestionConflictError('already_handled', 'Someone already handled this.')
    : staleConflict();
}

/**
 * Applies a host edit to a pending suggestion: validate, re-hash, bump the version. The edited
 * payload becomes the one an approval binds to.
 */
export async function editSuggestionPayload(
  row: AgentSuggestionRow,
  payload: unknown,
  opts: { revised?: boolean } = {}
): Promise<AgentSuggestionRow> {
  if (!isAgentActionType(row.action_type))
    throw new SuggestionConflictError('unknown_action', 'Unknown action');
  const validated = validateAgentEdit(row.action_type, row.payload, payload);
  if (!validated.ok) {
    throw new SuggestionConflictError('invalid_payload', validated.issues.join('; '));
  }
  const label = getAgentAction(row.action_type).targetLabel(validated.payload) || row.title;
  const priority =
    typeof validated.payload.priority === 'string'
      ? (validated.payload.priority as AgentPriority)
      : row.priority;
  const { data, error } = await createServiceClient()
    .from('agent_suggestions')
    .update({
      payload: validated.payload,
      payload_hash: await payloadHash(validated.payload),
      payload_version: row.payload_version + 1,
      title: clipText(label, 160),
      priority,
      edited: true,
      revision_count: opts.revised ? row.revision_count + 1 : row.revision_count,
      updated_at: new Date().toISOString(),
    })
    .eq('id', row.id)
    .eq('status', 'pending')
    .eq('payload_version', row.payload_version)
    .select(SUGGESTION_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`edit suggestion failed: ${error.message}`);
  if (!data) throw await lostRace(row.id);
  return data as AgentSuggestionRow;
}

/**
 * Re-dates a proposal made on an earlier day before it runs (see `refreshForToday`). A system
 * change: the version and hash move, but it does not count as a host edit.
 */
export async function refreshSuggestionForToday(
  row: AgentSuggestionRow,
  todayYmd: string
): Promise<AgentSuggestionRow> {
  if (!isAgentActionType(row.action_type)) return row;
  const payload = refreshAgentPayloadForToday(row.action_type, row.payload, todayYmd);
  if (canonicalJson(payload) === canonicalJson(row.payload)) return row;
  const { data, error } = await createServiceClient()
    .from('agent_suggestions')
    .update({
      payload,
      payload_hash: await payloadHash(payload),
      payload_version: row.payload_version + 1,
      updated_at: new Date().toISOString(),
    })
    .eq('id', row.id)
    .eq('status', 'pending')
    .eq('payload_version', row.payload_version)
    .select(SUGGESTION_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`refresh suggestion failed: ${error.message}`);
  if (!data) throw await lostRace(row.id);
  return data as AgentSuggestionRow;
}

/** Compare-and-set claim: exactly one approver (or the auto path) wins. */
async function claimForExecution(
  row: AgentSuggestionRow,
  expectedVersion: number
): Promise<AgentSuggestionRow> {
  const { data, error } = await createServiceClient()
    .from('agent_suggestions')
    .update({ status: 'executing', updated_at: new Date().toISOString() })
    .eq('id', row.id)
    .eq('status', 'pending')
    .eq('payload_version', expectedVersion)
    .select(SUGGESTION_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`claim suggestion failed: ${error.message}`);
  if (!data) throw await lostRace(row.id);
  return data as AgentSuggestionRow;
}

export type ExecuteOutcome = {
  row: AgentSuggestionRow;
  result: Record<string, unknown>;
};

/**
 * Runs a pending suggestion's action. The payload hash is re-checked against the stored payload
 * so the action that runs is byte-for-byte the one that was shown and approved.
 */
export async function executeSuggestion(
  row: AgentSuggestionRow,
  ctx: Omit<AgentExecutionContext, 'suggestionId' | 'organizationId' | 'propertyId'>,
  opts: { expectedVersion: number; mode: 'approved' | 'auto' }
): Promise<ExecuteOutcome> {
  if (!isAgentActionType(row.action_type) || !row.property_id) {
    throw new SuggestionConflictError('unknown_action', 'This decision cannot be run.');
  }
  if (row.status !== 'pending') {
    throw new SuggestionConflictError('already_handled', 'Someone already handled this.');
  }
  const action = getAgentAction(row.action_type);
  const draft = action.schema.safeParse(row.payload);
  const hold =
    draft.success && action.hold
      ? await action.hold(draft.data, { organizationId: row.organization_id })
      : null;
  if (hold) throw new SuggestionConflictError(hold.code, hold.message);
  const claimed = await claimForExecution(row, opts.expectedVersion);
  const sb = createServiceClient();
  const fail = async (code: string) => {
    await sb
      .from('agent_suggestions')
      .update({
        status: 'failed',
        result: { error_code: code },
        updated_at: new Date().toISOString(),
      })
      .eq('id', claimed.id);
  };

  if ((await payloadHash(claimed.payload)) !== claimed.payload_hash) {
    await fail('hash_mismatch');
    throw new SuggestionConflictError(
      'hash_mismatch',
      'This decision was changed outside Kame Space.'
    );
  }
  const parsed = action.schema.safeParse(claimed.payload);
  if (!parsed.success) {
    await fail('invalid_payload');
    throw new SuggestionConflictError('invalid_payload', 'This decision has invalid details.');
  }
  const blocker = await action.preconditions(parsed.data, {
    organizationId: claimed.organization_id,
    propertyId: claimed.property_id!,
  });
  if (blocker) {
    await sb
      .from('agent_suggestions')
      .update({
        status: 'superseded',
        result: { error_code: blocker },
        updated_at: new Date().toISOString(),
      })
      .eq('id', claimed.id);
    throw new SuggestionConflictError(blocker, 'This no longer applies.');
  }

  const execCtx: AgentExecutionContext = {
    ...ctx,
    organizationId: claimed.organization_id,
    propertyId: claimed.property_id!,
    suggestionId: claimed.id,
  };
  let result: Record<string, unknown>;
  try {
    result = await action.execute(parsed.data, execCtx);
  } catch (err) {
    const held = action.holdOnError?.(err);
    if (held) {
      const { data: back, error: backError } = await sb
        .from('agent_suggestions')
        .update({ status: 'pending', updated_at: new Date().toISOString() })
        .eq('id', claimed.id)
        .eq('status', 'executing')
        .select('id')
        .maybeSingle();
      if (!backError && back) throw new SuggestionConflictError(held.code, held.message);
    }
    await fail('execute_failed');
    throw held ? new Error(`execute failed and could not return to pending: ${held.code}`) : err;
  }

  const now = new Date();
  const { data: done, error } = await sb
    .from('agent_suggestions')
    .update({
      status: opts.mode === 'auto' ? 'auto_executed' : 'executed',
      decided_by: ctx.approver?.userId ?? null,
      decided_at: now.toISOString(),
      result,
      undo_until: action.undo
        ? new Date(now.getTime() + UNDO_WINDOW_HOURS * 3600_000).toISOString()
        : null,
      updated_at: now.toISOString(),
    })
    .eq('id', claimed.id)
    .select(SUGGESTION_COLUMNS)
    .single();
  if (error) throw new Error(`settle suggestion failed: ${error.message}`);
  return { row: done as AgentSuggestionRow, result };
}

/** Records extra facts on an executed suggestion's result (e.g. guest note delivery). */
export async function patchSuggestionResult(
  id: string,
  patch: Record<string, unknown>
): Promise<void> {
  const current = await getSuggestion(id);
  if (!current) return;
  await createServiceClient()
    .from('agent_suggestions')
    .update({
      result: { ...(current.result ?? {}), ...patch },
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);
}

export async function declineSuggestion(
  row: AgentSuggestionRow,
  input: { userId: string; reason: DeclineReason; note?: string | null }
): Promise<AgentSuggestionRow> {
  const { data, error } = await createServiceClient()
    .from('agent_suggestions')
    .update({
      status: 'declined',
      decided_by: input.userId,
      decided_at: new Date().toISOString(),
      decision_reason: input.reason,
      decision_note: input.note ? clipText(input.note, 500) : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', row.id)
    .eq('status', 'pending')
    .select(SUGGESTION_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(`decline suggestion failed: ${error.message}`);
  if (!data) throw new SuggestionConflictError('already_handled', 'Someone already handled this.');
  return data as AgentSuggestionRow;
}

export async function undoSuggestion(
  row: AgentSuggestionRow,
  ctx: Omit<AgentExecutionContext, 'suggestionId' | 'organizationId' | 'propertyId'>
): Promise<AgentSuggestionRow> {
  if (row.status !== 'executed' && row.status !== 'auto_executed') {
    throw new SuggestionConflictError('not_undoable', 'Only completed actions can be undone.');
  }
  if (!row.undo_until || new Date(row.undo_until).getTime() < Date.now()) {
    throw new SuggestionConflictError('undo_expired', 'The undo window has passed.');
  }
  if (!isAgentActionType(row.action_type) || !row.property_id) {
    throw new SuggestionConflictError('not_undoable', 'This action cannot be undone.');
  }
  const action = getAgentAction(row.action_type);
  if (!action.undo)
    throw new SuggestionConflictError('not_undoable', 'This action cannot be undone.');
  const undone = await action.undo(row.result ?? {}, {
    ...ctx,
    organizationId: row.organization_id,
    propertyId: row.property_id,
    suggestionId: row.id,
  });
  if (!undone) {
    throw new SuggestionConflictError('not_undoable', 'It was already changed or completed.');
  }
  const { data, error } = await createServiceClient()
    .from('agent_suggestions')
    .update({ status: 'undone', undo_until: null, updated_at: new Date().toISOString() })
    .eq('id', row.id)
    .in('status', ['executed', 'auto_executed'])
    .select(SUGGESTION_COLUMNS)
    .single();
  if (error) throw new Error(`undo suggestion failed: ${error.message}`);
  return data as AgentSuggestionRow;
}

/** Pending suggestions older than their TTL move to `expired`, except guest reports. */
export async function expireStaleSuggestions(): Promise<number> {
  const { count, error } = await createServiceClient()
    .from('agent_suggestions')
    .update({ status: 'expired', updated_at: new Date().toISOString() }, { count: 'exact' })
    .eq('status', 'pending')
    .not('skill_id', 'in', `(${GUEST_REPORTED_SKILLS.join(',')})`)
    .lte('expires_at', new Date().toISOString());
  if (error) throw new Error(`expire suggestions failed: ${error.message}`);
  return count ?? 0;
}

/** An automatic run that failed goes back to the host instead of ending silently. */
export async function reopenFailedSuggestion(id: string): Promise<AgentSuggestionRow | null> {
  const { error } = await createServiceClient()
    .from('agent_suggestions')
    .update({ status: 'pending', result: null, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('status', 'failed');
  if (error) throw new Error(`reopen suggestion failed: ${error.message}`);
  return getSuggestion(id);
}

const STUCK_EXECUTING_MINUTES = 10;

/**
 * A run that died between the action and the status update leaves the row `executing`.
 * The action stamps `source_suggestion_id` on what it created, so that settles it either way.
 */
export async function settleStuckExecutions(): Promise<number> {
  const sb = createServiceClient();
  const cutoff = new Date(Date.now() - STUCK_EXECUTING_MINUTES * 60_000).toISOString();
  const { data: stuck, error } = await sb
    .from('agent_suggestions')
    .select('id')
    .eq('status', 'executing')
    .lte('updated_at', cutoff)
    .limit(20);
  if (error) throw new Error(`stuck suggestions lookup failed: ${error.message}`);
  for (const { id } of stuck ?? []) {
    const { data: item } = await sb
      .from('maintenance_items')
      .select('id')
      .eq('source_suggestion_id', id)
      .limit(1)
      .maybeSingle();
    await sb
      .from('agent_suggestions')
      .update({
        status: item ? 'executed' : 'failed',
        result: item ? { maintenance_item_id: item.id } : { error_code: 'interrupted' },
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('status', 'executing');
  }
  return stuck?.length ?? 0;
}

/** The triage summary retells a guest's chat, so it follows the same rule as the words. */
const hasGuestSummary = (row: AgentSuggestionRow) => row.skill_id === GUEST_MESSAGE_TRIAGE_SKILL;

/** A known problem got worse: alert again, once per priority. Opens the tab the decision is on. */
export async function notifyRaised(row: AgentSuggestionRow) {
  await createNotification({
    organizationId: row.organization_id,
    propertyId: row.property_id,
    type: row.status === 'pending' ? 'agent_decision_needed' : 'agent_action_done',
    title: `More urgent: ${row.title}`,
    metadata: { suggestion_id: row.id, action_type: row.action_type, priority: row.priority },
    dedupeKey: `${row.id}:raised:${row.priority}`,
  });
}

/** Bell + push for a new decision, or a "done by AI" note for an auto-executed one. */
export async function notifySuggestion(row: AgentSuggestionRow, kind: 'created' | 'auto_done') {
  await createNotification({
    organizationId: row.organization_id,
    propertyId: row.property_id,
    type: kind === 'created' ? 'agent_decision_needed' : 'agent_action_done',
    title: kind === 'created' ? `AI prepared: ${row.title}` : `Done by AI: ${row.title}`,
    body: hasGuestSummary(row) ? null : row.summary,
    metadata: { suggestion_id: row.id, action_type: row.action_type, priority: row.priority },
    dedupeKey: `${row.id}:${kind}`,
  });
  await capturePostHogEvent('agent_suggestion_created', {
    logPrefix: 'agent-suggestions',
    system: true,
    groups: { organization: row.organization_id, property: row.property_id },
    properties: {
      action_type: row.action_type,
      skill_id: row.skill_id,
      priority: row.priority,
      certainty: row.certainty,
      auto_executed: kind === 'auto_done',
    },
  });
}

/** Host-facing shape. Never includes the payload hash or internal ids beyond what the UI needs. */
/**
 * `showGuestText` is false for callers without `inbox:view`: evidence keeps its links, not the
 * words. A waiting draft is shown brought up to today, because that is what an approval runs.
 */
export function serializeSuggestion(
  row: AgentSuggestionRow,
  showGuestText: boolean,
  todayYmd = manilaTodayYmd()
) {
  return {
    id: row.id,
    propertyId: row.property_id,
    actionType: row.action_type,
    skillId: row.skill_id,
    status: row.status,
    title: row.title,
    summary: showGuestText || !hasGuestSummary(row) ? row.summary : null,
    rationale: row.rationale,
    priority: row.priority,
    certainty: row.certainty,
    payload:
      row.status === 'pending' && isAgentActionType(row.action_type)
        ? refreshAgentPayloadForToday(row.action_type, row.payload, todayYmd)
        : row.payload,
    payloadVersion: row.payload_version,
    evidence: (row.evidence ?? []).map(({ subject: _subject, ...e }) =>
      showGuestText ? e : { ...e, excerpt: null }
    ),
    edited: row.edited,
    revisionCount: row.revision_count,
    decidedBy: row.decided_by,
    decidedAt: row.decided_at,
    decisionReason: row.decision_reason,
    result: row.result,
    undoUntil: row.undo_until,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
