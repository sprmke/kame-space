/**
 * Cancellation policy engine — canonical server source.
 *
 * One tiered schedule drives every preset and every custom policy. The policy a
 * guest saw is snapshotted onto the booking and the refund calculator reads the
 * snapshot only.
 *
 * Deliberately simple: no grace-window switch, no per-fee rules, no instant vs
 * request choice, no host note. The percentage always applies to what the guest
 * actually paid, and the balance-paid rule decides instant vs request.
 *
 * Mirror: ui/src/features/dashboard/org/lib/cancellationPolicy.ts
 * Plan:   docs/workflow/in-progress/cancellation-policy-and-process.md
 */

export const CANCELLATION_POLICY_VERSION = 2 as const;
export const CANCELLATION_POLICY_MAX_TIERS = 5;

/** New check-in windows a Date change policy can offer, in days. */
/** `0` means no limit: any new check-in date. */
export const RESCHEDULE_WINDOW_DAYS = [30, 60, 90, 120, 150, 180, 365, 0] as const;
export const DEFAULT_RESCHEDULE_WINDOW_DAYS = 180;

export type CancellationRemedy = 'refund' | 'reschedule';

export type CancellationPresetId =
  | 'flexible'
  | 'moderate'
  | 'standard'
  | 'limited'
  | 'firm'
  | 'non_refundable'
  | 'custom';

export type CancellationTier = {
  /** "Cancel at least `daysBefore` days before check-in …" */
  daysBefore: number;
  /** … "→ `refundPercent`% of what you paid." */
  refundPercent: number;
};

export type CancellationPolicy = {
  version: typeof CANCELLATION_POLICY_VERSION;
  presetId: CancellationPresetId;
  /** Sorted most generous first (highest `daysBefore` first). */
  tiers: CancellationTier[];
  /** Percent refunded when no tier matches. 0 for every preset and the builder. */
  fallbackRefundPercent: number;
  /**
   * Absent means `'refund'`. Only written for `'reschedule'`, so policies,
   * snapshots and hashes stored before Date change existed stay byte-identical.
   */
  remedy?: 'reschedule';
  /** Only with `remedy: 'reschedule'`. See `RESCHEDULE_WINDOW_DAYS`. */
  rescheduleWindowDays?: number;
  /** Only with `remedy: 'reschedule'`. Flat fee in pesos on top of any percent fee. Absent means none. */
  rescheduleFeePhp?: number;
  /** Legacy free-text title, preserved for display. */
  legacyTitle?: string;
  /** Legacy free-text description, preserved for display. */
  legacyDescription?: string;
  /** Migrated free text: the host must finish setup before this drives money. */
  needsReview?: boolean;
};

export type CancellationPolicySnapshot = {
  policy: CancellationPolicy | null;
  capturedAt: string;
  capturedFrom: 'guest_form' | 'form_completion' | 'import' | 'external' | 'backfill' | 'admin';
  propertyPolicyVersionId: string | null;
  rendered: {
    title: string;
    description: string;
    shortLabel: string;
  };
  hash: string;
  externalSource?: string | null;
  unset?: boolean;
};

export type CancellationTimelineRow = {
  daysBefore: number;
  refundPercent: number;
  label: string;
};

export type ResolvedCancellationPolicyDisplay = {
  presetId: CancellationPresetId | 'unset';
  title: string;
  description: string;
  tone: 'positive' | 'neutral' | 'warning';
  showListingHighlight: boolean;
  shortLabel: string;
  timeline: CancellationTimelineRow[];
  fallbackRefundPercent: number;
  /** `'refund'` (default) or `'reschedule'` (Date change). */
  remedy: CancellationRemedy;
  /** Date change only: days the guest has to move the stay. `0` means no limit. */
  windowDays: number | null;
  /** Date change only: flat reschedule fee in pesos. */
  rescheduleFeePhp?: number;
  needsReview: boolean;
  unset: boolean;
};

