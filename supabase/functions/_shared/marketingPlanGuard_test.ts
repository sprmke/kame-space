import { assertEquals, assert } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { allowedNumbers, guardPlanBriefs, guardPlanCopy } from './marketingPlanGuard.ts';

const claims = {
  openNights: ['2026-11-13', '2026-11-14'],
  rateFrom: 3200,
  rating: { avg: 4.9, count: 38 },
};

Deno.test('guard: copy built from the claims passes', () => {
  assertEquals(
    guardPlanCopy('Two nights open in November from 3200 a night, rated 4.9 by 38 guests.', claims),
    []
  );
});

Deno.test('guard: an invented price fails', () => {
  const violations = guardPlanCopy('Book now for 2500 a night.', claims);
  assertEquals(violations.length, 1);
  assertEquals(violations[0].kind, 'number');
});

Deno.test('guard: an invented month fails', () => {
  const violations = guardPlanCopy('Perfect for a December escape.', claims);
  assertEquals(violations.length, 1);
  assertEquals(violations[0].kind, 'month');
});

Deno.test('guard: empty copy fails instead of shipping a blank hook', () => {
  assertEquals(guardPlanCopy('   ', claims)[0].kind, 'empty');
});

Deno.test('guard: year and day numbers from the claims are allowed', () => {
  assertEquals(guardPlanCopy('13 and 14 November 2026.', claims), []);
});

Deno.test('allowedNumbers: includes nights, rate and rating figures only', () => {
  const allowed = allowedNumbers(claims);
  assert(allowed.has(2));
  assert(allowed.has(3200));
  assert(allowed.has(38));
  assert(allowed.has(49));
  assertEquals(allowed.has(2500), false);
});

Deno.test('guardPlanBriefs: rejects an unknown item key and keeps good copy', () => {
  const claimsByKey = new Map([['weekend_open:2026-11-13', claims]]);
  const result = guardPlanBriefs(
    [
      {
        itemKey: 'weekend_open:2026-11-13',
        title: 'Open this weekend',
        hook: 'Two nights left',
        message: 'Two nights open in November from 3200.',
        cta: 'Book now',
      },
      {
        itemKey: 'made_up_key',
        title: 'Invented',
        hook: 'Invented',
        message: 'Invented',
        cta: 'Book',
      },
    ],
    claimsByKey
  );
  assertEquals(result.accepted.length, 1);
  assertEquals(result.rejected.length, 1);
  assertEquals(result.rejected[0].itemKey, 'made_up_key');
});

Deno.test('guardPlanBriefs: any bad field rejects the whole item', () => {
  const claimsByKey = new Map([['k1', claims]]);
  const result = guardPlanBriefs(
    [
      {
        itemKey: 'k1',
        title: 'Fine',
        hook: 'Fine',
        message: 'Only 1500 a night this weekend.',
        cta: 'Book now',
      },
    ],
    claimsByKey
  );
  assertEquals(result.accepted.length, 0);
  assertEquals(result.rejected.length, 1);
});

Deno.test('guard: the number in the property name is a known fact (#900)', () => {
  const facts = { propertyName: 'Azure North 1204' };
  assertEquals(guardPlanCopy('Azure North 1204 is open in November from 3200.', claims, facts), []);
  const invented = guardPlanCopy('Azure North 1204 is now 2500 a night.', claims, facts);
  assertEquals(
    invented.map((v) => v.value),
    ['2500']
  );
  const result = guardPlanBriefs(
    [
      {
        itemKey: 'weekend_open:2026-11-13',
        title: 'Open this weekend',
        hook: 'Two nights at Azure North 1204',
        message: 'Azure North 1204 has Nov 13 and Nov 14 open from 3200.',
        cta: 'Book the weekend',
      },
    ],
    new Map([['weekend_open:2026-11-13', claims]]),
    facts
  );
  assertEquals(result.rejected, []);
});

Deno.test('guard: a number elsewhere is still checked when it matches the name digits', () => {
  assertEquals(
    guardPlanCopy('Only 1204 a night.', claims, { propertyName: 'Azure North 1204' }).map(
      (v) => v.value
    ),
    ['1204']
  );
});

Deno.test('guard: a month in the property name still has to be claimed', () => {
  const copy = 'May Residences has two nights open.';
  assert(
    guardPlanCopy(copy, claims, { propertyName: 'May Residences' }).some((v) => v.kind === 'month')
  );
  // Only the word itself counts as a month.
  assertEquals(
    guardPlanCopy('Mayfair 1204 is open.', claims, { propertyName: 'Mayfair 1204' }),
    []
  );
});

Deno.test('guard: the name is only removed as a whole word', () => {
  assertEquals(
    guardPlanCopy('Unit 12 nights open.', claims, { propertyName: 'Unit 1' }).map((v) => v.value),
    ['12', '12']
  );
});

Deno.test('guard: a name never swallows the start of a longer price', () => {
  const facts = { propertyName: 'Unit 1' };
  for (const [copy, price] of [
    ['Unit 1,500 a night.', '1,500'],
    ['Unit 1.500 a night.', '1.500'],
  ]) {
    assertEquals(
      guardPlanCopy(copy, { ...claims, rateFrom: 500 }, facts).map((v) => v.value),
      [price]
    );
  }
  // Plain punctuation after the name still ends it.
  assertEquals(guardPlanCopy('Unit 1, open in November. Book Unit 1.', claims, facts), []);
});

Deno.test('guard: a name that is only a number or a month is still checked', () => {
  assertEquals(
    guardPlanCopy('Only 1204 a night.', claims, { propertyName: '1204' }).map((v) => v.value),
    ['1204']
  );
  assert(
    guardPlanCopy('Book May now.', claims, { propertyName: 'May' }).some((v) => v.kind === 'month')
  );
});

Deno.test('guard: a name that reads as a date or a night count is still checked', () => {
  for (const [propertyName, copy] of [
    ['May 15', 'Available May 15.'],
    ['15th May', 'Open 15th May.'],
    ['3 Nights', 'Only 3 nights open.'],
    ['May 15 Staycation', 'Book your May 15 staycation.'],
    ['15 November Staycation', 'Book your 15 November staycation.'],
    ['3 Nights Staycation', 'A 3 nights staycation.'],
  ]) {
    assert(guardPlanCopy(copy, claims, { propertyName }).length > 0, copy);
  }
});

Deno.test('guard: a name never swallows the end of a price or the start of a night count', () => {
  for (const [propertyName, copy, value] of [
    ['500 Staycation', 'A ₱1,500 staycation deal.', '1,500'],
    ['500 Staycation', 'A ₱500 staycation deal.', '500'],
    ['500 Staycation', 'A PHP 500 staycation deal.', '500'],
    ['500 Staycation', 'A P500 staycation deal.', '500'],
    ['500 Staycation', 'A P 500 staycation deal.', '500'],
    ['Casa 5', 'Casa 5 nights open.', '5'],
    ['Studio 12', 'Studio 12% off.', '12'],
    ['Unit 1', 'Unit 1-3 nights.', '1'],
  ]) {
    assert(
      guardPlanCopy(copy, claims, { propertyName }).some((v) => v.value === value),
      copy
    );
  }
  assertEquals(
    guardPlanCopy('500 Staycation is open in November.', claims, {
      propertyName: '500 Staycation',
    }),
    []
  );
});

Deno.test('guard: a name made only of numbers in several parts is still checked', () => {
  assertEquals(
    guardPlanCopy('Only 12-04 tonight.', claims, { propertyName: '12-04' }).map((v) => v.value),
    ['12', '04']
  );
});
