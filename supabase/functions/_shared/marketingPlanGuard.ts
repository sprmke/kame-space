/**
 * Marketing Planner copy guard — deterministic grounding check for AI-written words.
 *
 * The model may choose phrasing, order and one call to action. It may not introduce a
 * number, a date or a month that the item's claims do not already support. Anything
 * flagged drops that item back to rules copy; the plan is never blocked.
 *
 * Pure: no clock, no DB, no network.
 */

import type { PlannerClaims } from './marketingClaims.ts';

export type GuardFacts = {
  propertyName?: string;
  amenities?: readonly string[];
};

export type GuardViolation = {
  kind: 'number' | 'month' | 'empty';
  value: string;
  reason: string;
};

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];

const MONTH_ABBREVIATIONS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function monthIndexOf(ymd: string): number {
  return Number(ymd.slice(5, 7));
}

/** Numbers the claims already justify. Everything else is an invention. */
export function allowedNumbers(claims: PlannerClaims): Set<number> {
  const allowed = new Set<number>();
  const open = claims.openNights ?? [];
  allowed.add(open.length);
  if (open.length === 1) allowed.add(1);

  if (claims.nightsLeftInMonth != null) {
    allowed.add(claims.nightsLeftInMonth);
    allowed.add(1);
  }
  if (claims.rateFrom != null) {
    allowed.add(claims.rateFrom);
    allowed.add(claims.rateFrom / 1000);
  }
  if (claims.rating) {
    allowed.add(claims.rating.count);
    allowed.add(claims.rating.avg);
    allowed.add(claims.rating.avg * 10);
    // "out of 5" and "5 stars" are legitimate rating phrasing.
    allowed.add(5);
    allowed.add(10);
  }
  if (claims.fullyBookedWindow) {
    allowed.add(Number(claims.fullyBookedWindow.from.slice(0, 4)));
  }
  for (const night of open) allowed.add(Number(night.slice(8, 10)));
  // A year the copy might legitimately print.
  for (const night of open) allowed.add(Number(night.slice(0, 4)));
  return allowed;
}

/** Months the claims already justify, as 1 to 12. */
export function allowedMonths(claims: PlannerClaims): Set<number> {
  const months = new Set<number>();
  for (const night of claims.openNights ?? []) months.add(monthIndexOf(night));
  if (claims.fullyBookedWindow) {
    months.add(Number(claims.fullyBookedWindow.from.slice(5, 7)));
  }
  return months;
}

function numbersIn(text: string): string[] {
  return text.match(/\d[\d,]*(?:\.\d+)?/g) ?? [];
}

function parseNumber(raw: string): number {
  return Number(raw.replace(/,/g, ''));
}

const EPSILON = 1e-9;

function isAllowedNumber(value: number, allowed: ReadonlySet<number>): boolean {
  if (allowed.has(value)) return true;
  for (const candidate of allowed) {
    if (Math.abs(candidate - value) < EPSILON) return true;
  }
  return false;
}

/** "5 nights" / "3 dates" must match the night counts the item actually claims. */
function nightCountViolations(text: string, claims: PlannerClaims): string[] {
  const out: string[] = [];
  const allowedCounts = new Set<number>([(claims.openNights ?? []).length]);
  if (claims.nightsLeftInMonth != null) allowedCounts.add(claims.nightsLeftInMonth);
  for (const match of text.matchAll(/(\d[\d,]*)\s*(?:nights?|dates?|slots?)\b/gi)) {
    const value = parseNumber(match[1]);
    if (!Number.isFinite(value)) continue;
    if (allowedCounts.has(value)) continue;
    out.push(match[1]);
  }
  return out;
}

function monthsIn(text: string): { month: number; label: string }[] {
  const lower = text.toLowerCase();
  const found: { month: number; label: string }[] = [];
  for (let index = 0; index < MONTHS.length; index += 1) {
    if (lower.includes(MONTHS[index])) found.push({ month: index + 1, label: MONTHS[index] });
  }
  for (const [label, month] of Object.entries(MONTH_ABBREVIATIONS)) {
    const re = new RegExp(`\\b${label}\\.?\\b`, 'i');
    if (re.test(text)) found.push({ month, label });
  }
  return found;
}

const NIGHT_WORDS = 'nights?|dates?|slots?';
const DATE_WORD = new RegExp(
  `^(?:${NIGHT_WORDS}|${MONTHS.join('|')}|${Object.keys(MONTH_ABBREVIATIONS).join('|')})$`,
  'i'
);

