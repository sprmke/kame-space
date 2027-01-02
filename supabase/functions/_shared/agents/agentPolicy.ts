/**
 * Pure policy for the agent platform: autonomy, priority, scheduling, hashing, dedupe.
 * No I/O, so every rule here is unit-tested and shared by the worker and the host API.
 * Plan: docs/workflow/in-progress/agentic-operations-platform.md
 */

import { addDaysYmd } from '../calendarAvailabilityManila.ts';

export const AGENT_ACTION_TYPES = ['maintenance.create_item', 'memory.remember'] as const;
export type AgentActionType = (typeof AGENT_ACTION_TYPES)[number];

export const AUTONOMY_MODES = ['off', 'suggest', 'auto'] as const;
export type AutonomyMode = (typeof AUTONOMY_MODES)[number];

export const AGENT_PRIORITIES = ['urgent', 'high', 'normal', 'low'] as const;
export type AgentPriority = (typeof AGENT_PRIORITIES)[number];

/** Three buckets, never a percentage (LLM confidence numbers are not reproducible). */
export const AGENT_CERTAINTIES = ['clear', 'likely', 'unsure'] as const;
export type AgentCertainty = (typeof AGENT_CERTAINTIES)[number];

export const DECLINE_REASONS = [
  'not_an_issue',
  'already_handled',
  'duplicate',
  'wrong_details',
  'other',
] as const;
export type DeclineReason = (typeof DECLINE_REASONS)[number];

export const DEFAULT_AUTONOMY: Record<AgentActionType, AutonomyMode> = {
  'maintenance.create_item': 'suggest',
  'memory.remember': 'suggest',
};

export function isAgentActionType(value: unknown): value is AgentActionType {
  return typeof value === 'string' && (AGENT_ACTION_TYPES as readonly string[]).includes(value);
}

export function isAutonomyMode(value: unknown): value is AutonomyMode {
  return typeof value === 'string' && (AUTONOMY_MODES as readonly string[]).includes(value);
}

/**
 * The host's chosen mode for one action type. Unknown or missing values fall back to the
 * default, and `auto` is downgraded to `suggest` for action types that may never run alone.
 */
export function resolveAutonomy(
  settingsAutonomy: unknown,
  actionType: AgentActionType,
  autoAllowed: boolean
): AutonomyMode {
  const raw =
    settingsAutonomy && typeof settingsAutonomy === 'object'
      ? (settingsAutonomy as Record<string, unknown>)[actionType]
      : undefined;
  const mode = isAutonomyMode(raw) ? raw : DEFAULT_AUTONOMY[actionType];
  if (mode === 'auto' && !autoAllowed) return 'suggest';
  return mode;
}

/** Only a Clear suggestion may run on its own; anything less waits for the host. */
export function shouldAutoExecute(mode: AutonomyMode, certainty: AgentCertainty): boolean {
  return mode === 'auto' && certainty === 'clear';
}

export type IssueSeverity = 'urgent' | 'high' | 'normal' | 'low';
export type GuestImpact = 'blocks_stay' | 'degrades_stay' | 'cosmetic';

/**
 * Priority from what the guest described. A guest in the unit raises the stakes: a problem that
 * blocks the stay is urgent, one that degrades it is at least high.
 */
export function priorityForIssue(
  severity: IssueSeverity,
  impact: GuestImpact,
  guestInStay: boolean
): AgentPriority {
  if (severity === 'urgent') return 'urgent';
  if (impact === 'blocks_stay') return guestInStay ? 'urgent' : 'high';
  if (impact === 'degrades_stay' && guestInStay) {
    return severity === 'low' ? 'normal' : 'high';
  }
  return severity;
}

const SCHEDULE_OFFSET_DAYS: Record<AgentPriority, number> = {
  urgent: 0,
  high: 1,
  normal: 3,
  low: 7,
};

/** Suggested date for a maintenance item, as a Manila calendar day. */
export function scheduledOnForPriority(priority: AgentPriority, todayYmd: string): string {
  return addDaysYmd(todayYmd, SCHEDULE_OFFSET_DAYS[priority]);
}

/** Stable JSON: object keys sorted at every level, so equal payloads hash equally. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value ?? null);
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v)).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
}

/** SHA-256 of the canonical payload. Approval binds to this exact value. */
export async function payloadHash(payload: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalJson(payload));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Same names as the Maintenance page presets, so an AI-made item files where a host's would. */
export const GUEST_MESSAGE_TRIAGE_SKILL = 'guest_message_triage';
export const GUEST_REPORT_SKILL = 'guest_chat_report';
/** A guest was told their host has it, so these wait for a host instead of expiring. */
export const GUEST_REPORTED_SKILLS = [GUEST_MESSAGE_TRIAGE_SKILL, GUEST_REPORT_SKILL] as const;

