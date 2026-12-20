/**
 * Cancellation policy engine — legacy mapping, presets, validation, rendering.
 * Run: deno test --allow-env --allow-net supabase/functions/_shared/cancellationPolicy_test.ts
 */

import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  allowsGuestDateChange,
  allowsGuestRefund,
  buildCancellationPolicySnapshot,
  buildCancellationPreset,
  cancellationPolicyHash,
  DEFAULT_RESCHEDULE_WINDOW_DAYS,
  isCancellationPolicyClientOutdated,
  isCancellationPolicyNonRefundable,
  isCancellationPolicyStale,
  isNonRefundableForGuest,
  normalizeCancellationPolicy,
  normalizeRescheduleWindowDays,
  readCancellationPolicySnapshot,
  resolveCancellationPolicyDisplay,
  validateCancellationPolicy,
} from './cancellationPolicy.ts';

Deno.test('missing policy resolves to unset, never a silent default', () => {
  assertEquals(normalizeCancellationPolicy(undefined), null);
  assertEquals(normalizeCancellationPolicy({}), null);
  const display = resolveCancellationPolicyDisplay(null);
  assertEquals(display.unset, true);
  assertEquals(display.title, 'Ask the host about cancellation');
});

Deno.test('legacy grace_period maps to Flexible', () => {
  const policy = normalizeCancellationPolicy({ type: 'grace_period', gracePeriodHours: 48 });
  assert(policy);
  assertEquals(policy.presetId, 'flexible');
  assertEquals(policy.tiers, [{ daysBefore: 1, refundPercent: 100 }]);
});

Deno.test('legacy full_before_checkin maps to a 100% tier', () => {
  const policy = normalizeCancellationPolicy({ type: 'full_before_checkin', daysBeforeCheckIn: 7 });
  assert(policy);
  assertEquals(policy.tiers, [{ daysBefore: 7, refundPercent: 100 }]);
});

Deno.test('legacy moderate keeps the deadline tier', () => {
  const policy = normalizeCancellationPolicy({
    type: 'moderate',
    gracePeriodHours: 72,
    daysBeforeCheckIn: 5,
  });
  assert(policy);
  assertEquals(policy.tiers, [{ daysBefore: 5, refundPercent: 100 }]);
});

Deno.test('legacy partial maps to a percent tier', () => {
  const policy = normalizeCancellationPolicy({
    type: 'partial_before_checkin',
    daysBeforeCheckIn: 14,
    partialRefundPercent: 50,
  });
  assert(policy);
  assertEquals(policy.tiers, [{ daysBefore: 14, refundPercent: 50 }]);
});

Deno.test('legacy free text becomes needsReview with preserved copy', () => {
  const policy = normalizeCancellationPolicy({
    type: 'custom',
    customTitle: 'Ask us',
    customDescription: 'Message us for terms.',
  });
  assert(policy);
  assertEquals(policy.needsReview, true);
  assertEquals(policy.legacyDescription, 'Message us for terms.');
  assertEquals(policy.legacyTitle, 'Ask us');
  assertEquals(validateCancellationPolicy(policy), null);
});

Deno.test('presets carry the documented schedule', () => {
  assertEquals(buildCancellationPreset('moderate').tiers, [
    { daysBefore: 3, refundPercent: 100 },
  ]);
  assertEquals(buildCancellationPreset('standard').tiers, [
    { daysBefore: 5, refundPercent: 100 },
  ]);
  assertEquals(buildCancellationPreset('limited').tiers, [
    { daysBefore: 7, refundPercent: 100 },
  ]);
  const firm = buildCancellationPreset('firm');
  assertEquals(firm.tiers, [
    { daysBefore: 14, refundPercent: 100 },
    { daysBefore: 7, refundPercent: 50 },
  ]);
  assertEquals(firm.fallbackRefundPercent, 0);

  const nonRefundable = buildCancellationPreset('non_refundable');
  assertEquals(nonRefundable.tiers, []);
});

Deno.test('custom tiers are sorted, deduped and capped at five', () => {
  const policy = normalizeCancellationPolicy({
    version: 2,
    presetId: 'custom',
    tiers: [
      { daysBefore: 7, refundPercent: 50 },
      { daysBefore: 30, refundPercent: 100 },
      { daysBefore: 30, refundPercent: 75 },
      { daysBefore: 1, refundPercent: 25 },
      { daysBefore: 3, refundPercent: 40 },
      { daysBefore: 2, refundPercent: 30 },
      { daysBefore: 0, refundPercent: 0 },
    ],
  });
  assert(policy);
  assertEquals(policy.tiers.length, 5);
  assertEquals(policy.tiers[0], { daysBefore: 30, refundPercent: 75 });
  assertEquals(policy.tiers.map((tier) => tier.daysBefore), [30, 7, 3, 2, 1]);
});

