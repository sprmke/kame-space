import { describe, expect, it } from 'vitest';

import {
  buildCancellationPreset,
  cancellationPolicyHash,
  type CancellationPolicy,
} from '@/features/dashboard/org/lib/cancellationPolicy';
import {
  cancellationPolicyFromNone,
  cancellationPolicyModeOf,
  cancellationPolicyWithMode,
} from '@/features/dashboard/org/lib/cancellationPolicyMode';

describe('cancellation policy modes', () => {
  it('reads the mode from the stored shape', () => {
    expect(cancellationPolicyModeOf(buildCancellationPreset('moderate'))).toBe('refund');
    expect(
      cancellationPolicyModeOf(buildCancellationPreset('moderate', { remedy: 'reschedule' }))
    ).toBe('reschedule');
    expect(cancellationPolicyModeOf(buildCancellationPreset('non_refundable'))).toBe('none');
  });

  it('keeps the preset and tier schedule when switching refund to date change', () => {
    const firm = buildCancellationPreset('firm');
    const dateChange = cancellationPolicyWithMode(firm, 'reschedule', 'firm');

    expect(dateChange.presetId).toBe('firm');
    expect(dateChange.tiers).toEqual(firm.tiers);
    expect(dateChange.remedy).toBe('reschedule');
    expect(dateChange.rescheduleWindowDays).toBe(180);
  });

  it('keeps a custom schedule and an explicit window', () => {
    const custom = buildCancellationPreset('custom', {
      tiers: [
        { daysBefore: 20, refundPercent: 100 },
        { daysBefore: 5, refundPercent: 40 },
      ],
      remedy: 'reschedule',
      rescheduleWindowDays: 365,
    });
    const refund = cancellationPolicyWithMode(custom, 'refund', 'custom');
    expect(refund.tiers).toEqual(custom.tiers);
    expect(refund.remedy).toBeUndefined();
    expect(refund.rescheduleWindowDays).toBeUndefined();

    const back = cancellationPolicyWithMode(refund, 'reschedule', 'custom');
    expect(back.rescheduleWindowDays).toBe(180);
    expect(back.tiers).toEqual(custom.tiers);
  });

  it('No refund is the non_refundable preset, and switching back restores the last preset', () => {
    const moderate = buildCancellationPreset('moderate', { remedy: 'reschedule' });
    const none = cancellationPolicyWithMode(moderate, 'none', 'moderate');

    expect(none.presetId).toBe('non_refundable');
    expect(none.tiers).toEqual([]);
    expect(none.remedy).toBeUndefined();

    const restored = cancellationPolicyWithMode(none, 'reschedule', 'moderate');
    expect(restored.presetId).toBe('moderate');
    expect(restored.tiers).toEqual([{ daysBefore: 3, refundPercent: 100 }]);
    expect(restored.remedy).toBe('reschedule');
  });

  it('never writes remedy: undefined, so a refund policy keeps its old hash', () => {
    const policy = buildCancellationPreset('moderate');
    const roundTrip = cancellationPolicyWithMode(policy, 'refund', 'moderate');

    expect(Object.prototype.hasOwnProperty.call(roundTrip, 'remedy')).toBe(false);
    expect(cancellationPolicyHash(roundTrip)).toBe(cancellationPolicyHash(policy));
  });

  it('restores a custom schedule after No refund', () => {
    const custom = buildCancellationPreset('custom', {
      tiers: [
        { daysBefore: 14, refundPercent: 100 },
        { daysBefore: 7, refundPercent: 50 },
      ],
    });
    const none = cancellationPolicyWithMode(custom, 'none', 'custom');
    expect(none.tiers).toEqual([]);

    const restored = cancellationPolicyFromNone(custom, 'refund');
    expect(restored.presetId).toBe('custom');
    expect(restored.tiers).toEqual(custom.tiers);
    expect(restored.remedy).toBeUndefined();

    const dateChange = cancellationPolicyFromNone(custom, 'reschedule');
    expect(dateChange.tiers).toEqual(custom.tiers);
    expect(dateChange.remedy).toBe('reschedule');
  });

  it('falls back to Moderate when the last preset was itself non_refundable', () => {
    const none: CancellationPolicy = buildCancellationPreset('non_refundable');
    const dateChange = cancellationPolicyWithMode(none, 'reschedule', 'non_refundable');
    expect(dateChange.presetId).toBe('moderate');
    expect(dateChange.remedy).toBe('reschedule');
  });
});