export const MAINTENANCE_CATEGORIES = [
  'Plumbing',
  'Electrical',
  'Aircon',
  'Appliance',
  'Cleaning',
  'Pest Control',
  'Repairs',
  'Safety',
  'Amenities',
  'Supplies',
  'Utilities',
  'Other',
] as const;
export type MaintenanceCategory = (typeof MAINTENANCE_CATEGORIES)[number];

const CATEGORY_KEYWORDS: Array<[MaintenanceCategory, RegExp]> = [
  [
    'Plumbing',
    /\b(leak\w*|tulo|tumutulo|faucet|gripo|toilet|inidoro|drain|clog\w*|barado|shower|pipe|sink|flush|water pressure|walang tubig|no water)\b/i,
  ],
  ['Aircon', /\b(aircon|air ?con|a\/c|ac unit|hindi malamig|not cold|aircondition\w*)\b/i],
  [
    'Electrical',
    /\b(outlet|socket|brownout|no power|walang kuryente|breaker|switch|light bulb|ilaw|spark\w*|short circuit)\b/i,
  ],
  [
    'Appliance',
    /\b(fridge|ref|refrigerator|stove|oven|microwave|washer|washing machine|tv|television|water heater|heater|kettle|rice cooker)\b/i,
  ],
  [
    'Pest Control',
    /\b(ipis|cockroach\w*|roach\w*|ants?|langgam|bed ?bugs?|surot|rats?|daga|mice|termites?|anay)\b/i,
  ],
  ['Cleaning', /\b(dirty|madumi|stain\w*|smell\w*|mabaho|smells|mold|amag|trash|basura)\b/i],
  ['Safety', /\b(smoke|fire|sunog|gas leak|carbon monoxide|unsafe|alarm)\b/i],
  ['Utilities', /\b(wifi|wi-fi|internet|signal|cable)\b/i],
  [
    'Repairs',
    /\b(broken|sira|crack\w*|door|pinto|lock|window|bintana|cabinet|bed frame|chair|table)\b/i,
  ],
];

/** Deterministic category guess from free text. Used where no model ran (guest chat tool). */
export function maintenanceCategoryFor(text: string): MaintenanceCategory {
  for (const [category, pattern] of CATEGORY_KEYWORDS) {
    if (pattern.test(text)) return category;
  }
  return 'Other';
}

export function normalizeMaintenanceCategory(value: unknown): MaintenanceCategory {
  if (typeof value !== 'string') return 'Other';
  const match = MAINTENANCE_CATEGORIES.find((c) => c.toLowerCase() === value.trim().toLowerCase());
  return match ?? 'Other';
}

/**
 * One pending maintenance decision per conversation and category: the chat tool and the triage
 * agent can both see the same report, and a second sighting merges instead of duplicating.
 */
export function maintenanceDedupeKey(input: {
  propertyId: string;
  conversationId?: string | null;
  category: MaintenanceCategory;
  fallbackId?: string | null;
}): string {
  const subject = input.conversationId || input.fallbackId || 'none';
  return `maintenance:${input.propertyId}:${subject}:${input.category.toLowerCase().replace(/\s+/g, '_')}`;
}

const TRIVIAL_MESSAGE =
  /^(ok(ay)?|k|thanks?( you)?|thank u|ty|salamat( po)?|noted( po)?|sige( po)?|yes|no|opo|hindi|hi|hello|good (morning|afternoon|evening)|👍|🙏|❤️|😊)[\s.!?]*$/i;

/** Thank-yous, greetings and emoji never need a model call. */
export function isTrivialGuestMessage(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 4) return true;
  return TRIVIAL_MESSAGE.test(trimmed);
}

export type AutonomyStats = {
  decided: number;
  approvedUnchanged: number;
  undone: number;
};

/** Thresholds for suggesting "Do it automatically" (Smashing agentic UX heuristics). */
export const PROMOTION_MIN_DECISIONS = 10;
export const PROMOTION_MIN_UNCHANGED_RATE = 0.85;

export function canSuggestPromotion(stats: AutonomyStats): boolean {
  if (stats.decided < PROMOTION_MIN_DECISIONS) return false;
  if (stats.undone > 0) return false;
  return stats.approvedUnchanged / stats.decided >= PROMOTION_MIN_UNCHANGED_RATE;
}

/** Exponential backoff for a failed event: 30 s, 60 s, 120 s, 240 s, then dead. */
export const MAX_EVENT_ATTEMPTS = 5;

export function retryDelaySeconds(attempts: number): number {
  return Math.min(30 * 2 ** Math.max(attempts - 1, 0), 3600);
}

export const SUGGESTION_TTL_DAYS = 7;
export const UNDO_WINDOW_HOURS = 24;

/** Clip model text for storage; never trust a model to respect a length. */
export function clipText(value: unknown, max: number): string {
  const text = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}