/**
 * The property's own name, removed so a unit number in it ("Azure North 1204") is not a claim.
 * Only unit numbers are exempt: a name with a month or night word ("May 15 Staycation") or made
 * only of numbers ("1204") is kept, since removing it could hide a date or a price. So is a match
 * that is part of a price, range or night count: "Unit 1" in "Unit 1,500", "Studio 12" in
 * "Studio 12% off", "500 Staycation" in "₱1,500 staycation", "Casa 5" in "Casa 5 nights".
 */
function withoutPropertyName(text: string, propertyName: string | undefined): string {
  const name = propertyName?.trim();
  if (!name) return text;
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (words.some((word) => DATE_WORD.test(word))) return text;
  if (words.every((word) => /^\p{N}+$/u.test(word))) return text;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const priceBefore = '\\p{N}[.,]|(?:\\p{Sc}|\\b(?:php|p|rs)\\.?)\\s*';
  const claimAfter = `[.,]\\p{N}|\\s*%|\\s*[-–]\\s*\\p{N}|\\s*(?:${NIGHT_WORDS})\\b`;
  return text.replace(
    new RegExp(
      `(?<![\\p{L}\\p{N}]|${priceBefore})${escaped}(?![\\p{L}\\p{N}]|${claimAfter})`,
      'giu'
    ),
    ' '
  );
}

/**
 * Check one piece of copy. Empty copy is a violation too: a blank hook is worse than
 * the rules template it replaced.
 */
export function guardPlanCopy(
  text: string,
  claims: PlannerClaims,
  facts: GuardFacts = {}
): GuardViolation[] {
  const trimmed = text.trim();
  if (!trimmed) {
    return [{ kind: 'empty', value: '', reason: 'empty copy' }];
  }

  const checked = withoutPropertyName(trimmed, facts.propertyName);
  const violations: GuardViolation[] = [];
  const allowed = allowedNumbers(claims);
  for (const raw of numbersIn(checked)) {
    const value = parseNumber(raw);
    if (!Number.isFinite(value)) continue;
    if (isAllowedNumber(value, allowed)) continue;
    violations.push({ kind: 'number', value: raw, reason: 'number is not in the claims' });
  }

  for (const raw of nightCountViolations(checked, claims)) {
    violations.push({ kind: 'number', value: raw, reason: 'night count is not in the claims' });
  }

  const allowedMonthSet = allowedMonths(claims);
  for (const { month, label } of monthsIn(checked)) {
    if (allowedMonthSet.has(month)) continue;
    violations.push({ kind: 'month', value: label, reason: 'month is not in the claims' });
  }

  return violations;
}

export type GuardedItemCopy = {
  itemKey: string;
  title?: string;
  hook?: string;
  message?: string;
  cta?: string;
};

export type GuardResult = {
  accepted: GuardedItemCopy[];
  rejected: Array<{ itemKey: string; violations: GuardViolation[] }>;
};

/**
 * Check a batch of per-item copy. Item keys that are not in `claimsByKey` are rejected
 * rather than trusted: the model may drop or merge items, never invent one.
 */
export function guardPlanBriefs(
  copies: readonly GuardedItemCopy[],
  claimsByKey: ReadonlyMap<string, PlannerClaims>,
  facts: GuardFacts = {}
): GuardResult {
  const accepted: GuardedItemCopy[] = [];
  const rejected: Array<{ itemKey: string; violations: GuardViolation[] }> = [];

  for (const copy of copies) {
    const claims = claimsByKey.get(copy.itemKey);
    if (!claims) {
      rejected.push({
        itemKey: copy.itemKey,
        violations: [{ kind: 'empty', value: copy.itemKey, reason: 'unknown item key' }],
      });
      continue;
    }
    const violations = [
      ...guardPlanCopy(copy.title ?? '', claims, facts),
      ...guardPlanCopy(copy.hook ?? '', claims, facts),
      ...guardPlanCopy(copy.message ?? '', claims, facts),
      ...guardPlanCopy(copy.cta ?? '', claims, facts),
    ];
    if (violations.length > 0) {
      rejected.push({ itemKey: copy.itemKey, violations });
      continue;
    }
    accepted.push(copy);
  }

  return { accepted, rejected };
}
