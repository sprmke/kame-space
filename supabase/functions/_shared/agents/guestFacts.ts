/**
 * What a member without Messages access may read about a guest's report: facts picked by code from
 * the closed lists below. Neither the guest's words nor a model's text ever passes through here.
 */

import {
  type AgentPriority,
  type MaintenanceCategory,
  maintenanceCategoryFor,
} from './agentPolicy.ts';

const THINGS: Array<[name: string, category: MaintenanceCategory, pattern: RegExp]> = [
  ['Aircon', 'Aircon', /\b(air ?con\w*|a\/c|ac unit)\b/i],
  ['Water heater', 'Appliance', /\b(water heater|heater)\b/i],
  ['Toilet', 'Plumbing', /\b(toilet|inidoro|flush|bidet)\b/i],
  ['Shower', 'Plumbing', /\bshower\b/i],
  ['Faucet', 'Plumbing', /\b(faucet|gripo)\b/i],
  ['Sink', 'Plumbing', /\b(sink|lababo)\b/i],
  ['Drain', 'Plumbing', /\b(drain|clog\w*|barado)\b/i],
  ['Fridge', 'Appliance', /\b(fridge|refrigerator|ref)\b/i],
  ['Stove', 'Appliance', /\b(stove|oven|kalan)\b/i],
  ['Microwave', 'Appliance', /\bmicrowave\b/i],
  ['Washing machine', 'Appliance', /\b(washer|washing machine)\b/i],
  ['TV', 'Appliance', /\b(tv|television)\b/i],
  ['Outlet', 'Electrical', /\b(outlet|socket|saksakan)\b/i],
  ['Lights', 'Electrical', /\b(lights?|light bulb|ilaw)\b/i],
  ['Wi-Fi', 'Utilities', /\b(wi-?fi|internet)\b/i],
  ['Door or lock', 'Repairs', /\b(door|pinto|lock)\b/i],
  ['Window', 'Repairs', /\b(window|bintana)\b/i],
];

const AREAS: Array<[name: string, where: string, pattern: RegExp]> = [
  ['Bathroom', 'in the bathroom', /\b(bathroom|banyo|cr|comfort room|restroom)\b/i],
  ['Kitchen', 'in the kitchen', /\b(kitchen|kusina)\b/i],
  ['Bedroom', 'in the bedroom', /\b(bed ?room|kwarto|silid)\b/i],
  ['Living room', 'in the living room', /\b(living room|sala)\b/i],
  ['Balcony', 'on the balcony', /\b(balcony|balkonahe)\b/i],
  ['Pool', 'at the pool', /\bpool\b/i],
  ['Parking', 'in the parking area', /\b(parking|garage)\b/i],
];

const URGENT =
  /\b(fire|sunog|smoke|usok|gas leak|carbon monoxide|spark\w*|short circuit|electric shock|nakuryente|flood\w*|baha|no (water|power|electricity)|walang (tubig|kuryente)|brownout|locked out)\b/i;

export type GuestReportFacts = {
  category: MaintenanceCategory;
  thing: string | null;
  area: { name: string; where: string } | null;
  urgent: boolean;
};

/** `category` wins when a model already chose one from the same closed list. */
export function guestReportFacts(text: string, category?: MaintenanceCategory): GuestReportFacts {
  const thing = THINGS.find(([, , pattern]) => pattern.test(text));
  const area = AREAS.find(([, , pattern]) => pattern.test(text));
  return {
    category: category ?? thing?.[1] ?? maintenanceCategoryFor(text),
    thing: thing?.[0] ?? null,
    area: area ? { name: area[0], where: area[1] } : null,
    urgent: URGENT.test(text),
  };
}

/** The facts kept on each piece of evidence, so a later report can be compared with it. */
export type ReportSubject = {
  category: MaintenanceCategory;
  thing: string | null;
  area: string | null;
};

export function reportSubject(facts: GuestReportFacts): ReportSubject {
  return { category: facts.category, thing: facts.thing, area: facts.area?.name ?? null };
}

const differ = (a: string | null, b: string | null) => a !== null && b !== null && a !== b;

/**
 * Two reports from one chat: the `same` problem, a `different` one, or `maybe` when the words do
 * not say. The category alone cannot tell them apart, because the chat tool matches keywords and
 * triage asks a model, so a water heater can be an appliance to one and plumbing to the other.
 */
export function compareReports(a: ReportSubject, b: ReportSubject): 'same' | 'maybe' | 'different' {
  if (differ(a.thing, b.thing) || differ(a.area, b.area)) return 'different';
  return a.category === b.category || (a.thing !== null && a.thing === b.thing) ? 'same' : 'maybe';
}

/** "Faucet issue in the bathroom reported by a guest". */
export function guestReportTitle(facts: GuestReportFacts): string {
  const what = facts.thing ?? (facts.category === 'Other' ? null : facts.category);
  return [what ? `${what} issue` : 'Issue', facts.area?.where, 'reported by a guest']
    .filter(Boolean)
    .join(' ');
}

export const urgencyLine = (priority: AgentPriority) =>
  `Urgency: ${priority[0].toUpperCase()}${priority.slice(1)}`;

export function guestReportNotes(facts: GuestReportFacts, priority: AgentPriority): string {
  return [
    facts.thing ? `Thing: ${facts.thing}` : null,
    facts.area ? `Area: ${facts.area.name}` : null,
    urgencyLine(priority),
    "The guest's words are in Decisions, for people with Messages access.",
  ]
    .filter(Boolean)
    .join('\n');
}
