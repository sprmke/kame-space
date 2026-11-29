/**
 * Copy for the `/home-v2` guest landing preview. Claims follow `docs/product-positioning.md`
 * (approved guest claims only). No other booking site is named.
 */
import { Building2, Car, Home, type LucideIcon } from 'lucide-react';

export type HomeV2BrowseKey = 'stays' | 'residences' | 'parking';

export const homeV2Browse = {
  title: 'Stays, residences and parking',
  lead: 'Book any of them straight with the host.',
  types: [
    {
      key: 'stays',
      label: 'Stays',
      icon: Home,
      line: 'Condos and homes for a night, a week or a month.',
      noun: 'stays',
      to: '/properties',
      fallbackPhoto: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=1200&q=80',
    },
    {
      key: 'residences',
      label: 'Residences',
      icon: Building2,
      line: 'Browse a whole building and pick the unit that fits.',
      noun: 'residences',
      to: '/developments',
      fallbackPhoto: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=1200&q=80',
    },
    {
      key: 'parking',
      label: 'Parking',
      icon: Car,
      line: 'Reserve a slot by the night, in the building or nearby.',
      noun: 'parking slots',
      to: '/parkings',
      fallbackPhoto: 'https://images.unsplash.com/photo-1506521781263-d8422e82f27a?w=1200&q=80',
    },
  ] satisfies {
    key: HomeV2BrowseKey;
    label: string;
    icon: LucideIcon;
    line: string;
    noun: string;
    to: string;
    fallbackPhoto: string;
  }[],
} as const;

/**
 * Why book here: three reasons, each with a small proof scene. Wording is the approved claim
 * for each advantage in `docs/product-positioning.md`.
 */
export const homeV2Reasons = {
  title: 'Why book direct on Kame Space',
  items: {
    rate: {
      title: 'Book direct. You may find a better rate.',
      body: 'Hosts here pay a flat plan, not a cut of every booking, so there is room for a better direct rate.',
    },
    reviewed: {
      title: 'Hosts and listings are reviewed.',
      body: 'Every listing is checked before it goes live. Look for the Recommended badge for stronger identity and listing checks.',
    },
    answers: {
      title: 'Answers, even late at night.',
      body: 'Participating stays have an AI receptionist. Ask for the host when you need a person.',
    },
  },
} as const;

/** Strings inside the reason proof scenes (decorative, but still public copy). */
export const homeV2Scenes = {
  rate: {
    heading: 'Example booking',
    rows: [
      { label: 'Nightly rate', value: 'Set by your host' },
      { label: 'Per-booking cut to Kame Space', value: '₱0' },
    ],
    note: 'For stays on current host plans',
  },
  reviewed: { name: 'City view condo', note: 'Stronger checks', badge: 'Recommended' },
  chat: {
    time: '2:14 AM',
    ask: 'Hi, what time is check-in?',
    answer: 'From 2 PM. Your stay guide has the directions.',
  },
} as const;

/** Shown above a rail whose feed loaded with no listings. */
export const homeV2EmptyRail = (noun: string) => `No ${noun} listed yet. Check back soon.`;

/** Last card of every browse rail. */
export const homeV2SeeAllHint = 'Filters, map and dates';

export const homeV2Closing = {
  title: 'Your next stay starts here.',
  lead: 'A free guest account keeps your trips, saved places, vouchers and messages together.',
  facts: ['Free, no app to install', 'Save places you love', 'Keep vouchers for next time'],
  primaryCta: 'Find a stay',
  accountCta: 'Create a free account',
  signedInCta: 'See my trips',
  hostLine: 'Own a place?',
  hostLink: 'List it on Kame Space',
} as const;