export const CANCELLATION_PRESETS: {
  id: CancellationPresetId;
  label: string;
  summary: string;
  rescheduleSummary: string;
  recommended?: boolean;
}[] = [
  {
    id: 'flexible',
    label: 'Flexible',
    summary: 'Full refund of what the guest paid up to 1 day before check-in.',
    rescheduleSummary: 'Free to reschedule until 1 day before check-in.',
  },
  {
    id: 'moderate',
    label: 'Moderate',
    summary: 'Full refund of what the guest paid up to 3 days before check-in.',
    rescheduleSummary: 'Free to reschedule until 3 days before check-in.',
    recommended: true,
  },
  {
    id: 'standard',
    label: 'Standard',
    summary: 'Full refund of what the guest paid up to 5 days before check-in.',
    rescheduleSummary: 'Free to reschedule until 5 days before check-in.',
  },
  {
    id: 'limited',
    label: 'Limited',
    summary: 'Full refund of what the guest paid up to 7 days before check-in.',
    rescheduleSummary: 'Free to reschedule until 7 days before check-in.',
  },
  {
    id: 'firm',
    label: 'Firm',
    summary: 'Full refund of what the guest paid up to 14 days before, 50% up to 7 days before.',
    rescheduleSummary: 'Free until 14 days before check-in, then a 50% fee until 7 days before.',
  },
  {
    id: 'non_refundable',
    label: 'Non-refundable',
    summary: 'No refund of what the guest paid after booking.',
    rescheduleSummary: 'No refund and no rescheduling after booking.',
  },
  {
    id: 'custom',
    label: 'Custom',
    summary: 'Build your own refund schedule.',
    rescheduleSummary: 'Set your own reschedule deadlines and fees.',
  },
];

/** The preset sentence for the mode the host is editing. */
export function cancellationPresetSummary(
  presetId: CancellationPresetId,
  remedy: CancellationRemedy = 'refund'
): string {
  const preset = CANCELLATION_PRESETS.find((entry) => entry.id === presetId);
  if (!preset) return '';
  return remedy === 'reschedule' ? preset.rescheduleSummary : preset.summary;
}

/** Coerce a stored window to one of the allowed choices. Invalid values become 180. */
export function normalizeRescheduleWindowDays(value: unknown): number {
  const n =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim() !== ''
        ? Number(value)
        : Number.NaN;
  return (RESCHEDULE_WINDOW_DAYS as readonly number[]).includes(n)
    ? n
    : DEFAULT_RESCHEDULE_WINDOW_DAYS;
}

/** Flat reschedule fee in whole pesos, 0 to 100,000. */
export function normalizeRescheduleFeePhp(value: unknown): number {
  const n =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim() !== ''
        ? Number(value)
        : Number.NaN;
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(100000, Math.round(n));
}

/** Plain words for a window: "30 days", "180 days" or "any date". */
export function rescheduleWindowLabel(days: number | null | undefined): string {
  if (!days) return 'any date';
  return Math.abs(days) === 1 ? '1 day' : `${days} days`;
}

const PRESET_IDS = new Set<CancellationPresetId>(
  CANCELLATION_PRESETS.map((preset) => preset.id)
);

const PRESET_DEFINITIONS: Record<
  Exclude<CancellationPresetId, 'custom'>,
  { tiers: CancellationTier[]; fallbackRefundPercent: number }
> = {
  flexible: { tiers: [{ daysBefore: 1, refundPercent: 100 }], fallbackRefundPercent: 0 },
  moderate: { tiers: [{ daysBefore: 3, refundPercent: 100 }], fallbackRefundPercent: 0 },
  standard: { tiers: [{ daysBefore: 5, refundPercent: 100 }], fallbackRefundPercent: 0 },
  limited: { tiers: [{ daysBefore: 7, refundPercent: 100 }], fallbackRefundPercent: 0 },
  firm: {
    tiers: [
      { daysBefore: 14, refundPercent: 100 },
      { daysBefore: 7, refundPercent: 50 },
    ],
    fallbackRefundPercent: 0,
  },
  non_refundable: { tiers: [], fallbackRefundPercent: 0 },
};

