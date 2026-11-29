import { describe, expect, it } from 'vitest';

import {
  homeV2Browse,
  homeV2Closing,
  homeV2Compare,
  homeV2EmptyRail,
  homeV2Features,
  homeV2Journey,
  homeV2Scenes,
  homeV2SeeAllHint,
} from './homeV2Content';

/** Every user-facing string in the v2 landing copy. */
function allCopy(): string[] {
  return [
    homeV2Browse.title,
    homeV2Browse.lead,
    ...homeV2Browse.types.flatMap((t) => [t.label, t.line, t.noun]),
    homeV2Compare.title,
    homeV2Compare.lead,
    homeV2Compare.elsewhereLabel,
    homeV2Compare.footnote,
    ...homeV2Compare.rows.flatMap((r) => [r.topic, r.elsewhere, r.here]),
    homeV2Journey.eyebrow,
    homeV2Journey.title,
    ...homeV2Journey.steps.flatMap((s) => [s.title, s.body, s.perk, s.pill]),
    homeV2Features.title,
    homeV2Features.lead,
    ...Object.values(homeV2Features.tiles).flatMap((t) => [t.title, t.body]),
    homeV2SeeAllHint,
    ...homeV2Browse.types.map((t) => homeV2EmptyRail(t.noun)),
    homeV2Closing.title,
    homeV2Closing.lead,
    ...homeV2Closing.facts,
    homeV2Closing.primaryCta,
    homeV2Closing.accountCta,
    homeV2Closing.signedInCta,
    homeV2Closing.hostLine,
    homeV2Closing.hostLink,
    ...homeV2Scenes.trip.flatMap((r) => [r.label, r.value]),
    ...Object.values(homeV2Scenes.reviewed),
    ...Object.values(homeV2Scenes.chat),
    ...Object.values(homeV2Scenes.parking),
    ...Object.values(homeV2Scenes.voucher),
  ];
}

describe('homeV2Content', () => {
  it('uses no em dash', () => {
    expect(allCopy().filter((s) => s.includes('—'))).toEqual([]);
  });

  it('names no other booking site', () => {
    const brands = /airbnb|agoda|booking\.com|expedia|trivago/i;
    expect(allCopy().filter((s) => brands.test(s))).toEqual([]);
  });

  it('avoids price claims the positioning doc rules out', () => {
    const banned = /always cheaper|lowest price|no fees|guarantee/i;
    expect(allCopy().filter((s) => banned.test(s))).toEqual([]);
  });

  it('never says another site lacks a feature outright', () => {
    // Positioning doc: describe where details usually end up, not what a rival cannot do.
    const absolute = /\b(can['’]t|cannot|no way to|never|doesn['’]t|don['’]t)\b/i;
    expect(homeV2Compare.rows.filter((r) => absolute.test(r.elsewhere))).toEqual([]);
  });

  it('keeps five journey steps, one per booking scene', () => {
    expect(homeV2Journey.steps).toHaveLength(5);
  });
});
