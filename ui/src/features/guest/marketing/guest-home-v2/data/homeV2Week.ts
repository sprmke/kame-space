/**
 * Copy for the "example week" booking story on `/home-v2`. One example stay told as phone
 * alerts across ten days. Claims follow `docs/product-positioning.md`: building passes and
 * parking are host-configured, so their lines say so; the deposit amount is illustrative.
 */
export type HomeV2WeekMoment = {
  /** Index into `days`. */
  day: number;
  dayName: string;
  time: string;
  meridiem: 'AM' | 'PM';
  title: string;
  /** What the guest does at this moment. */
  you: string;
  /** What the booking takes care of. */
  handled: string;
  alert: { title: string; body: string };
  /** A message guests often end up sending a host on a typical booking at this point. */
  elsewhere: { text: string; sentAt: string } | null;
};

export const homeV2Week = {
  title: 'Book on Monday. Just show up on Friday.',
  lead: 'One example stay, from request to deposit back.',
  youLabel: 'You',
  handledLabel: 'Handled',
  stayLabel: 'Your stay',
  sampleNote: 'Example stay',
  elsewhereTitle: 'On a typical booking, you might still send',
  notNeeded: 'Not needed here',
  play: 'Play the week',
  pause: 'Pause',
  days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed'],
  /** Nights of the example stay, as day indexes (check-in to check-out). */
  stay: { from: 4, to: 6 },
  moments: [
    {
      day: 0,
      dayName: 'Monday',
      time: '9:41',
      meridiem: 'PM',
      title: 'Send a request',
      you: 'Pick your dates, add your guests and a valid ID. No account needed.',
      handled: 'Your request goes straight to the host.',
      alert: { title: 'Request sent', body: 'Fri to Sun · 2 guests' },
      elsewhere: null,
    },
    {
      day: 1,
      dayName: 'Tuesday',
      time: '8:15',
      meridiem: 'AM',
      title: 'Your host says yes',
      you: 'Nothing. Watch for the email.',
      handled: 'Price, payment and the cancellation policy wait on your trip page.',
      alert: { title: 'Your stay is confirmed', body: 'See your trip page for the details.' },
      elsewhere: { text: 'Hi! Just checking, is our booking confirmed?', sentAt: 'Tue 6:47 PM' },
    },
    {
      day: 3,
      dayName: 'Thursday',
      time: '3:30',
      meridiem: 'PM',
      title: 'Building pass sorted',
      you: 'Nothing. No ID photos over chat.',
      handled:
        'Where the building needs one, your host prepares the pass from your booking form. Parking too, if you added it.',
      alert: { title: 'Building pass approved', body: 'Parking B2 · Slot 14 is reserved too.' },
      elsewhere: {
        text: 'Do you need copies of our IDs for the building? Is there parking?',
        sentAt: 'Wed 8:02 AM',
      },
    },
    {
      day: 4,
      dayName: 'Friday',
      time: '12:00',
      meridiem: 'PM',
      title: 'Check-in details unlock',
      you: 'Open your trip page.',
      handled: 'Directions, Wi-Fi and house rules, plus a full stay guide where the host has one.',
      alert: { title: 'Check-in details are ready', body: 'Directions, Wi-Fi and house rules.' },
      elsewhere: { text: 'What’s the unit number and the Wi-Fi?', sentAt: 'Fri 1:10 PM' },
    },
    {
      day: 6,
      dayName: 'Sunday',
      time: '12:00',
      meridiem: 'PM',
      title: 'Check out',
      you: 'Follow the host’s check-out notes.',
      handled: 'Your deposit refund starts on your trip page.',
      alert: { title: 'Thanks for staying', body: 'Your deposit refund has started.' },
      elsewhere: { text: 'Where do we leave the keys?', sentAt: 'Sun 11:20 AM' },
    },
    {
      day: 9,
      dayName: 'Wednesday',
      time: '10:00',
      meridiem: 'AM',
      title: 'Deposit back',
      you: 'Nothing to chase.',
      handled: 'Follow the refund on your trip page until it lands.',
      alert: { title: 'Deposit refunded', body: '₱3,000 is on its way back to you.' },
      elsewhere: { text: 'Any update on our security deposit?', sentAt: 'Tue 10:31 AM' },
    },
  ] satisfies HomeV2WeekMoment[],
} as const;