function readString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function readNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** Sort most generous first, drop duplicates, and clamp. */
export function normalizeCancellationTiers(raw: unknown): CancellationTier[] {
  if (!Array.isArray(raw)) return [];
  const byDay = new Map<number, CancellationTier>();
  for (const row of raw.slice(0, CANCELLATION_POLICY_MAX_TIERS * 2)) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
    const entry = row as Record<string, unknown>;
    const days = readNumber(entry.daysBefore);
    const percent = readNumber(entry.refundPercent);
    if (days == null || percent == null) continue;
    const daysBefore = clampInt(days, 0, 365);
    const refundPercent = clampInt(percent, 0, 100);
    byDay.set(daysBefore, { daysBefore, refundPercent });
  }
  return [...byDay.values()]
    .sort((a, b) => b.daysBefore - a.daysBefore)
    .slice(0, CANCELLATION_POLICY_MAX_TIERS);
}

/**
 * Date change extras. Only `'reschedule'` (plus its window) is ever written; a
 * non-refundable policy cannot also be reschedulable.
 */
function readRemedyExtras(
  input: Record<string, unknown> | undefined,
  presetId: CancellationPresetId
): Pick<CancellationPolicy, 'remedy' | 'rescheduleWindowDays' | 'rescheduleFeePhp'> {
  if (!input || input.remedy !== 'reschedule' || presetId === 'non_refundable') return {};
  const flatFee = normalizeRescheduleFeePhp(input.rescheduleFeePhp);
  return {
    remedy: 'reschedule',
    rescheduleWindowDays: normalizeRescheduleWindowDays(input.rescheduleWindowDays),
    ...(flatFee > 0 ? { rescheduleFeePhp: flatFee } : {}),
  };
}

function buildPresetPolicy(
  presetId: Exclude<CancellationPresetId, 'custom'>,
  extras?: Record<string, unknown>
): CancellationPolicy {
  const def = PRESET_DEFINITIONS[presetId];
  return {
    version: CANCELLATION_POLICY_VERSION,
    presetId,
    tiers: def.tiers.map((tier) => ({ ...tier })),
    fallbackRefundPercent: def.fallbackRefundPercent,
    ...readRemedyExtras(extras, presetId),
  };
}

/** Build a fresh policy from a preset id (used by the settings UI and seeds). */
export function buildCancellationPreset(
  presetId: CancellationPresetId,
  input?: Record<string, unknown>
): CancellationPolicy {
  if (presetId !== 'custom') return buildPresetPolicy(presetId, input);
  return {
    version: CANCELLATION_POLICY_VERSION,
    presetId: 'custom',
    tiers: normalizeCancellationTiers(input?.tiers),
    fallbackRefundPercent: 0,
    ...readRemedyExtras(input, presetId),
  };
}

/** Legacy v1 settings shape (still in production rows). */
type LegacyCancellationPolicy = {
  type?: unknown;
  daysBeforeCheckIn?: unknown;
  partialRefundPercent?: unknown;
  customTitle?: unknown;
  customDescription?: unknown;
};

function normalizeLegacyDays(value: number | undefined): number {
  if (value && value > 0) return clampInt(value, 0, 365);
  return 7;
}

function normalizeLegacyPercent(value: number | undefined): number {
  if (value && value > 0) return clampInt(value, 0, 100);
  return 50;
}

