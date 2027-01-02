import type { ExperimentPost } from '../experiments/copy';

const stays = 'Browse stays at https://kamespace.com/properties';
const hosts = 'Explore host tools at https://kamespace.com/for-hosts';

export const christmasPosts = {
  '42-christmas-homecoming': {
    title: 'Sa wakas, uwi na.',
    audience: 'Guests',
    angle:
      'A Christmas homecoming ad for guests visiting family and looking for a place to stay nearby.',
    caption: `The first hug is the best part. If everyone’s coming home for Christmas, find a stay near the family and leave a little more time for kwentuhan.\n\n${stays}\n#KameSpace #PaskongPinoy`,
    alt: 'Kame walks home with a teal suitcase, a small star parol, and a balikbayan box. Sa wakas, uwi na.',
    postingNote:
      'Use early to mid-December for trip planning. Add the Browse stays link to the Story.',
  },
  '43-christmas-stay-guide': {
    title: 'Parol up. Check-in sorted.',
    audience: 'Guests',
    angle: 'An arrival reminder for guests who already have a holiday booking.',
    caption:
      'Long drive, bags in both hands, and now you need the check-in steps. If your host shared a Kame Space Stay Guide, keep the link from your ready-for-check-in email handy. It can include check-in, parking, and house rules.\n\n#KameSpace #ChristmasStaycation',
    alt: 'Kame opens a teal door beside a Christmas parol. Parol up. Check-in sorted. Keep your stay guide handy.',
    postingNote:
      'Use before peak Christmas arrivals. The guide is available when provided by the host on eligible properties.',
  },
  '44-christmas-parking': {
    title: 'Regalo? Check. Parking?',
    audience: 'Guests',
    angle: 'A playful parking ad for guests bringing gifts to a Christmas gathering.',
    caption:
      'May regalo na sa trunk. May parking na ba? Browse parking near your destination and check what’s available for your dates before everyone piles into the car.\n\nBrowse parking at https://kamespace.com/parkings\n#KameSpace #PaskongPinoy',
    alt: 'Kame stands beside a teal car with wrapped gifts visible in its open trunk. Regalo? Check. Parking?',
    postingNote:
      'Use in the run-up to Christmas parties and family visits. Link the Story to Browse parking.',
  },
  '45-noche-buena-inbox': {
    title: 'Noche Buena. May nag-chat.',
    audience: 'Hosts',
    angle:
      'A host ad about handling holiday questions from website chat and connected social channels.',
    caption: `First bite of bibingka. Then a message: “Hi po, saan po parking?” Keep guest conversations together in Guest Inbox. Website chat is available, and you can connect Messenger and Instagram on Business or higher.\n\n${hosts}\n#KameSpace #PaskongHost`,
    alt: 'Kame checks a phone beside bibingka while a sample guest message asks “Hi po, saan po parking?” Noche Buena. May nag-chat.',
    postingNote:
      'Use the week before Christmas. The message on the creative is a fictional example.',
  },
  '46-christmas-calendar': {
    title: 'Two calendars. One Noche Buena.',
    audience: 'Hosts',
    angle: 'A holiday availability ad for hosts with Airbnb and Kame Space listings.',
    caption: `Hosting over Christmas? Connect Airbnb and Kame Space with two-way iCal on Pro or higher so busy dates can sync across calendars. Give each platform time to refresh, and check the dates before you confirm a holiday booking.\n\n${hosts}\n#KameSpace #CondoHostPH`,
    alt: 'Kame holds a calendar beside connected Airbnb and Kame Space labels. Two calendars. One Noche Buena.',
    postingNote: 'Use early in December while hosts are still preparing their calendars.',
  },
  '47-christmas-host-checklist': {
    title: 'The holiday host checklist',
    audience: 'Hosts',
    angle: 'A four-slide carousel hosts can save before the Christmas check-in rush.',
    caption: `Save this before the Christmas rush. Review your blocked dates and nightly rates, open the arrivals you’re expecting, and check the instructions guests will see. If you use the Stay Guide on Pro or higher, review it before the ready-for-check-in email goes out.\n\n${hosts}\n#KameSpace #ChristmasHosting`,
    alt: 'A four-slide Kame carousel covers holiday rates and blocked dates, booking arrival details, and the Stay Guide.',
    postingNote:
      'Post slides 1–4 in order as an Instagram or Facebook carousel. Use a week before busy arrival dates.',
  },
} satisfies Record<string, ExperimentPost>;
