/**
 * Action registry: everything an agent may prepare, and how a host's yes turns into a write.
 *
 * Each action names its own Team permission leaf and plan feature, validates its payload with
 * zod, and executes through the module's existing service (never a private write path). The
 * registry is the only place that maps an AI suggestion to a domain mutation.
 */

import { z } from 'zod';

import type { ActorContext } from '../activityLog.ts';
import { logActivity } from '../activityLog.ts';
import { manilaTodayYmd } from '../calendarAvailabilityManila.ts';
import type { RecurrenceInterval } from '../financeRecurrence.ts';
import { createMaintenanceItem, deleteMaintenanceItem } from '../maintenanceService.ts';
import { createServiceClient } from '../orgAuth.ts';
import type { OrgPermissionId } from '../orgTeamPermissions.ts';
import type { PlanFeatureKey } from '../planFeatures.ts';
import type { TeamPermissionId } from '../propertyTeamPermissions.ts';
import {
  AgentMemoryError,
  archiveAgentMemory,
  countActiveMemories,
  createAgentMemory,
  MAX_ACTIVE_MEMORIES_PER_ORG,
  MEMORY_CONTENT_MAX,
  MEMORY_CONTENT_MIN,
  MEMORY_KINDS,
  normalizeMemoryContent,
} from './agentMemory.ts';
import { AGENT_PRIORITIES, type AgentActionType, MAINTENANCE_CATEGORIES } from './agentPolicy.ts';

export type AgentActionRisk = 'low' | 'medium' | 'high';

export type AgentExecutionContext = {
  organizationId: string;
  propertyId: string;
  suggestionId: string;
  /** Who said yes. Null when the action ran on its own (auto mode). */
  approver: { userId: string; email: string | null; actor: ActorContext } | null;
};

export type AgentActionDef<P> = {
  type: AgentActionType;
  /** Host-facing noun, used in activity rows and the card. */
  label: string;
  risk: AgentActionRisk;
  /** May this action type ever run without a per-item yes? */
  autoAllowed: boolean;
  permission: TeamPermissionId;
  /** Undo deletes what the action made, so it needs the module's delete leaf. */
  undoPermission: TeamPermissionId;
  /** Leaf needed to see this action's decisions. */
  viewPermission: TeamPermissionId;
  /** Org leaf also needed to approve or undo, for actions that change org-wide data. */
  orgPermission?: OrgPermissionId;
  /** May "Tell the AI" rewrite this action's draft? */
  revisable: boolean;
  planFeature: PlanFeatureKey;
  schema: z.ZodType<P>;
  targetLabel: (payload: P) => string;
  /** Returns a blocker code when the world changed since the proposal, else null. */
  preconditions: (
    payload: P,
    ctx: { organizationId: string; propertyId: string }
  ) => Promise<string | null>;
  /** A blocker the host can clear; the decision stays pending (a full notes list). */
  hold?: (
    payload: P,
    ctx: { organizationId: string }
  ) => Promise<{ code: string; message: string } | null>;
  /** The same kind of blocker found while executing (a race past `hold`): back to pending. */
  holdOnError?: (err: unknown) => { code: string; message: string } | null;
  execute: (payload: P, ctx: AgentExecutionContext) => Promise<Record<string, unknown>>;
  undo?: (result: Record<string, unknown>, ctx: AgentExecutionContext) => Promise<boolean>;
  /** Keeps code-built fields in step with an edit (the guest note names the scheduled date). */
  normalizeEdit?: (previous: P, next: P) => P;
  /** Brings a proposal made on an earlier day up to the approval day. */
  refreshForToday?: (payload: P, todayYmd: string) => P;
};

const YMD = /^\d{4}-\d{2}-\d{2}$/;

const RECURRENCE_INTERVAL_VALUES = [
  'daily',
  'weekly',
  'monthly',
  'twice_monthly',
  'every_2_months',
  'quarterly',
  'every_6_months',
  'yearly',
] as const satisfies readonly RecurrenceInterval[];

