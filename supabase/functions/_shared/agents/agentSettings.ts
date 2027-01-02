/**
 * Per-org agent settings: the opt-in switch, per-action autonomy, guest notes, and excluded
 * properties. Off by default: nothing runs until an org owner or admin turns agents on.
 */

import { createServiceClient } from '../orgAuth.ts';
import {
  AGENT_ACTION_TYPES,
  type AgentActionType,
  type AutonomyMode,
  isAutonomyMode,
} from './agentPolicy.ts';

const SETTINGS_COLUMNS =
  'organization_id, enabled, autonomy, notify_guest, disabled_property_ids, updated_at';

export type AgentOrgSettings = {
  organizationId: string;
  enabled: boolean;
  autonomy: Partial<Record<AgentActionType, AutonomyMode>>;
  notifyGuest: boolean;
  disabledPropertyIds: string[];
  updatedAt: string | null;
};

export function defaultAgentOrgSettings(organizationId: string): AgentOrgSettings {
  return {
    organizationId,
    enabled: false,
    autonomy: {},
    notifyGuest: true,
    disabledPropertyIds: [],
    updatedAt: null,
  };
}

/** Keeps only known action types with valid modes, so stored JSON can never widen autonomy. */
export function sanitizeAutonomy(value: unknown): Partial<Record<AgentActionType, AutonomyMode>> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Partial<Record<AgentActionType, AutonomyMode>> = {};
  for (const type of AGENT_ACTION_TYPES) {
    const mode = (value as Record<string, unknown>)[type];
    if (isAutonomyMode(mode)) out[type] = mode;
  }
  return out;
}

function mapRow(row: Record<string, unknown>): AgentOrgSettings {
  return {
    organizationId: String(row.organization_id),
    enabled: row.enabled === true,
    autonomy: sanitizeAutonomy(row.autonomy),
    notifyGuest: row.notify_guest !== false,
    disabledPropertyIds: Array.isArray(row.disabled_property_ids)
      ? (row.disabled_property_ids as unknown[]).map(String)
      : [],
    updatedAt: row.updated_at ? String(row.updated_at) : null,
  };
}

export async function getAgentOrgSettings(organizationId: string): Promise<AgentOrgSettings> {
  const { data, error } = await createServiceClient()
    .from('agent_org_settings')
    .select(SETTINGS_COLUMNS)
    .eq('organization_id', organizationId)
    .maybeSingle();
  if (error) throw new Error(`agent settings read failed: ${error.message}`);
  return data ? mapRow(data as Record<string, unknown>) : defaultAgentOrgSettings(organizationId);
}

/** The settings moved on since this save was prepared. */
export class AgentSettingsConflictError extends Error {
  constructor() {
    super('Someone changed these settings. Check them and save again.');
  }
}

/**
 * Writes only the given fields. With `expectedUpdatedAt` (null: never saved before) the write
 * happens only on that version, so an old screen cannot turn agents back on.
 */
export async function upsertAgentOrgSettings(input: {
  organizationId: string;
  enabled?: boolean;
  autonomy?: Partial<Record<AgentActionType, AutonomyMode>>;
  notifyGuest?: boolean;
  disabledPropertyIds?: string[];
  updatedBy: string;
  expectedUpdatedAt?: string | null;
}): Promise<AgentOrgSettings> {
  const current = await getAgentOrgSettings(input.organizationId);
  const expected = input.expectedUpdatedAt;
  if (expected !== undefined && expected !== current.updatedAt) {
    throw new AgentSettingsConflictError();
  }
  const row = {
    organization_id: input.organizationId,
    enabled: input.enabled ?? current.enabled,
    autonomy: input.autonomy
      ? sanitizeAutonomy({ ...current.autonomy, ...input.autonomy })
      : current.autonomy,
    notify_guest: input.notifyGuest ?? current.notifyGuest,
    disabled_property_ids: input.disabledPropertyIds ?? current.disabledPropertyIds,
    updated_by: input.updatedBy,
    updated_at: new Date().toISOString(),
  };
  const table = createServiceClient().from('agent_org_settings');
  const write =
    expected === undefined
      ? table.upsert(row, { onConflict: 'organization_id' })
      : expected === null
        ? table.insert(row)
        : table.update(row).eq('organization_id', input.organizationId).eq('updated_at', expected);
  const { data, error } = await write.select(SETTINGS_COLUMNS).maybeSingle();
  if (expected !== undefined && (error?.code === '23505' || (!error && !data))) {
    throw new AgentSettingsConflictError();
  }
  if (error) throw new Error(`agent settings write failed: ${error.message}`);
  return mapRow(data as Record<string, unknown>);
}

export function agentsActiveForProperty(
  settings: AgentOrgSettings,
  propertyId: string | null | undefined
): boolean {
  if (!settings.enabled) return false;
  if (propertyId && settings.disabledPropertyIds.includes(propertyId)) return false;
  return true;
}