Deno.test('validation rejects increasing refunds and a too-high fallback', () => {
  const increasing = buildCancellationPreset('custom', {
    tiers: [
      { daysBefore: 14, refundPercent: 50 },
      { daysBefore: 7, refundPercent: 100 },
    ],
  });
  assertEquals(
    validateCancellationPolicy(increasing),
    'Refund percent cannot increase closer to check-in'
  );

  const fallbackTooHigh = {
    version: 2,
    presetId: 'custom',
    tiers: [{ daysBefore: 7, refundPercent: 50 }],
    fallbackRefundPercent: 75,
  };
  assertEquals(
    validateCancellationPolicy(fallbackTooHigh),
    'The fallback refund cannot be higher than the closest deadline'
  );
});

Deno.test('validation rejects an empty custom policy', () => {
  const empty = buildCancellationPreset('custom', { tiers: [] });
  assertEquals(validateCancellationPolicy(empty), 'Add at least one refund deadline');
});

Deno.test('rendering shows the timeline for a custom policy', () => {
  const display = resolveCancellationPolicyDisplay(
    buildCancellationPreset('custom', {
      tiers: [
        { daysBefore: 14, refundPercent: 100 },
        { daysBefore: 7, refundPercent: 50 },
      ],
    })
  );
  assertEquals(display.timeline.length, 2);
  assertEquals(display.timeline[0].refundPercent, 100);
  assertEquals(display.showListingHighlight, true);
  assertEquals(display.description.includes('of what you paid'), true);
});

Deno.test('snapshot round-trips and hashes deterministically', () => {
  const policy = buildCancellationPreset('moderate');
  const snapshot = buildCancellationPolicySnapshot({
    policy,
    capturedFrom: 'guest_form',
    propertyPolicyVersionId: 'version-1',
    capturedAt: '2026-11-05T00:00:00.000Z',
  });
  assertEquals(snapshot.hash, cancellationPolicyHash(policy));
  assertEquals(snapshot.unset, undefined);
  const parsed = readCancellationPolicySnapshot(snapshot);
  assert(parsed);
  assertEquals(parsed.policy?.presetId, 'moderate');
  assertEquals(parsed.rendered.title, 'Moderate');
  assertEquals(parsed.capturedFrom, 'guest_form');
});

Deno.test('unset snapshot carries the unset marker', () => {
  const snapshot = buildCancellationPolicySnapshot({
    policy: null,
    capturedFrom: 'import',
    capturedAt: '2026-11-05T00:00:00.000Z',
  });
  assertEquals(snapshot.unset, true);
  assertEquals(snapshot.policy, null);
});

Deno.test('detects non-refundable presets and custom 0% schedules', () => {
  assertEquals(
    isCancellationPolicyNonRefundable(
      resolveCancellationPolicyDisplay(buildCancellationPreset('non_refundable'))
    ),
    true
  );
  assertEquals(
    isCancellationPolicyNonRefundable(
      resolveCancellationPolicyDisplay(
        buildCancellationPreset('custom', {
          tiers: [
            { daysBefore: 14, refundPercent: 0 },
            { daysBefore: 7, refundPercent: 0 },
          ],
        })
      )
    ),
    true
  );
  assertEquals(
    isCancellationPolicyNonRefundable(
      resolveCancellationPolicyDisplay(buildCancellationPreset('moderate'))
    ),
    false
  );
});

Deno.test('empty client version/hash never counts as a policy change', () => {
  const policy = buildCancellationPreset('moderate');
  // Production regression: properties with a pre-versioning policy have no
  // version id. The form sends '' and the server used to compare '' !== null.
  assertEquals(
    isCancellationPolicyStale({
      clientVersionId: '',
      clientHash: '',
      currentPolicy: policy,
      currentVersionId: null,
    }),
    false
  );
  assertEquals(
    isCancellationPolicyStale({
      clientVersionId: '   ',
      clientHash: '   ',
      currentPolicy: policy,
      currentVersionId: 'v1',
    }),
    false
  );
  assertEquals(
    isCancellationPolicyStale({
      clientVersionId: undefined,
      clientHash: undefined,
      currentPolicy: null,
      currentVersionId: null,
    }),
    false
  );
});

Deno.test('stale version ids and hashes are flagged', () => {
  const policy = buildCancellationPreset('moderate');
  assertEquals(
    isCancellationPolicyStale({
      clientVersionId: 'v1',
      currentPolicy: policy,
      currentVersionId: null,
    }),
    true
  );
  assertEquals(
    isCancellationPolicyStale({
      clientVersionId: 'v1',
      currentPolicy: policy,
      currentVersionId: 'v2',
    }),
    true
  );
  assertEquals(
    isCancellationPolicyStale({
      clientVersionId: 'v1',
      currentPolicy: policy,
      currentVersionId: 'v1',
    }),
    false
  );
  assertEquals(
    isCancellationPolicyStale({
      clientHash: 'deadbeef',
      currentPolicy: policy,
      currentVersionId: null,
    }),
    true
  );
  assertEquals(
    isCancellationPolicyStale({
      clientHash: cancellationPolicyHash(policy),
      currentPolicy: policy,
      currentVersionId: null,
    }),
    false
  );
});