export const maintenanceCreateItemSchema = z
  .object({
    label: z.string().trim().min(2).max(120),
    category: z.enum(MAINTENANCE_CATEGORIES),
    priority: z.enum(AGENT_PRIORITIES),
    scheduled_on: z.string().regex(YMD),
    notes: z.string().trim().max(2000).nullable().optional(),
    recurrence_interval: z.enum(RECURRENCE_INTERVAL_VALUES).nullable().optional(),
    conversation_id: z.string().uuid().nullable().optional(),
    notify_guest: z.boolean().optional(),
    guest_note: z.string().trim().max(400).nullable().optional(),
  })
  .strict();

export type MaintenanceCreateItemPayload = z.infer<typeof maintenanceCreateItemSchema>;

/** Fixed, code-built guest message. Never model text (guest-visible output stays deterministic). */
export function maintenanceGuestNote(scheduledOn: string, todayYmd = manilaTodayYmd()): string {
  const date = new Date(`${scheduledOn}T12:00:00+08:00`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Manila',
  });
  return scheduledOn === todayYmd
    ? `Thanks for letting us know. We're on it and have scheduled a fix for today (${date}).`
    : `Thanks for letting us know. We've scheduled a fix for ${date}.`;
}

function isCodeBuiltGuestNote(note: string, scheduledOn: string): boolean {
  return (
    note === maintenanceGuestNote(scheduledOn, scheduledOn) ||
    note === maintenanceGuestNote(scheduledOn, '')
  );
}

async function propertyBlocker(propertyId: string): Promise<string | null> {
  const { data } = await createServiceClient()
    .from('properties')
    .select('id, archived_at')
    .eq('id', propertyId)
    .maybeSingle();
  if (!data) return 'property_missing';
  if (data.archived_at) return 'property_archived';
  return null;
}

const maintenanceCreateItem: AgentActionDef<MaintenanceCreateItemPayload> = {
  type: 'maintenance.create_item',
  label: 'maintenance item',
  risk: 'low',
  autoAllowed: true,
  permission: 'maintenance.reminders:add',
  undoPermission: 'maintenance.reminders:delete',
  viewPermission: 'maintenance:view',
  revisable: true,
  planFeature: 'aiDashboardAssistant',
  schema: maintenanceCreateItemSchema,
  targetLabel: (p) => p.label,
  normalizeEdit(previous, next) {
    if (!next.notify_guest) return next;
    const noteUntouched = (next.guest_note ?? '') === (previous.guest_note ?? '');
    const dateChanged = next.scheduled_on !== previous.scheduled_on;
    if ((noteUntouched && dateChanged) || !next.guest_note?.trim()) {
      return { ...next, guest_note: maintenanceGuestNote(next.scheduled_on) };
    }
    return next;
  },
  refreshForToday(payload, todayYmd) {
    const scheduledOn = payload.scheduled_on < todayYmd ? todayYmd : payload.scheduled_on;
    const note = payload.guest_note ?? '';
    if (!payload.notify_guest || (note && !isCodeBuiltGuestNote(note, payload.scheduled_on))) {
      return { ...payload, scheduled_on: scheduledOn };
    }
    return {
      ...payload,
      scheduled_on: scheduledOn,
      guest_note: maintenanceGuestNote(scheduledOn, todayYmd),
    };
  },
  preconditions: (_payload, { propertyId }) => propertyBlocker(propertyId),
  async execute(payload, ctx) {
    const { row, created_count } = await createMaintenanceItem(
      {
        propertyId: ctx.propertyId,
        label: payload.label,
        category: payload.category,
        scheduled_on: payload.scheduled_on,
        notes: payload.notes ?? null,
        recurrence_interval: payload.recurrence_interval ?? null,
        priority: payload.priority,
        source_suggestion_id: ctx.suggestionId,
      },
      ctx.approver?.email ?? 'ai_agent'
    );
    await logActivity({
      action: 'maintenance.task_created',
      organizationId: ctx.organizationId,
      propertyId: ctx.propertyId,
      actor: ctx.approver?.actor ?? {
        actorType: 'ai_assistant',
        source: 'ai_assistant',
        displayName: 'AI agent',
      },
      targetId: row.id,
      targetLabel: row.label,
      metadata: {
        via: 'agent',
        suggestion_id: ctx.suggestionId,
        prepared_by: 'ai_agent',
        approved_by: ctx.approver?.userId ?? null,
        priority: payload.priority,
        created_count,
      },
    });
    return {
      maintenance_item_id: row.id,
      created_count,
      recurrence_series_id: row.recurrence_series_id,
    };
  },
  async undo(result) {
    const id = typeof result.maintenance_item_id === 'string' ? result.maintenance_item_id : null;
    if (!id) return false;
    const { data } = await createServiceClient()
      .from('maintenance_items')
      .select('id, completed_at, recurrence_series_id')
      .eq('id', id)
      .maybeSingle();
    if (!data || data.completed_at) return false;
    if (data.recurrence_series_id) {
      const { count } = await createServiceClient()
        .from('maintenance_items')
        .select('id', { count: 'exact', head: true })
        .eq('recurrence_series_id', data.recurrence_series_id)
        .not('completed_at', 'is', null);
      if ((count ?? 0) > 0) return false;
    }
    await deleteMaintenanceItem(id, data.recurrence_series_id ? 'all' : 'this');
    return true;
  },
};