function mapLegacyPolicy(raw: LegacyCancellationPolicy): CancellationPolicy | null {
  const type = readString(raw.type);
  if (!type) return null;

  switch (type) {
    case 'grace_period':
      // The old "free cancellation within N hours of booking" cannot be
      // represented by a simple deadline. Flexible is the closest simple
      // preset; hosts can pick a stricter one.
      return buildCancellationPreset('flexible');
    case 'full_before_checkin':
      return buildCancellationPreset('custom', {
        tiers: [{ daysBefore: normalizeLegacyDays(readNumber(raw.daysBeforeCheckIn)), refundPercent: 100 }],
      });
    case 'moderate':
      return buildCancellationPreset('custom', {
        tiers: [{ daysBefore: normalizeLegacyDays(readNumber(raw.daysBeforeCheckIn)), refundPercent: 100 }],
      });
    case 'partial_before_checkin':
      return buildCancellationPreset('custom', {
        tiers: [
          {
            daysBefore: normalizeLegacyDays(readNumber(raw.daysBeforeCheckIn)),
            refundPercent: normalizeLegacyPercent(readNumber(raw.partialRefundPercent)),
          },
        ],
      });
    case 'non_refundable':
      return buildCancellationPreset('non_refundable');
    case 'custom': {
      const description = readString(raw.customDescription).trim();
      const title = readString(raw.customTitle).trim();
      return {
        version: CANCELLATION_POLICY_VERSION,
        presetId: 'custom',
        tiers: [],
        fallbackRefundPercent: 0,
        needsReview: true,
        ...(description ? { legacyDescription: description } : {}),
        ...(title ? { legacyTitle: title } : {}),
      };
    }
    default:
      return null;
  }
}

/**
 * Normalize any stored shape to v2. Returns `null` when the property has no
 * policy at all — never a silent default.
 */
export function normalizeCancellationPolicy(raw: unknown): CancellationPolicy | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;

  // v1 rows have `type`; v2 rows have `presetId` + `version`. Anything else is unset.
  if (!('presetId' in input) && !('type' in input)) return null;
  if (!('presetId' in input) && ('type' in input)) {
    return mapLegacyPolicy(input as LegacyCancellationPolicy);
  }

  const presetRaw = readString(input.presetId);
  const presetId = PRESET_IDS.has(presetRaw as CancellationPresetId)
    ? (presetRaw as CancellationPresetId)
    : 'custom';

  if (presetId !== 'custom') return buildPresetPolicy(presetId, input);

  const legacyTitle = readString(input.legacyTitle).trim();
  const legacyDescription = readString(input.legacyDescription).trim();

  return {
    version: CANCELLATION_POLICY_VERSION,
    presetId: 'custom',
    tiers: normalizeCancellationTiers(input.tiers),
    fallbackRefundPercent: clampInt(readNumber(input.fallbackRefundPercent) ?? 0, 0, 100),
    ...readRemedyExtras(input, presetId),
    ...(legacyTitle ? { legacyTitle } : {}),
    ...(legacyDescription ? { legacyDescription } : {}),
    ...(input.needsReview === true ? { needsReview: true } : {}),
  };
}

export function readCancellationPolicyFromSettings(
  settings: Record<string, unknown> | undefined | null
): CancellationPolicy | null {
  return normalizeCancellationPolicy(settings?.cancellationPolicy);
}

export function readCancellationPolicyVersionId(
  settings: Record<string, unknown> | undefined | null
): string | null {
  const value = settings?.cancellationPolicyVersionId;
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function cancellationPolicyEqual(
  a: CancellationPolicy | null,
  b: CancellationPolicy | null
): boolean {
  return stableStringify(a) === stableStringify(b);
}

/** Deterministic JSON so hashes and equality do not depend on key order. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(',')}}`;
}

/** FNV-1a 64-bit, hex. Tamper-evidence only; the DB trigger is the real guard. */
export function cancellationPolicyHash(policy: CancellationPolicy | null): string {
  const input = stableStringify(policy);
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= BigInt(input.charCodeAt(i));
    hash = (hash * prime) & 0xffffffffffffffffn;
  }
  return hash.toString(16).padStart(16, '0');
}


/**
 * True when the policy the guest displayed is no longer the one on file.
 *
 * Empty or whitespace-only values mean the client did not send a version or
 * hash (older client, or a property whose policy predates versioning). They
 * must never count as a mismatch: a missing version id is not evidence that
 * the policy changed.
 */
