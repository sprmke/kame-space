/** Per-chapter voiceover for the Remotion host tour. Each line explains value, action, and result. */
export const HOST_TOUR_NARRATION_PUBLIC_DIR = '/marketing/for-hosts/narration';

export const hostTourNarration = [
  {
    id: 'intro',
    text: 'Hosting should not mean jumping between spreadsheets, messages, and calendars all day. Kame Space brings your properties, parking, bookings, guests, and team into one clear workspace.',
  },
  {
    id: 'setup-guide',
    text: 'Getting started is guided from the beginning. Follow one checklist to add your listing details, photos, rates, and house rules, so you can get ready to host without guessing what comes next.',
  },
  {
    id: 'portfolio',
    text: 'Your organization dashboard brings every property and parking listing together. Compare revenue, bookings, and occupancy in one view, then open the listing that needs your attention.',
  },
  {
    id: 'command-center',
    text: 'Inside each property, the dashboard gives you a clear plan for the day. See earnings, upcoming arrivals, the booking calendar, and anything waiting for you before it becomes a problem.',
  },
  {
    id: 'booking-workflow',
    text: 'Every booking follows a clear path from request to check-in. You review the guest and move the stay forward, while Kame Space handles the right document requests and guest emails at each stage.',
  },
  {
    id: 'bookings-board',
    text: 'The bookings board shows every stay by stage, so your team can see what is pending at a glance. Move a booking forward, or add a phone or walk-in reservation without leaving the page.',
  },
  {
    id: 'data-import',
    text: 'Already managing bookings in a spreadsheet? Upload it instead of typing every stay again. AI suggests how the columns match, and you review the rows before anything is imported.',
  },
  {
    id: 'channel-sync',
    text: 'Connect your Airbnb calendar to keep availability in step. New reservations come in for review, busy dates can be shared back, and each guest gets a form link to complete the details you need.',
  },
  {
    id: 'pricing',
    text: 'Set nightly rates directly on the calendar, or let Smart Pricing prepare suggestions within your limits. You can preview every change first, then apply the rates only when they look right.',
  },
  {
    id: 'finance',
    text: 'Finance puts booking income and property expenses in the same report. Choose the period you want to review, see the profit left after costs, and export the numbers when you need them.',
  },
  {
    id: 'maintenance',
    text: 'Keep routine upkeep from becoming an emergency. Schedule recurring work, see what is due, and mark each reminder complete so everyone knows the property is ready for the next guest.',
  },
  {
    id: 'analytics',
    text: 'Analytics turns your booking history into a clearer picture of performance. Track occupancy and nightly rates, then use AI Review to find practical areas you may want to improve next.',
  },
  {
    id: 'guest-inbox',
    text: 'Guest Inbox keeps website, Facebook, and Instagram conversations together, so messages are less likely to be missed. AI can prepare a reply, but you review and send it when you are comfortable.',
  },
  {
    id: 'ai-receptionist',
    text: 'When voice is available for your property, guests can call Kame from chat for quick answers about their stay. If they still need help, they can return to chat and message your team.',
  },
  {
    id: 'public-pages',
    text: 'Public Pages gives you control over what guests see before and during a stay. Edit your listing, showcase, or stay guide, and check the live preview before you publish your changes.',
  },
  {
    id: 'guest-booking',
    text: 'Your direct booking page gives guests a clear path from discovery to request. They can explore the listing, choose open dates, review the price, and send their booking details to you.',
  },
  {
    id: 'guest-journey',
    text: 'After booking, guests still have one place to go. The stay guide keeps arrival details close, chat connects them with your team, and checkout collects their review and voucher reward.',
  },
  {
    id: 'templates',
    text: 'Reusable email templates keep important guest instructions consistent. Write your check-in message once, preview it with sample guest details, and let the booking workflow send it at the right stage.',
  },
  {
    id: 'marketing-studio',
    text: 'Content Studio helps you keep marketing moving without starting from a blank page. Plan what to share, design posts and availability calendars, and edit short videos in the same workspace.',
  },
  {
    id: 'ai-photo',
    text: 'When you need a new visual, AI Photo can start from one of your property images. Choose a look, describe the result you want, and review the generated image before using it.',
  },
  {
    id: 'ai-video',
    text: 'AI Clip turns a property photo into a short moving scene for social content. Pick a camera movement, generate the clip, and preview the result before adding it to your campaign.',
  },
  {
    id: 'team',
    text: 'You do not have to give every teammate full access. Invite people to the properties they help manage, choose a role that fits their work, and keep the rest of your organization private.',
  },
  {
    id: 'notifications',
    text: 'Telegram alerts help your team respond without watching the dashboard all day. Choose which booking, inbox, and maintenance updates matter, then send them to the group your team already checks.',
  },
  {
    id: 'ai-mode',
    text: 'When you need an answer, ask Kame in plain language instead of searching through pages. It can find the relevant bookings and open the workspace beside the conversation for you to review.',
  },
  {
    id: 'plans-billing',
    text: 'Plans and billing stay at the organization level, so there is one place to manage them. Compare what each plan includes, see the properties covered, and check your next renewal date.',
  },
  {
    id: 'outro',
    text: 'Kame Space is here to make hosting feel more organized, less repetitive, and easier for your team and guests. Start free, add your first listing, and grow when you are ready.',
  },
] as const;

export type HostTourNarrationId = (typeof hostTourNarration)[number]['id'];

export function hostTourNarrationAudioSrc(id: string): string {
  return `${HOST_TOUR_NARRATION_PUBLIC_DIR}/${id}.mp3`;
}