export const memoryRememberSchema = z
  .object({
    content: z.string().transform((value, ctx) => {
      const text = normalizeMemoryContent(value);
      if (text === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `A note needs ${MEMORY_CONTENT_MIN} to ${MEMORY_CONTENT_MAX} characters`,
        });
        return z.NEVER;
      }
      return text;
    }),
    kind: z.enum(MEMORY_KINDS),
  })
  .strict();

export type MemoryRememberPayload = z.infer<typeof memoryRememberSchema>;

export const sameNoteKey = (content: string) => content.replace(/\s+/g, ' ').trim().toLowerCase();

/** True when the property, or its whole organization, already has an active note with this text. */
export async function propertyHasNote(
  target: { organizationId: string; propertyId: string },
  content: string
): Promise<boolean> {
  const key = sameNoteKey(content);
  const { data, error } = await createServiceClient()
    .from('agent_memories')
    .select('content')
    .eq('organization_id', target.organizationId)
    .eq('status', 'active')
    .or(
      `scope_type.eq.organization,and(scope_type.eq.property,property_id.eq.${target.propertyId})`
    )
    .limit(MAX_ACTIVE_MEMORIES_PER_ORG);
  if (error) throw new Error(`agent_memories lookup: ${error.message}`);
  return (data ?? []).some((row) => sameNoteKey(String(row.content)) === key);
}

export const MEMORY_LIMIT_MESSAGE = `You can keep up to ${MAX_ACTIVE_MEMORIES_PER_ORG} notes. Remove one in Settings first.`;

/** Org leaf for saving AI notes, the same one the notes card in Org settings needs. */
export const AI_NOTES_PERMISSION: OrgPermissionId = 'org.settings.aiAssistant:edit';

/** Notes never run alone (`autoAllowed: false`), so a host is always behind the change. */
function noteApprover(ctx: AgentExecutionContext): NonNullable<AgentExecutionContext['approver']> {
  if (!ctx.approver) throw new Error('memory.remember runs only on a host decision');
  return ctx.approver;
}

async function logNoteChange(
  ctx: AgentExecutionContext,
  host: NonNullable<AgentExecutionContext['approver']>,
  memoryId: string,
  change: 'added' | 'archived',
  kind: string
) {
  await logActivity({
    action: 'agent.memory_changed',
    organizationId: ctx.organizationId,
    propertyId: ctx.propertyId,
    actor: host.actor,
    targetType: 'agent_memory',
    targetId: memoryId,
    targetLabel: 'an AI note',
    metadata: { change, scope: 'property', kind, via: 'agent', suggestion_id: ctx.suggestionId },
  });
}