export function isCancellationPolicyStale(input: {
  clientVersionId?: string | null;
  clientHash?: string | null;
  currentPolicy: CancellationPolicy | null;
  currentVersionId: string | null;
}): boolean {
  const clientVersionId = input.clientVersionId?.trim() || null;
  const currentVersionId = input.currentVersionId?.trim() || null;
  if (clientVersionId && clientVersionId !== currentVersionId) return true;

  const clientHash = input.clientHash?.trim() || null;
  if (clientHash && clientHash !== cancellationPolicyHash(input.currentPolicy)) return true;

  return false;
}

function daysLabel(days: number): string {
  if (days === 0) return 'on check-in day';
  return days === 1 ? '1 day' : `${days} days`;
}

function buildTimeline(policy: CancellationPolicy): CancellationTimelineRow[] {
  return policy.tiers.map((tier) => ({
    daysBefore: tier.daysBefore,
    refundPercent: tier.refundPercent,
    label: `${daysLabel(tier.daysBefore)} before check-in`,
  }));
}

/** Copy for a Reschedulable policy, built from the same tiers. */
function buildRescheduleDisplayCopy(
  timeline: CancellationTimelineRow[],
  legacyTitle?: string,
  windowDays: number | null = null,
  flatFeePhp = 0
): Pick<
  ResolvedCancellationPolicyDisplay,
  'title' | 'description' | 'tone' | 'showListingHighlight' | 'shortLabel'
> {
  const first = timeline[0] ?? null;
  const anyFree = timeline.some((row) => row.refundPercent >= 100) && flatFeePhp <= 0;
  const rows = timeline.map((row) =>
    row.refundPercent >= 100
      ? flatFeePhp > 0
        ? `your payment carries over until ${daysLabel(row.daysBefore)} before check-in`
        : `free to reschedule until ${daysLabel(row.daysBefore)} before check-in`
      : `${100 - row.refundPercent}% reschedule fee until ${daysLabel(row.daysBefore)} before check-in`
  );
  const description =
    rows.length === 0
      ? 'No refunds. Ask your host about rescheduling.'
      : `No refunds. ${rows.join(', ')}, no rescheduling after that. ${
          flatFeePhp > 0 ? `A ₱${flatFeePhp.toLocaleString('en-PH')} reschedule fee applies. ` : ''
        }${
          windowDays === 0
            ? 'The new check-in can be any date.'
            : `The new check-in can be up to ${rescheduleWindowLabel(windowDays ?? DEFAULT_RESCHEDULE_WINDOW_DAYS)} after the original.`
        } Pet, parking and extra fees are paid again for the new dates.`;
  return {
    title: legacyTitle || (anyFree ? 'Free to reschedule' : 'Reschedulable'),
    description,
    tone: 'neutral',
    showListingHighlight: Boolean(first && first.refundPercent >= 100 && flatFeePhp <= 0),
    shortLabel: anyFree ? 'Free to reschedule' : 'Reschedulable',
  };
}

