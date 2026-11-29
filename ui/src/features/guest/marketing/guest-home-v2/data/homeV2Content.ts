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
  lead: 'Most booking sites stop at the reservation. Here, the rest of the stay comes with it.',
  elsewhereLabel: 'Usual booking sites',
  footnote: 'Parking, building forms, stay guides and the AI receptionist depend on the listing.',
  rows: [
    {
      icon: Tag,
      topic: 'Price',
      elsewhere: 'A platform cut is part of the rate',
      here: 'Book direct with the host and you may find a better rate',
    },
    {
      icon: Car,
      topic: 'Parking',
      elsewhere: 'Ask the host, then find a slot yourself',
      here: 'Reserve a slot in the same building',
    },
    {
      icon: FileText,
      topic: 'Building pass',
      elsewhere: 'Send ID photos over chat',
      here: 'Your host prepares it from your booking form',
    },
    {
      icon: LayoutList,
      topic: 'Booking status',
      elsewhere: 'Message the host to ask',
      here: 'Every step on one trip page',
    },
    {
      icon: KeyRound,
      topic: 'Check-in details',
      elsewhere: 'Dig through old messages',
      here: 'Wi-Fi, directions and house rules in your stay guide',
    },
    {
      icon: Wallet,
      topic: 'Security deposit',
      elsewhere: 'Follow up until it comes back',
      here: 'Track the refund until it lands',
    },
    {
      icon: Bot,
      topic: 'Late questions',
      elsewhere: 'Wait for the host to reply',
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
      body: 'Hosts and listings are reviewed before they go live. Look for the Recommended badge.',
    },
    chat: {
      title: 'Answers when your host is away',
      body: 'Participating stays have an AI receptionist. Ask for the host any time.',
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

/** Last card of every browse rail. */
export const homeV2SeeAllHint = 'Filters, map and dates';

export const homeV2Closing = {
  title: 'Your next stay starts here.',
  lead: 'A free guest account keeps your trips, saved places, vouchers and messages together.',
  facts: ['Free, no app to install', 'Save places you love', 'Keep vouchers for next time'],
  hostLine: 'Own a place?',
  hostLink: 'List it on Kame Space',
} as const;
