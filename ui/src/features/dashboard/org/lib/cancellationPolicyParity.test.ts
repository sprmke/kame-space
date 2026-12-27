import { describe, expect, it } from 'vitest';

import * as client from '@/features/dashboard/org/lib/cancellationPolicy';
import * as server from '../../../../../../supabase/functions/_shared/cancellationPolicy';

const RAW_INPUTS: unknown[] = [
  undefined,
  null,
  {},
  { type: 'grace_period', gracePeriodHours: 48 },
  { type: 'full_before_checkin', daysBeforeCheckIn: 7 },
  { type: 'moderate', gracePeriodHours: 72, daysBeforeCheckIn: 5 },
  { type: 'partial_before_checkin', daysBeforeCheckIn: 14, partialRefundPercent: 50 },
  { type: 'non_refundable' },
  { type: 'custom', customTitle: 'Ask us', customDescription: 'Message us.' },
  client.buildCancellationPreset('flexible'),
  client.buildCancellationPreset('moderate'),
  client.buildCancellationPreset('firm'),
  client.buildCancellationPreset('standard'),
  client.buildCancellationPreset('non_refundable'),
  client.buildCancellationPreset('custom', {
    tiers: [
      { daysBefore: 30, refundPercent: 100 },
      { daysBefore: 7, refundPercent: 50 },
      { daysBefore: 2, refundPercent: 25 },
    ],
    fallbackRefundPercent: 0,
  }),
  client.buildCancellationPreset('moderate', { remedy: 'reschedule' }),
  client.buildCancellationPreset('firm', { remedy: 'reschedule', rescheduleWindowDays: 365 }),
  client.buildCancellationPreset('custom', {
    tiers: [
      { daysBefore: 20, refundPercent: 100 },
      { daysBefore: 5, refundPercent: 40 },
    ],
    remedy: 'reschedule',
  }),
  { version: 2, presetId: 'non_refundable', remedy: 'reschedule', tiers: [] },
  { version: 2, presetId: 'moderate', remedy: 'reschedule', rescheduleWindowDays: 45 },
  client.buildCancellationPreset('moderate', {
    remedy: 'reschedule',
    rescheduleWindowDays: 0,
    rescheduleFeePhp: 500,
  }),
  client.buildCancellationPreset('moderate', {
    remedy: 'reschedule',
    rescheduleWindowDays: 30,
    rescheduleFeePhp: -5,
  }),
];

describe('cancellation policy client/server parity', () => {
  it('normalizes every stored shape identically', () => {
    for (const raw of RAW_INPUTS) {
      expect(client.normalizeCancellationPolicy(raw)).toEqual(
        server.normalizeCancellationPolicy(raw)
      );
    }
  });

  it('renders the same display for every shape', () => {
    for (const raw of RAW_INPUTS) {
      expect(client.resolveCancellationPolicyDisplay(raw)).toEqual(
        server.resolveCancellationPolicyDisplay(raw)
      );
    }
  });

  it('validates identically', () => {
    for (const raw of RAW_INPUTS) {
      expect(client.validateCancellationPolicy(raw)).toBe(server.validateCancellationPolicy(raw));
    }
  });

  it('hashes identically', () => {
    for (const raw of RAW_INPUTS) {
      const policy = client.normalizeCancellationPolicy(raw);
      expect(client.cancellationPolicyHash(policy)).toBe(server.cancellationPolicyHash(policy));
    }
  });

  it('flags stale policies identically', () => {
    const policy = client.buildCancellationPreset('moderate');
    const cases = [
      { clientVersionId: '', clientHash: '', currentPolicy: policy, currentVersionId: null },
      { clientVersionId: '  ', currentPolicy: policy, currentVersionId: 'v1' },
      { clientVersionId: 'v1', currentPolicy: policy, currentVersionId: null },
      { clientVersionId: 'v1', currentPolicy: policy, currentVersionId: 'v2' },
      { clientVersionId: 'v1', currentPolicy: policy, currentVersionId: 'v1' },
      { clientHash: 'deadbeef', currentPolicy: policy, currentVersionId: null },
      {
        clientHash: client.cancellationPolicyHash(policy),
        currentPolicy: policy,
        currentVersionId: null,
      },
    ];
    for (const fixture of cases) {
      expect(client.isCancellationPolicyStale(fixture)).toBe(
        server.isCancellationPolicyStale(fixture)
      );
    }
  });

  it('builds identical snapshots', () => {
    const policy = client.buildCancellationPreset('firm');
    const capturedAt = '2026-11-05T00:00:00.000Z';
    expect(
      client.buildCancellationPolicySnapshot({
        policy,
        capturedFrom: 'guest_form',
        propertyPolicyVersionId: 'v1',
        capturedAt,
      })
    ).toEqual(
      server.buildCancellationPolicySnapshot({
        policy,
        capturedFrom: 'guest_form',
        propertyPolicyVersionId: 'v1',
        capturedAt,
      })
    );
  });
});