export function resolveCancellationPolicyDisplay(
  policyInput: CancellationPolicy | null | unknown
): ResolvedCancellationPolicyDisplay {
  const policy =
    policyInput === null || policyInput === undefined
      ? null
      : normalizeCancellationPolicy(policyInput);

  if (!policy) {
    return {
      presetId: 'unset',
      title: 'Ask the host about cancellation',
      description: 'This host has not set cancellation terms yet.',
      tone: 'neutral',
      showListingHighlight: false,
      shortLabel: 'Ask the host',
      timeline: [],
      fallbackRefundPercent: 0,
      remedy: 'refund',
      windowDays: null,
      needsReview: false,
      unset: true,
    };
  }

  const timeline = buildTimeline(policy);
  const legacyTitle = policy.legacyTitle?.trim();
  const legacyDescription = policy.legacyDescription?.trim();
  const remedy: CancellationRemedy = policy.remedy === 'reschedule' ? 'reschedule' : 'refund';
  const windowDays =
    remedy === 'reschedule'
      ? normalizeRescheduleWindowDays(policy.rescheduleWindowDays)
      : null;

  if (policy.needsReview) {
    return {
      presetId: 'custom',
      title: legacyTitle || 'Finish setting up your cancellation policy',
      description:
        legacyDescription ||
        'This policy was written as free text. Add refund deadlines so guests see exact terms.',
      tone: 'warning',
      showListingHighlight: false,
      shortLabel: legacyTitle || 'Custom policy',
      timeline,
      fallbackRefundPercent: policy.fallbackRefundPercent,
      remedy: 'refund',
      windowDays: null,
      needsReview: true,
      unset: false,
    };
  }

  if (remedy === 'reschedule') {
    return {
      presetId: policy.presetId,
      ...buildRescheduleDisplayCopy(
        timeline,
        legacyTitle,
        windowDays,
        normalizeRescheduleFeePhp(policy.rescheduleFeePhp)
      ),
      timeline,
      fallbackRefundPercent: policy.fallbackRefundPercent,
      remedy,
      windowDays,
      rescheduleFeePhp: normalizeRescheduleFeePhp(policy.rescheduleFeePhp),
      needsReview: false,
      unset: false,
    };
  }

  switch (policy.presetId) {
    case 'flexible':
      return {
        presetId: policy.presetId,
        title: 'Flexible',
        description: 'Full refund of what you paid up to 1 day before check-in.',
        tone: 'positive',
        showListingHighlight: true,
        shortLabel: 'Free cancellation',
        timeline,
        fallbackRefundPercent: policy.fallbackRefundPercent,
        remedy,
        windowDays,
        needsReview: false,
        unset: false,
      };
    case 'moderate':
      return {
        presetId: policy.presetId,
        title: 'Moderate',
        description: 'Full refund of what you paid up to 3 days before check-in.',
        tone: 'positive',
        showListingHighlight: true,
        shortLabel: 'Free cancellation',
        timeline,
        fallbackRefundPercent: policy.fallbackRefundPercent,
        remedy,
        windowDays,
        needsReview: false,
        unset: false,
      };
    case 'standard':
      return {
        presetId: policy.presetId,
        title: 'Standard',
        description: 'Full refund of what you paid up to 5 days before check-in.',
        tone: 'positive',
        showListingHighlight: true,
        shortLabel: 'Free cancellation',
        timeline,
        fallbackRefundPercent: policy.fallbackRefundPercent,
        remedy,
        windowDays,
        needsReview: false,
        unset: false,
      };
    case 'limited':
      return {
        presetId: policy.presetId,
        title: 'Limited',
        description: 'Full refund of what you paid up to 7 days before check-in.',
        tone: 'positive',
        showListingHighlight: true,
        shortLabel: 'Free cancellation',
        timeline,
        fallbackRefundPercent: policy.fallbackRefundPercent,
        remedy,
        windowDays,
        needsReview: false,
        unset: false,
      };
    case 'firm':
      return {
        presetId: policy.presetId,
        title: 'Firm',
        description: 'Full refund of what you paid up to 14 days before check-in, 50% up to 7 days before.',
        tone: 'neutral',
        showListingHighlight: true,
        shortLabel: 'Partial refund',
        timeline,
        fallbackRefundPercent: policy.fallbackRefundPercent,
        remedy,
        windowDays,
        needsReview: false,
        unset: false,
      };
    case 'non_refundable':
      return {
        presetId: policy.presetId,
        title: 'Non-refundable',
        description: 'No refund of what you paid after the booking is confirmed.',
        tone: 'warning',
        showListingHighlight: false,
        shortLabel: 'Non-refundable',
        timeline,
        fallbackRefundPercent: policy.fallbackRefundPercent,
        remedy,
        windowDays,
        needsReview: false,
        unset: false,
      };
    default: {
      if (timeline.length === 0) {
        return {
          presetId: 'custom',
          title: legacyTitle || 'Cancellation terms',
          description: legacyDescription || 'Contact the host for cancellation terms.',
          tone: 'neutral',
          showListingHighlight: false,
          shortLabel: legacyTitle || 'Custom policy',
          timeline,
          fallbackRefundPercent: policy.fallbackRefundPercent,
          remedy,
          windowDays,
          needsReview: false,
          unset: false,
        };
      }
      const first = timeline[0]!;
      return {
        presetId: 'custom',
        title:
          legacyTitle ||
          (timeline.length === 1
            ? `${first.refundPercent}% of what you paid, ${daysLabel(first.daysBefore)} before check-in`
            : 'Tiered refunds'),
        description:
          legacyDescription ||
          timeline
            .map(
              (row) =>
                `${row.refundPercent}% of what you paid at least ${daysLabel(row.daysBefore)} before check-in`
            )
            .join(', ') +
            (policy.fallbackRefundPercent > 0
              ? `, ${policy.fallbackRefundPercent}% after that.`
              : ', no refund after that.'),
        tone: first.refundPercent >= 100 ? 'positive' : 'neutral',
        showListingHighlight: first.refundPercent >= 100,
        shortLabel: first.refundPercent >= 100 ? 'Free cancellation' : 'Partial refund',
        timeline,
        fallbackRefundPercent: policy.fallbackRefundPercent,
        remedy,
        windowDays,
        needsReview: false,
        unset: false,
      };
    }
  }
}


