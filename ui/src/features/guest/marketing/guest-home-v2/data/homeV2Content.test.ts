import { describe, expect, it } from 'vitest';

import {
  homeV2Browse,
  homeV2Closing,
  homeV2EmptyRail,
  homeV2Reasons,
  homeV2Scenes,
  homeV2SeeAllHint,
} from './homeV2Content';
import { homeV2Week } from './homeV2Week';

/** Every user-facing string in the v2 landing copy. */
function allCopy(): string[] {
  return [
    homeV2Browse.title,
    homeV2Browse.lead,
    ...homeV2Browse.types.flatMap((t) => [t.label, t.line, t.noun]),
    homeV2SeeAllHint,
    ...homeV2Browse.types.map((t) => homeV2EmptyRail(t.noun)),
    homeV2Week.title,
    homeV2Week.lead,
    homeV2Week.youLabel,
    homeV2Week.handledLabel,
    homeV2Week.stayLabel,
    homeV2Week.sampleNote,
    homeV2Week.elsewhereTitle,
    homeV2Week.notNeeded,
    homeV2Week.play,
    homeV2Week.pause,
    ...homeV2Week.moments.flatMap((m) => [
      m.dayName,
      m.title,
      m.you,
      m.handled,
      m.alert.title,
      m.alert.body,
      ...(m.elsewhere ? [m.elsewhere.text] : []),
    ]),
    homeV2Reasons.title,
    ...Object.values(homeV2Reasons.items).flatMap((r) => [r.title, r.body]),
    homeV2Scenes.rate.heading,
    homeV2Scenes.rate.note,
    ...homeV2Scenes.rate.rows.flatMap((r) => [r.label, r.value]),
    ...Object.values(homeV2Scenes.reviewed),
    ...Object.values(homeV2Scenes.chat),
    homeV2Closing.title,
    homeV2Closing.lead,
    ...homeV2Closing.facts,
    homeV2Closing.primaryCta,
    homeV2Closing.accountCta,
    homeV2Closing.signedInCta,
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

  it('avoids claims the positioning doc rules out', () => {
    const banned = /always cheaper|lowest price|no fees|guarantee|scam-free|24\/7/i;
    expect(allCopy().filter((s) => banned.test(s))).toEqual([]);
  });

  it('puts no percentage on what other sites charge', () => {
    // Competitor fee numbers need a current primary source; the page states none.
    expect(allCopy().filter((s) => /\d+\s?%/.test(s))).toEqual([]);
  });
});

describe('homeV2Week', () => {
  it('orders moments by day within the strip', () => {
    const days = homeV2Week.moments.map((m) => m.day);
    expect(days).toEqual([...days].sort((a, b) => a - b));
    expect(Math.max(...days)).toBeLessThan(homeV2Week.days.length);
  });

  it('keeps the example stay inside the strip', () => {
    const { from, to } = homeV2Week.stay;
    expect(from).toBeLessThanOrEqual(to);
    expect(to).toBeLessThan(homeV2Week.days.length);
  });

  it('labels each moment day with the matching weekday', () => {
    for (const m of homeV2Week.moments) {
      expect(m.dayName.slice(0, 3)).toBe(homeV2Week.days[m.day]);
    }
  });
});