const memoryRemember: AgentActionDef<MemoryRememberPayload> = {
  type: 'memory.remember',
  label: 'note',
  risk: 'low',
  autoAllowed: false,
  permission: 'maintenance.reminders:add',
  undoPermission: 'maintenance.reminders:delete',
  viewPermission: 'maintenance:view',
  orgPermission: AI_NOTES_PERMISSION,
  revisable: false,
  planFeature: 'aiDashboardAssistant',
  schema: memoryRememberSchema,
  targetLabel: (p) => p.content,
  async preconditions(payload, target) {
    const blocker = await propertyBlocker(target.propertyId);
    if (blocker) return blocker;
    return (await propertyHasNote(target, payload.content)) ? 'memory_exists' : null;
  },
  async hold(_payload, { organizationId }) {
    if ((await countActiveMemories(organizationId)) < MAX_ACTIVE_MEMORIES_PER_ORG) return null;
    return { code: 'memory_limit', message: MEMORY_LIMIT_MESSAGE };
  },
  holdOnError: (err) =>
    err instanceof AgentMemoryError && err.code === 'limit_reached'
      ? { code: 'memory_limit', message: MEMORY_LIMIT_MESSAGE }
      : null,
  async execute(payload, ctx) {
    const host = noteApprover(ctx);
    const row = await createAgentMemory({
      organizationId: ctx.organizationId,
      scope: 'property',
      propertyId: ctx.propertyId,
      conversationId: null,
      kind: payload.kind,
      content: payload.content,
      userId: host.userId,
    });
    await logNoteChange(ctx, host, row.id, 'added', payload.kind);
    return { memory_id: row.id };
  },
  async undo(result, ctx) {
    const id = typeof result.memory_id === 'string' ? result.memory_id : null;
    if (!id) return false;
    const host = noteApprover(ctx);
    try {
      const row = await archiveAgentMemory({
        organizationId: ctx.organizationId,
        id,
        userId: host.userId,
      });
      await logNoteChange(ctx, host, row.id, 'archived', row.kind);
      return true;
    } catch (err) {
      if (err instanceof AgentMemoryError && err.code === 'not_found') return false;
      throw err;
    }
  },
};

const REGISTRY: Record<AgentActionType, AgentActionDef<unknown>> = {
  'maintenance.create_item': maintenanceCreateItem as AgentActionDef<unknown>,
  'memory.remember': memoryRemember as AgentActionDef<unknown>,
};

export function getAgentAction(type: AgentActionType): AgentActionDef<unknown> {
  return REGISTRY[type];
}

export type ValidatedPayload =
  { ok: true; payload: Record<string, unknown> } | { ok: false; issues: string[] };

/** Validates an edited payload and re-derives the fields code owns (see `normalizeEdit`). */
export function validateAgentEdit(
  type: AgentActionType,
  previous: unknown,
  payload: unknown
): ValidatedPayload {
  const validated = validateAgentPayload(type, payload);
  const normalize = REGISTRY[type].normalizeEdit;
  if (!validated.ok || !normalize) return validated;
  return { ok: true, payload: normalize(previous, validated.payload) as Record<string, unknown> };
}

export function refreshAgentPayloadForToday(
  type: AgentActionType,
  payload: Record<string, unknown>,
  todayYmd: string
): Record<string, unknown> {
  const refresh = REGISTRY[type].refreshForToday;
  const parsed = REGISTRY[type].schema.safeParse(payload);
  if (!refresh || !parsed.success) return payload;
  return refresh(parsed.data, todayYmd) as Record<string, unknown>;
}

export function validateAgentPayload(type: AgentActionType, payload: unknown): ValidatedPayload {
  const parsed = REGISTRY[type].schema.safeParse(payload);
  if (parsed.success) return { ok: true, payload: parsed.data as Record<string, unknown> };
  return {
    ok: false,
    issues: parsed.error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`),
  };
}
