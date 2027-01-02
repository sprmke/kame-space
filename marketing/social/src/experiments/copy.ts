export type ExperimentPost = {
  title: string;
  audience: 'Guests' | 'Hosts';
  angle: string;
  caption: string;
  alt: string;
  postingNote?: string;
};

const stays = 'Browse stays at https://kamespace.com/properties';

export const experimentPosts = {
  '31-rain-check': {
    title: 'Rain check? Stay in.',
    audience: 'Guests',
    angle: 'Mood-led ad for people who would happily trade a rainy itinerary for a cozy night in.',
    caption: `Rain on the window. Coffee still warm. Nowhere else you need to be. Sometimes that’s the whole trip.\n\n${stays}\n#KameSpace #StaycationPH`,
    alt: 'Kame leans on the sill of a blue arched window beside a steaming mug, watching the rain. Rain check? Stay in.',
    postingNote:
      'Use the portrait for feed, add a Browse stays link sticker to the Story, or use the landscape version with a Browse stays ad button.',
  },
  '32-pillow-pile': {
    title: 'Out of office. In a pillow pile.',
    audience: 'Guests',
    angle: 'Playful brand ad for people who need a short break and a long nap.',
    caption: `Status update: somewhere under three pillows. Replies may take one nap.\n\n${stays}\n#KameSpace #StaycationPH`,
    alt: 'Kame flops into a stack of plush pillows. Out of office. In a pillow pile.',
  },
  '33-group-chat-go': {
    title: 'The group chat said G.',
    audience: 'Guests',
    angle: 'Taglish group-chat joke for barkadas that have been planning the same trip for months.',
    caption:
      '“G ako” is easy. Getting everyone to agree on the same Saturday? That’s the plot twist. Send this to the friend who can finally make it.\n\n#KameSpace #BarkadaTrip',
    alt: 'A fictional group chat goes from “Staycation sa Saturday?” to “G ako!” and “Wait, lahat tayo free?” beside a delighted Kame.',
  },
  '34-staycation-bingo': {
    title: 'Staycation bingo',
    audience: 'Guests',
    angle: 'A screenshot-and-share game about the little things people do on a staycation.',
    caption:
      'Screenshot this and mark what you did on your last staycation. Three in a row counts. Bonus points if you still have that blurry group photo.\n\n#KameSpace #StaycationBingo',
    alt: 'A nine-square staycation bingo card, with squares for a snack run, pool photo, long nap, extra rice, free space, movie night, late breakfast, group selfie, and one more coffee.',
    postingNote:
      'For Stories, leave the board as-is so people can screenshot it, mark their squares, and share their result.',
  },
  '35-little-things': {
    title: 'The little things feel like home.',
    audience: 'Hosts',
    angle: 'A host appreciation ad about the small gestures guests remember.',
    caption:
      'A towel folded before the door opens. The keys right where you said they’d be. To the hosts who think about the little things, we see you.\n\nMeet Kame Space for hosts at https://kamespace.com/for-hosts\n#KameSpace #CondoHost',
    alt: 'Kame arranges a welcome tray with a towel, keys, and a small vase. The little things feel like home.',
  },
  '36-check-in-song': {
    title: 'What’s your check-in song?',
    audience: 'Guests',
    angle: 'An Instagram Story prompt that invites people to build a staycation playlist together.',
    caption:
      'You’ve dropped your bags and the trip has officially started. What song are you putting on first?\n\n#KameSpace',
    alt: 'Kame arrives with a teal suitcase. Above is an open space for an Instagram music sticker under the question “What’s your check-in song?”',
    postingNote:
      'On Instagram Stories, add an Add Yours Music sticker in the blank center area and pick a song available in your account’s music library to start the chain.',
  },
} satisfies Record<string, ExperimentPost>;