Deno.test('every existing preset hashes exactly as before Date change existed', () => {
  // Pinned on 2026-12-06 against the pre-feature code. A Date change policy adds
  // keys; a refund policy must stay byte-identical or every stored snapshot hash breaks.
  const pins: Record<string, string> = {
    flexible: 'e981644167d7a29f',
    moderate: 'ca813c14c86953c7',
    standard: 'dde648550cd97415',
    limited: 'cbd878b55bcbef44',
    firm: 'daf7aaef3d49bf1d',
    non_refundable: '3a2e79331b7effb3',
  };
  for (const [id, hash] of Object.entries(pins)) {
    assertEquals(
      cancellationPolicyHash(buildCancellationPreset(id as 'flexible')),
      hash,
      `hash drift for ${id}`
    );
  }
});

Deno.test('date change is only written when chosen', () => {
  const refund = buildCancellationPreset('moderate');
  assertEquals(Object.prototype.hasOwnProperty.call(refund, 'remedy'), false);
  assertEquals(Object.prototype.hasOwnProperty.call(refund, 'rescheduleWindowDays'), false);

  const dateChange = buildCancellationPreset('moderate', { remedy: 'reschedule' });
  assertEquals(dateChange.remedy, 'reschedule');
  assertEquals(dateChange.rescheduleWindowDays, DEFAULT_RESCHEDULE_WINDOW_DAYS);

  const explicit = buildCancellationPreset('moderate', {
    remedy: 'reschedule',
    rescheduleWindowDays: 365,
  });
  assertEquals(explicit.rescheduleWindowDays, 365);
});

Deno.test('a non-refundable preset cannot also be a date change', () => {
  const policy = normalizeCancellationPolicy({
    version: 2,
    presetId: 'non_refundable',
    tiers: [],
    fallbackRefundPercent: 0,
    remedy: 'reschedule',
    rescheduleWindowDays: 90,
  });
  assert(policy);
  assertEquals(policy.presetId, 'non_refundable');
  assertEquals(policy.remedy, undefined);
  assertEquals(policy.rescheduleWindowDays, undefined);
});

Deno.test('an invalid reschedule window normalizes to six months', () => {
  assertEquals(normalizeRescheduleWindowDays(undefined), 180);
  assertEquals(normalizeRescheduleWindowDays('nope'), 180);
  assertEquals(normalizeRescheduleWindowDays(45), 180);
  assertEquals(normalizeRescheduleWindowDays(90), 90);
  assertEquals(normalizeRescheduleWindowDays('365'), 365);
});

Deno.test('custom Date change keeps remedy and window through save', () => {
  const policy = normalizeCancellationPolicy({
    version: 2,
    presetId: 'custom',
    tiers: [{ daysBefore: 13, refundPercent: 100 }],
    fallbackRefundPercent: 0,
    remedy: 'reschedule',
    rescheduleWindowDays: 90,
  });
  assert(policy);
  assertEquals(policy.remedy, 'reschedule');
  assertEquals(policy.rescheduleWindowDays, 90);
  assertEquals(validateCancellationPolicy(policy), null);
});

Deno.test('Reschedulable display says reschedule, never free cancellation', () => {
  const moderate = resolveCancellationPolicyDisplay(
    buildCancellationPreset('moderate', { remedy: 'reschedule' })
  );
  assertEquals(moderate.remedy, 'reschedule');
  assertEquals(moderate.windowDays, 180);
  assertEquals(moderate.shortLabel, 'Free to reschedule');
  assertEquals(moderate.title, 'Free to reschedule');
  assertEquals(moderate.description.includes('No refunds'), true);
  assertEquals(moderate.description.includes('3 days before check-in'), true);
  assertEquals(moderate.showListingHighlight, true);

  const firm = resolveCancellationPolicyDisplay(
    buildCancellationPreset('firm', { remedy: 'reschedule' })
  );
  assertEquals(firm.description.includes('50% reschedule fee'), true);
  assertEquals(firm.description.includes('14 days before check-in'), true);

  const custom = resolveCancellationPolicyDisplay(
    buildCancellationPreset('custom', {
      tiers: [
        { daysBefore: 10, refundPercent: 100 },
        { daysBefore: 2, refundPercent: 25 },
      ],
      remedy: 'reschedule',
    })
  );
  assertEquals(custom.shortLabel, 'Free to reschedule');
  assertEquals(custom.description.includes('75% reschedule fee'), true);
});