/** True when the guest gets nothing back at any deadline. */
export function isCancellationPolicyNonRefundable(
  display: ResolvedCancellationPolicyDisplay
): boolean {
  if (display.unset || display.needsReview) return false;
  if (display.remedy === 'reschedule') return true;
  if (display.timeline.length === 0) return display.presetId === 'non_refundable';
  return (
    display.fallbackRefundPercent === 0 &&
    display.timeline.every((row) => row.refundPercent === 0)
  );
}

function readPolicyForHelpers(policyInput: CancellationPolicy | null | unknown) {
  if (policyInput === null || policyInput === undefined) return null;
  return normalizeCancellationPolicy(policyInput);
}

/** True when the guest can get money back under this policy. */
export function allowsGuestRefund(policyInput: CancellationPolicy | null | unknown): boolean {
  const policy = readPolicyForHelpers(policyInput);
  if (!policy || policy.needsReview) return false;
  if (policy.remedy === 'reschedule') return false;
  if (policy.presetId === 'non_refundable') return false;
  return policy.fallbackRefundPercent > 0 || policy.tiers.some((tier) => tier.refundPercent > 0);
}

/** True when the guest may move the booking to new dates under this policy. */
export function allowsGuestDateChange(policyInput: CancellationPolicy | null | unknown): boolean {
  const policy = readPolicyForHelpers(policyInput);
  if (!policy || policy.needsReview) return false;
  if (policy.remedy !== 'reschedule') return false;
  return policy.tiers.some((tier) => tier.refundPercent > 0);
}

/** True when the guest loses what they paid. A Date change policy is non-refundable too. */
export function isNonRefundableForGuest(policyInput: CancellationPolicy | null | unknown): boolean {
  const policy = readPolicyForHelpers(policyInput);
  if (!policy || policy.needsReview) return false;
  if (policy.remedy === 'reschedule') return true;
  return !allowsGuestRefund(policy);
}

/**
 * True when an app bundle predating Date change sent the hash of the same policy
 * without the new fields. Refreshing fixes it; a plain `policy_changed` would not.
 */
export function isCancellationPolicyClientOutdated(input: {
  clientHash?: string | null;
  currentPolicy: CancellationPolicy | null;
}): boolean {
  const clientHash = input.clientHash?.trim() || null;
  const current = input.currentPolicy;
  if (!clientHash || !current || current.remedy !== 'reschedule') return false;
  const withoutDateChange = { ...current };
  delete withoutDateChange.remedy;
  delete withoutDateChange.rescheduleWindowDays;
  delete withoutDateChange.rescheduleFeePhp;
  return (
    cancellationPolicyHash(withoutDateChange) === clientHash &&
    clientHash !== cancellationPolicyHash(current)
  );
}

