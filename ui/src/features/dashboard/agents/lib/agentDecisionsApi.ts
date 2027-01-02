import type { AgentMemoryKind } from '@/features/dashboard/agents/lib/agentMemoriesApi';
import { callEdgeFunction, type EdgeCallError } from '@/features/dashboard/org/lib/edgeClient';

export type DecisionStatus =
  | 'pending'
  | 'executing'
  | 'executed'
  | 'auto_executed'
  | 'declined'
  | 'expired'
  | 'failed'
  | 'superseded'
  | 'undone';

export type DecisionPriority = 'urgent' | 'high' | 'normal' | 'low';
export type DecisionCertainty = 'clear' | 'likely' | 'unsure';
export type DecisionFilter = 'pending' | 'done' | 'declined';
export type DeclineReason =
  'not_an_issue' | 'already_handled' | 'duplicate' | 'wrong_details' | 'other';
export type AutonomyMode = 'off' | 'suggest' | 'auto';
export type AgentActionType = 'maintenance.create_item' | 'memory.remember';

export type DecisionEvidence = {
  kind: 'message' | 'maintenance_item' | 'guest_report';
  excerpt?: string | null;
  conversationId?: string | null;
  messageId?: string | null;
  maintenanceItemId?: string | null;
  at?: string | null;
};

export type MaintenanceDecisionPayload = {
  label: string;
  category: string;
  priority: DecisionPriority;
  scheduled_on: string;
  notes?: string | null;
  recurrence_interval?: string | null;
  conversation_id?: string | null;
  notify_guest?: boolean;
  guest_note?: string | null;
};

export type MemoryDecisionPayload = {
  content: string;
  kind: AgentMemoryKind;
};

/** What the caller may do with this decision, from their permissions on its property. */
export type DecisionCapabilities = {
  decide: boolean;
  undo: boolean;
  openChat: boolean;
  messageGuest: boolean;
};

type DecisionBase = {
  id: string;
  propertyId: string | null;
  skillId: string;
  status: DecisionStatus;
  title: string;
  summary: string | null;
  rationale: string | null;
  priority: DecisionPriority;
  certainty: DecisionCertainty;
  payloadVersion: number;
  evidence: DecisionEvidence[];
  edited: boolean;
  revisionCount: number;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionReason: DeclineReason | null;
  result: Record<string, unknown> | null;
  undoUntil: string | null;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
  can: DecisionCapabilities;
};

export type MaintenanceDecision = DecisionBase & {
  actionType: 'maintenance.create_item';
  payload: MaintenanceDecisionPayload;
};

export type MemoryDecision = DecisionBase & {
  actionType: 'memory.remember';
  payload: MemoryDecisionPayload;
};

export type Decision = MaintenanceDecision | MemoryDecision;

export type DecisionScope = { propertyId: string } | { orgSlug: string };

export type DecisionCounts = {
  enabled: boolean;
  counts: Record<string, number>;
  total: number;
};

function scopeParams(scope: DecisionScope): URLSearchParams {
  return 'propertyId' in scope
    ? new URLSearchParams({ property_id: scope.propertyId })
    : new URLSearchParams({ org_slug: scope.orgSlug });
}

/** In the order the host works them; the server sorts and filters before it cuts the page. */
export type DecisionsPage = { decisions: Decision[]; nextCursor: string | null };

export function fetchDecisions(
  scope: DecisionScope,
  filter: DecisionFilter,
  options: { propertyId?: string | null; cursor?: string | null } = {}
): Promise<DecisionsPage> {
  const params = scopeParams(scope);
  params.set('filter', filter);
  if (options.propertyId) params.set('property_id', options.propertyId);
  if (options.cursor) params.set('cursor', options.cursor);
  return callEdgeFunction<DecisionsPage>(`agent-suggestions?${params}`);
}

export function fetchDecisionCounts(scope: DecisionScope): Promise<DecisionCounts> {
  const params = scopeParams(scope);
  params.set('counts', '1');
  return callEdgeFunction<DecisionCounts>(`agent-suggestions?${params}`);
}

export type ShownApproval = { scheduled_on: string; guest_note: string | null };

export type DecideInput =
  | {
      action: 'approve';
      suggestionId: string;
      expectedVersion: number;
      /** The date and guest message on screen; the server refuses to run anything else. */
      shown?: ShownApproval;
      payload?: MaintenanceDecisionPayload | MemoryDecisionPayload;
    }
  | { action: 'decline'; suggestionId: string; reason: DeclineReason; note?: string }
  | { action: 'revise'; suggestionId: string; instruction: string }
  | { action: 'undo'; suggestionId: string };

/** The updated row; `can` stays as listed. A revise also says if it proposed a note. */
export type DecidedRow = (Omit<MaintenanceDecision, 'can'> | Omit<MemoryDecision, 'can'>) & {
  noteProposed?: boolean;
};

export function decide(input: DecideInput): Promise<DecidedRow> {
  const { suggestionId, ...rest } = input;
  const body: Record<string, unknown> = { ...rest, suggestion_id: suggestionId };
  if (input.action === 'approve') {
    delete body.expectedVersion;
    body.expected_version = input.expectedVersion;
  }
  return callEdgeFunction<DecidedRow>('agent-suggestions', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

/** The decision is not what the host was looking at any more; it is still waiting. */
export function isChangedDecision(error: unknown): boolean {
  const code = (error as EdgeCallError | null)?.code;
  return code === 'changed' || code === 'stale';
}

/** Version a failed approve left behind after saving this host's own edit, else null. */
export function savedDraftVersion(error: unknown): number | null {
  const details = (error as EdgeCallError | null)?.details as
    { payloadVersion?: unknown } | undefined;
  return typeof details?.payloadVersion === 'number' ? details.payloadVersion : null;
}

export type AgentActionStats = {
  prepared: number;
  approvedUnchanged: number;
  approvedEdited: number;
  declined: number;
  autoDone: number;
  undone: number;
  waiting: number;
  canPromote: boolean;
};

export type AgentSettings = {
  organizationId: string;
  enabled: boolean;
  autonomy: Partial<Record<AgentActionType, AutonomyMode>>;
  notifyGuest: boolean;
  disabledPropertyIds: string[];
  updatedAt: string | null;
};

export type AgentSettingsResponse = {
  settings: AgentSettings;
  planEligible: boolean;
  aiBlocker: string | null;
  actions: { type: AgentActionType; label: string; risk: string; autoAllowed: boolean }[];
  stats: Partial<Record<AgentActionType, AgentActionStats>>;
};

export type AgentSettingsPatch = Partial<
  Pick<AgentSettings, 'enabled' | 'autonomy' | 'notifyGuest' | 'disabledPropertyIds'>
> & {
  /** The `updatedAt` on screen; the server refuses a save made on an older one. */
  expectedUpdatedAt: string | null;
};

export function fetchAgentSettings(orgSlug: string): Promise<AgentSettingsResponse> {
  return callEdgeFunction<AgentSettingsResponse>(
    `agent-settings?${new URLSearchParams({ org_slug: orgSlug })}`
  );
}

export function patchAgentSettings(
  orgSlug: string,
  patch: AgentSettingsPatch
): Promise<{ settings: AgentSettings }> {
  return callEdgeFunction<{ settings: AgentSettings }>(
    `agent-settings?${new URLSearchParams({ org_slug: orgSlug })}`,
    { method: 'PATCH', body: JSON.stringify(patch) }
  );
}
