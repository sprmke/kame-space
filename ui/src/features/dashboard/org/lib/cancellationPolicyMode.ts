import {
  DEFAULT_RESCHEDULE_WINDOW_DAYS,
  buildCancellationPreset,
  type CancellationPolicy,
  type CancellationPresetId,
} from '@/features/dashboard/org/lib/cancellationPolicy';

/** The three answers on the Cancellation policy sheet. */
export type CancellationPolicyMode = 'refund' | 'reschedule' | 'none';

export function cancellationPolicyModeOf(policy: CancellationPolicy): CancellationPolicyMode {
  if (policy.presetId === 'non_refundable') return 'none';
  return policy.remedy === 'reschedule' ? 'reschedule' : 'refund';
}

/**
 * Switch the remedy without losing the deadline schedule.
 *
 * - Refund and Date change share the same preset and custom tiers.
 * - No refund is the `non_refundable` preset; switching back restores the last
 *   deadline preset the host had (`fallbackPreset`).
 * - `remedy` is only written for Date change, so a Refund policy stores exactly
 *   the shape it did before this feature existed.
 */
export function cancellationPolicyWithMode(
  policy: CancellationPolicy,
  mode: CancellationPolicyMode,
  fallbackPreset: CancellationPresetId
): CancellationPolicy {
  if (mode === 'none') return buildCancellationPreset('non_refundable');

  const presetId: CancellationPresetId =
    policy.presetId === 'non_refundable'
      ? fallbackPreset === 'non_refundable'
        ? 'moderate'
        : fallbackPreset
      : policy.presetId;

  const extras: Record<string, unknown> = {
    tiers: policy.tiers,
    fallbackRefundPercent: policy.fallbackRefundPercent,
    ...(policy.legacyTitle ? { legacyTitle: policy.legacyTitle } : {}),
    ...(policy.legacyDescription ? { legacyDescription: policy.legacyDescription } : {}),
    ...(policy.needsReview ? { needsReview: true } : {}),
  };
  if (mode === 'reschedule') {
    extras.remedy = 'reschedule';
    extras.rescheduleWindowDays = policy.rescheduleWindowDays ?? DEFAULT_RESCHEDULE_WINDOW_DAYS;
    if (policy.rescheduleFeePhp) extras.rescheduleFeePhp = policy.rescheduleFeePhp;
  }
  return buildCancellationPreset(presetId, extras);
}

/**
 * Leaving "No refund" restores the exact policy the host had, including a custom
 * schedule. Restoring only the preset id would drop the tiers.
 */
export function cancellationPolicyFromNone(
  lastPolicy: CancellationPolicy | null,
  mode: Exclude<CancellationPolicyMode, 'none'>
): CancellationPolicy {
  const base = lastPolicy ?? buildCancellationPreset('moderate');
  return cancellationPolicyWithMode(base, mode, base.presetId);
}