/** Returns an error message, or null when the policy is valid. */
export function validateCancellationPolicy(policyInput: unknown): string | null {
  const policy = normalizeCancellationPolicy(policyInput);
  if (!policy) return 'Choose a cancellation policy';

  if (policy.presetId !== 'custom') return null;
  if (policy.needsReview) return null;

  if (policy.tiers.length === 0) {
    return policy.remedy === 'reschedule'
      ? 'Add at least one deadline where the payment carries over'
      : 'Add at least one refund deadline';
  }
  if (policy.remedy === 'reschedule' && !policy.tiers.some((tier) => tier.refundPercent > 0)) {
    return 'Add at least one deadline where the payment carries over';
  }

  let previousDays = Number.POSITIVE_INFINITY;
  let previousPercent = 101;
  for (const tier of policy.tiers) {
    if (tier.daysBefore >= previousDays) {
      return 'Refund deadlines must be different and listed from furthest to closest';
    }
    if (tier.refundPercent > previousPercent) {
      return 'Refund percent cannot increase closer to check-in';
    }
    previousDays = tier.daysBefore;
    previousPercent = tier.refundPercent;
  }

  const last = policy.tiers[policy.tiers.length - 1]!;
  if (policy.fallbackRefundPercent > last.refundPercent) {
    return 'The fallback refund cannot be higher than the closest deadline';
  }

  return null;
}

export function cancellationPolicyToSettingsPatch(
  policy: CancellationPolicy | null
): Record<string, unknown> {
  return {
    cancellationPolicy: policy ? normalizeCancellationPolicy(policy) : null,
  };
}

/** Build the immutable booking-time snapshot. */
export function buildCancellationPolicySnapshot(input: {
  policy: CancellationPolicy | null;
  capturedFrom: CancellationPolicySnapshot['capturedFrom'];
  propertyPolicyVersionId?: string | null;
  capturedAt?: string;
  externalSource?: string | null;
}): CancellationPolicySnapshot {
  const display = resolveCancellationPolicyDisplay(input.policy);
  const capturedAt = input.capturedAt ?? new Date().toISOString();
  return {
    policy: input.policy,
    capturedAt,
    capturedFrom: input.capturedFrom,
    propertyPolicyVersionId: input.propertyPolicyVersionId ?? null,
    rendered: {
      title: display.title,
      description: display.description,
      shortLabel: display.shortLabel,
    },
    hash: cancellationPolicyHash(input.policy),
    ...(input.externalSource ? { externalSource: input.externalSource } : {}),
    ...(input.policy === null ? { unset: true } : {}),
  };
}

export function readCancellationPolicySnapshot(raw: unknown): CancellationPolicySnapshot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;
  const policy = normalizeCancellationPolicy(input.policy);
  const rendered = (input.rendered ?? {}) as Record<string, unknown>;
  return {
    policy,
    capturedAt: readString(input.capturedAt) || new Date(0).toISOString(),
    capturedFrom:
      input.capturedFrom === 'guest_form' ||
      input.capturedFrom === 'form_completion' ||
      input.capturedFrom === 'import' ||
      input.capturedFrom === 'external' ||
      input.capturedFrom === 'backfill' ||
      input.capturedFrom === 'admin'
        ? input.capturedFrom
        : 'backfill',
    propertyPolicyVersionId: readString(input.propertyPolicyVersionId) || null,
    rendered: {
      title: readString(rendered.title),
      description: readString(rendered.description),
      shortLabel: readString(rendered.shortLabel),
    },
    hash: readString(input.hash),
    ...(readString(input.externalSource) ? { externalSource: readString(input.externalSource) } : {}),
    ...(input.unset === true || policy === null ? { unset: true } : {}),
  };
}
