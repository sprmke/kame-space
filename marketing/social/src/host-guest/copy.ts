type Post = {
  audience: 'Guests' | 'Hosts';
  angle: string;
  caption: string;
  cta: string;
  path: string;
  alt: string;
  postingNote?: string;
};

export const hostGuestPosts = {
  '24-weekend-stays': {
    audience: 'Guests',
    angle: 'Discovery ad for guests planning a weekend stay.',
    caption:
      'Quick weekend out of town? Pick a destination and your dates to see which stays are available on Kame Space. Send your shortlist to the group chat and finally get that trip on the calendar.',
    cta: 'Browse stays',
    path: '/properties',
    alt: 'Kame relaxes in a red and white pool float. Headline: Where to this weekend?',
  },
  '25-find-parking': {
    audience: 'Guests',
    angle: 'Problem-and-solution ad for guests driving to their destination.',
    caption:
      'Driving to your staycation? Browse parking listings near your destination and check availability for your dates before you leave.',
    cta: 'Browse parking',
    path: '/parkings',
    alt: 'Kame crouches next to a toy car on a marked parking bay. Headline: Where do we park?',
  },
  '26-save-a-stay': {
    audience: 'Guests',
    angle: 'Product tip for guests comparing stays or waiting for friends to pick dates.',
    caption:
      'Found a condo you like but the group chat still hasn’t picked a date? Tap the heart while signed in. You can come back to your saved stays in Favorites when everyone’s ready.',
    cta: 'Browse stays',
    path: '/properties',
    alt: 'Kame holds an album of favorite stays. Headline: Love it? Save it.',
  },
  '27-one-guest-inbox': {
    audience: 'Hosts',
    angle: 'Relatable question post for hosts who answer guests across several channels.',
    caption:
      '“Hi po, may parking?” It could come from anywhere. Reply to website chat in Guest Inbox, and bring in Messenger and Instagram DMs when you connect Meta on Business or higher.',
    cta: 'Explore Guest Inbox',
    path: '/for-hosts',
    alt: 'Kame holds a mailbag beside a message bubble saying “Hi po, may parking?” Headline: Where did they message you?',
  },
  '28-calendar-sync': {
    audience: 'Hosts',
    angle: 'Product-benefit ad for hosts who manage availability on Airbnb and Kame Space.',
    caption:
      'Still crossing out Airbnb dates by hand? Connect your Airbnb and Kame Space calendars with two-way iCal on Pro or higher. Calendar updates follow each platform’s refresh schedule.',
    cta: 'Explore calendar sync',
    path: '/for-hosts',
    alt: 'Kame holds a calendar between Airbnb and Kame Space labels. Headline: Two calendars. Less date juggling.',
  },
  '29-check-in-carousel': {
    audience: 'Guests',
    angle:
      'Saveable four-slide guide to check-in, from finding the email to pulling up the stay guide on arrival.',
    caption:
      'Save this for your next Kame Space stay. If your host shares a stay guide, look for the link in your ready-for-check-in email. It has your arrival steps and any parking notes your host included. Keep the link handy when you get there.',
    cta: 'Browse stays',
    path: '/properties',
    alt: 'A four-slide carousel shows Kame with a suitcase, keys, a parking sign and a front door as guests prepare to check in.',
  },
  '30-arrival-poll': {
    audience: 'Guests',
    angle: 'Instagram Story poll about which detail travelers look for first before they arrive.',
    caption:
      'Which do you look up first before you arrive? Your Kame Space stay guide can have both when your host includes them.',
    cta: 'Browse stays',
    path: '/properties',
    alt: 'Kame waits with a teal suitcase. Poll question: What do you check first?',
    postingNote:
      'Place an Instagram Poll sticker in the open space under the question. Use “Check-in time” and “Where to park” as the options.',
  },
} satisfies Record<string, Post>;

export function hostGuestCaption(post: Post) {
  return `${post.caption}\n\n${post.cta} at https://kamespace.com${post.path}\n#KameSpace`;
}
