import type { ExperimentPost } from '../experiments/copy';

const browse = 'Browse stays at https://kamespace.com/properties';

export const philippineNowPosts = {
  '37-passionfest': {
    title: 'Tara, BGC!',
    audience: 'Guests',
    angle: 'Same-day event discovery for people looking for something to do in Metro Manila.',
    caption:
      'Sunday plans? BGC Passionfest is at Bonifacio High Street through Nov. 29, with Filipino food, music, and things to explore. Send this to your kasama.\n\n#KameSpace #BGCPassionfest',
    alt: 'Kame carries binoculars below the words Tara, BGC! BGC Passionfest · Nov. 29.',
    postingNote:
      'EXPIRED after Nov. 29, do not post. Was Nov. 29 only. Organic Facebook or Instagram. Use the BGC event page for the program and switch to another creative after the event.',
  },
  '38-long-weekend': {
    title: 'Monday can wait.',
    audience: 'Guests',
    angle: 'Last-minute long-weekend creative for guests who have Monday off on Bonifacio Day.',
    caption: `Got Monday off for Bonifacio Day? There’s time for one more slow breakfast. If you’re planning a quick getaway, check what’s open for your dates.\n\n${browse}\n#KameSpace #LongWeekendPH`,
    alt: 'Kame looks at a travel calendar below the headline Monday can wait. Nov. 30 · Bonifacio Day.',
    postingNote:
      'EXPIRED after Nov. 30, do not post. Was Nov. 29–30. Add the browse link sticker to Instagram Stories or use the Facebook feed version. Remove the dated post from any ongoing ad set after Nov. 30.',
  },
  '39-parol-trip': {
    title: 'Parol season, Pampanga style.',
    audience: 'Guests',
    angle:
      'Local Christmas travel creative built around the lantern displays and tradition in Pampanga.',
    caption: `May parol na, may road trip pa. Catch the Christmas lights in Pampanga, then find somewhere to rest after all the photos and merienda.\n\n${browse}\n#KameSpace #PaskongPinoy #Pampanga`,
    alt: 'Kame celebrates Philippine Christmas with a star-shaped parol. Parol season, Pampanga style.',
    postingNote:
      'Use through December. Instagram or Facebook for trip inspiration. Keep the caption free of Giant Lantern Festival dates until a confirmed organizer schedule is available.',
  },
  '40-bazaar-bags': {
    title: 'Gifts for everyone. A break for you.',
    audience: 'Guests',
    angle:
      'Holiday-shopping tie-in for guests planning a trip to the World Bazaar Festival in Pasay.',
    caption: `May pang-Monito Monita na ba? World Bazaar Festival runs Dec. 11–20 at the World Trade Center Metro Manila in Pasay. If you’re coming from out of town, plan a stay around your shopping trip.\n\n${browse}\n#KameSpace #WorldBazaarFestival`,
    alt: 'Kame carries a tower of wrapped gifts. Gifts for everyone. A break for you. Dec. 11–20 · World Trade Center Metro Manila.',
    postingNote:
      'Last day is Dec. 20, then it expires. Use as an in-event post through Dec. 20. For FB or IG use the PNG with the caption. Event tickets are separate.',
  },
  '41-game-night': {
    title: 'Game on. Stay in.',
    audience: 'Guests',
    angle:
      'A watch-party post for Filipino basketball fans during the college playoff conversation.',
    caption:
      'One possession left and nobody’s sitting down. Send this to the barkada that turns every basketball game into a watch party. 🏀\n\n#KameSpace #BasketballPH',
    alt: 'Kame cheers on a sofa beside popcorn and a basketball. Game on. Stay in.',
    postingNote:
      'Try the silent 9:16 video on TikTok, Reels, or Shorts. It works with the sound off. If you add audio, use a track cleared for your account and placement.',
  },
} satisfies Record<string, ExperimentPost>;
