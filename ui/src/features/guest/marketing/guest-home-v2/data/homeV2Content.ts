/**
 * Copy for the `/home-v2` guest landing preview. Claims follow `docs/product-positioning.md`
 * (approved guest claims only). No other booking site is named.
 */
import {
  Bot,
  Building2,
  Car,
  FileText,
  Home,
  KeyRound,
  LayoutList,
  type LucideIcon,
  Tag,
  Wallet,
} from 'lucide-react';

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

export type HomeV2CompareRow = {
  icon: LucideIcon;
  topic: string;
  elsewhere: string;
  here: string;
};

export const homeV2Compare = {
  title: 'Why book on Kame Space',
  lead: 'On a typical booking, stay details end up spread across chat, email and forms. Here they come with the booking.',
  elsewhereLabel: 'Typical booking',
  footnote: 'Parking, building forms, stay guides and the AI receptionist depend on the listing.',
  rows: [
    {
      icon: Tag,
      topic: 'Price',
      elsewhere: 'Rate set through a marketplace listing',
      here: 'Book direct with the host and you may find a better rate',
    },
    {
      icon: Car,
      topic: 'Parking',
      elsewhere: 'Often a separate chat with the host',
      here: 'Reserve a slot in the same building',
    },
    {
      icon: FileText,
      topic: 'Building pass',
      elsewhere: 'Often ID photos sent over chat',
      here: 'Your host prepares it from your booking form',
    },
    {
      icon: LayoutList,
      topic: 'Booking status',
      elsewhere: 'Often split across the booking site and email',
      here: 'Every step on one trip page',
    },
    {
      icon: KeyRound,
      topic: 'Check-in details',
      elsewhere: 'Often in a long chat thread',
      here: 'Wi-Fi, directions and house rules in your stay guide',
    },
    {
      icon: Wallet,
      topic: 'Security deposit',
      elsewhere: 'Often followed up by message',
      here: 'Track the refund until it lands',
    },
    {
      icon: Bot,
      topic: 'Late questions',
      elsewhere: 'Often waits until the host is online',
      here: 'Quick answers from the AI receptionist on participating stays',
    },
  ] satisfies HomeV2CompareRow[],
} as const;

/** Pill labels match the guest trip page (`guestTripStatusLabel`). */
export const homeV2Journey = {
  eyebrow: 'How booking works',
  title: 'Book once. Follow it all on one page.',
  steps: [
    {
      title: 'Send a request',
      body: 'Pick your dates, add your guests and a valid ID.',
      perk: 'No account needed',
      pill: 'Request sent',
    },
    {
      title: 'Host confirms',
      body: 'You get an email as soon as your host says yes.',
      perk: 'No “is it confirmed?” messages',
      pill: 'Confirmed',
    },
    {
      title: 'Paperwork handled',
      body: 'Your host prepares the building pass, and parking if you added it.',
      perk: 'No ID photos over chat',
      pill: 'Confirmed',
    },
    {
      title: 'Check in',
      body: 'Directions, Wi-Fi and house rules are waiting in your stay guide.',
      perk: 'Everything in one link',
      pill: 'Ready for check-in',
    },
    {
      title: 'Get your deposit back',
      body: 'After checkout, follow your security deposit until it is refunded.',
      perk: 'No chasing your refund',
      pill: 'Deposit refund',
    },
  ],
} as const;

export const homeV2Features = {
  title: 'More than a booking',
  lead: 'What comes with a stay on Kame Space.',
  tiles: {
    trip: {
      title: 'Your whole trip on one page',
      body: 'Status, payments, arrival details and your deposit, all on one trip page.',
    },
    reviewed: {
      title: 'Reviewed hosts and listings',
      body: 'Hosts and listings are reviewed before they go live. Look for the Recommended badge for stronger identity and listing checks.',
    },
    chat: {
      title: 'Answers when your host is away',
      body: 'Participating stays have an AI receptionist. Ask for the host when you need a person.',
    },
    parking: {
      title: 'Parking with your stay',
      body: 'Where the building has slots, add one to your stay or book parking on its own.',
    },
    voucher: {
      title: 'Rewards for next time',
      body: 'Some hosts offer a chance to earn a voucher for your next visit.',
    },
  },
} as const;

/** Strings inside the feature tile scenes (decorative, but still public copy). */
export const homeV2Scenes = {
  trip: [
    { label: 'Booking', value: 'Confirmed', fill: 1 },
    { label: 'Payment', value: 'Paid in full', fill: 1 },
    { label: 'Check-in', value: 'Fri, 2:00 PM', fill: 0.66 },
    { label: 'Deposit', value: 'Refund on the way', fill: 0.4 },
  ],
  reviewed: { name: 'City view condo', note: 'Stronger checks', badge: 'Recommended' },
  chat: { ask: 'What time is check-in?', answer: 'From 2 PM. Your stay guide has the directions.' },
  parking: {
    place: 'Same building',
    slot: 'B2 · Slot 14',
    dates: 'Fri to Sun · 2 nights',
    status: 'Reserved',
  },
  voucher: { title: 'Next-stay voucher', note: 'A chance to earn one after checkout' },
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