Deno.test('refund display is unchanged and still reads Free cancellation', () => {
  const display = resolveCancellationPolicyDisplay(buildCancellationPreset('moderate'));
  assertEquals(display.remedy, 'refund');
  assertEquals(display.windowDays, null);
  assertEquals(display.shortLabel, 'Free cancellation');
});

Deno.test('structural helpers replace the shortLabel string check', () => {
  const refund = buildCancellationPreset('moderate');
  const dateChange = buildCancellationPreset('moderate', { remedy: 'reschedule' });
  const nonRefundable = buildCancellationPreset('non_refundable');

  assertEquals(allowsGuestRefund(refund), true);
  assertEquals(allowsGuestDateChange(refund), false);
  assertEquals(isNonRefundableForGuest(refund), false);

  assertEquals(allowsGuestRefund(dateChange), false);
  assertEquals(allowsGuestDateChange(dateChange), true);
  assertEquals(isNonRefundableForGuest(dateChange), true);

  assertEquals(allowsGuestRefund(nonRefundable), false);
  assertEquals(allowsGuestDateChange(nonRefundable), false);
  assertEquals(isNonRefundableForGuest(nonRefundable), true);

  assertEquals(allowsGuestRefund(null), false);
  assertEquals(allowsGuestDateChange(null), false);
});

Deno.test('custom Date change with only 0% rows asks for a carry-over row', () => {
  const policy = buildCancellationPreset('custom', {
    tiers: [{ daysBefore: 7, refundPercent: 0 }],
    remedy: 'reschedule',
  });
  assertEquals(
    validateCancellationPolicy(policy),
    'Add at least one deadline where the payment carries over'
  );
});

Deno.test('an old bundle that hashed the policy without Date change is client_outdated', () => {
  const current = buildCancellationPreset('moderate', {
    remedy: 'reschedule',
    rescheduleWindowDays: 365,
  });
  const withoutDateChange = { ...current };
  delete withoutDateChange.remedy;
  delete withoutDateChange.rescheduleWindowDays;
  const oldHash = cancellationPolicyHash(withoutDateChange);

  assertEquals(isCancellationPolicyClientOutdated({ clientHash: oldHash, currentPolicy: current }), true);
  assertEquals(
    isCancellationPolicyClientOutdated({
      clientHash: cancellationPolicyHash(current),
      currentPolicy: current,
    }),
    false
  );
  assertEquals(
    isCancellationPolicyClientOutdated({
      clientHash: oldHash,
      currentPolicy: buildCancellationPreset('moderate'),
    }),
    false
  );
  assertEquals(isCancellationPolicyClientOutdated({ clientHash: null, currentPolicy: current }), false);
});

Deno.test('Reschedulable display with a flat fee and no limit window', () => {
  const display = resolveCancellationPolicyDisplay(
    buildCancellationPreset('moderate', {
      remedy: 'reschedule',
      rescheduleFeePhp: 500,
      rescheduleWindowDays: 0,
    })
  );
  assertEquals(display.windowDays, 0);
  assertEquals(display.rescheduleFeePhp, 500);
  assertEquals(display.title, 'Reschedulable');
  assertEquals(display.showListingHighlight, false);
  assertEquals(display.description.includes('₱500 reschedule fee'), true);
  assertEquals(display.description.includes('any date'), true);
  const oneMonth = resolveCancellationPolicyDisplay(
    buildCancellationPreset('moderate', { remedy: 'reschedule', rescheduleWindowDays: 30 })
  );
  assertEquals(oneMonth.description.includes('up to 30 days after'), true);
});

Deno.test('a flat fee policy does not call a paid reschedule free', () => {
  const display = resolveCancellationPolicyDisplay(
    buildCancellationPreset('moderate', {
      remedy: 'reschedule',
      rescheduleFeePhp: 500,
      rescheduleWindowDays: 180,
    })
  );
  assertEquals(display.title, 'Reschedulable');
  assertEquals(display.shortLabel, 'Reschedulable');
  assertEquals(display.description.includes('free to reschedule'), false);
  assertEquals(display.description.includes('your payment carries over until 3 days'), true);
  assertEquals(display.description.includes('₱500 reschedule fee applies'), true);
  assertEquals(display.description.includes('up to 180 days after'), true);

  const freeDisplay = resolveCancellationPolicyDisplay(
    buildCancellationPreset('moderate', { remedy: 'reschedule', rescheduleWindowDays: 30 })
  );
  assertEquals(freeDisplay.description.includes('free to reschedule until 3 days'), true);
  assertEquals(freeDisplay.description.includes('up to 30 days after'), true);
});
