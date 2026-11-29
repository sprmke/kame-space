import { describe, expect, it } from 'vitest';

import {
  homeV2Browse,
  homeV2Closing,
  homeV2Compare,
  homeV2Features,
  homeV2Journey,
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
    homeV2Closing.title,
    homeV2Closing.lead,
    ...homeV2Closing.facts,
    homeV2Closing.hostLine,
    homeV2Closing.hostLink,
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

  it('keeps five journey steps, one per booking scene', () => {
    expect(homeV2Journey.steps).toHaveLength(5);
  });
});
