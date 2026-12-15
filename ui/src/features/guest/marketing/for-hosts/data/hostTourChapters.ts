import { ADMIN_MODULE_LABEL } from '@/features/dashboard/bookings/lib/adminModuleLabels';
import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarCheck,
  CalendarRange,
  Building2,
  Clapperboard,
  CreditCard,
  DollarSign,
  FileSpreadsheet,
  FileText,
  Globe,
  ImagePlus,
  KanbanSquare,
  LayoutDashboard,
  ListChecks,
  Megaphone,
  MessageSquare,
  PhoneCall,
  Play,
  RefreshCw,
  Rocket,
  Smartphone,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

import {
  hostTourNarration,
  hostTourNarrationAudioSrc,
} from '@/features/guest/marketing/for-hosts/data/hostTourNarration';

export const HOST_TOUR_FPS = 30;

/**
 * Narration for each chapter starts this many frames after the chapter begins, so the
 * incoming transition has finished and the previous chapter's voice line has ended.
 */
export const HOST_TOUR_NARRATION_START_DELAY = 20;

export type HostTourTransitionType = 'dissolve' | 'slide' | 'push';

export interface HostTourBeat {
  at: number;
  text: string;
}

export interface HostTourChapter {
  id: string;
  /** Short chip label (chapter strip, compact player). */
  label: string;
  /** Purpose, action and outcome, aligned to the scene timeline. */
  beats?: readonly [HostTourBeat, HostTourBeat, HostTourBeat];
  /** Player readout title + description (under the video). */
  title: string;
  description: string;
  narration: string;
  audioSrc: string;
  icon: LucideIcon;
  /** Intro and outro title cards stay off the chapter strip. */
  bookend?: boolean;
  /** Scene length in frames, measured from the narration with a one-second closing hold. */
  durationInFrames: number;
  /** Overlap (in frames) of the transition that plays *entering* this chapter. 0 for the first. */
  transitionInFrames: number;
  transitionType: HostTourTransitionType;
}

type ChapterMeta = Omit<HostTourChapter, 'narration' | 'audioSrc'>;

const FADE = 15;
/** Act boundaries: a slightly longer cross-fade. A slide pushes the whole frame ~60px per
 * 30fps step, which reads as a stutter, so every cut is a fade. */
const ACT = 20;

const chapterMeta: ChapterMeta[] = [
  {
    id: 'intro',
    label: 'Intro',
    title: 'Run your rentals from one workspace',
    description: 'Manage properties, parking, bookings, and your team.',
    icon: Play,
    bookend: true,
    durationInFrames: 438,
    transitionInFrames: 0,
    transitionType: 'dissolve',
  },
  {
    id: 'setup-guide',
    label: 'Guided setup',
    beats: [
      { at: 0, text: 'A clear checklist from day one' },
      { at: 54, text: 'Add rates without the guesswork' },
      { at: 152, text: 'Save once and continue' },
    ],
    title: 'Get ready to host without the hassle',
    description: 'A guided checklist covers your listing, rates, rules, and team.',
    icon: ListChecks,
    durationInFrames: 420,
    transitionInFrames: ACT,
    transitionType: 'dissolve',
  },
  {
    id: 'portfolio',
    label: 'Organization dashboard',
    beats: [
      { at: 0, text: 'See every listing together' },
      { at: 34, text: 'Compare listings side by side' },
      { at: 83, text: 'See combined monthly revenue' },
    ],
    title: 'See the whole organization in one view',
    description: 'Compare property and parking performance from your organization dashboard.',
    icon: Building2,
    durationInFrames: 417,
    transitionInFrames: FADE,
    transitionType: 'dissolve',
  },
  {
    id: 'command-center',
    label: 'Property dashboard',
    beats: [
      { at: 0, text: 'Know what needs attention today' },
      { at: 34, text: 'Check the booking calendar' },
      { at: 110, text: 'Find what needs attention' },
    ],
    title: 'See what needs attention',
    description: 'Check property earnings, the calendar, arrivals, and outstanding work.',
    icon: LayoutDashboard,
    durationInFrames: 420,
    transitionInFrames: FADE,
    transitionType: 'dissolve',
  },
  {
    id: 'booking-workflow',
    label: 'Bookings',
    beats: [
      { at: 0, text: 'Review a new booking request' },
      { at: 52, text: 'Move to Pending Documents' },
      { at: 130, text: 'Send check-in details' },
    ],
    title: 'Move a booking from request to check-in',
    description: 'Review requests and let your booking rules handle documents and guest emails.',
    icon: BookOpen,
    durationInFrames: 428,
    transitionInFrames: ACT,
    transitionType: 'dissolve',
  },
  {
    id: 'bookings-board',
    label: 'Board',
    beats: [
      { at: 0, text: 'See bookings by stage' },
      { at: 34, text: 'Drag to Pending Documents' },
      { at: 128, text: 'Open a manual booking' },
    ],
    title: 'Move bookings in Kanban',
    description: 'Move a booking to an allowed stage or add a walk-in or phone booking.',
    icon: KanbanSquare,
    durationInFrames: 414,
    transitionInFrames: FADE,
    transitionType: 'dissolve',
  },
  {
    id: 'data-import',
    label: 'AI import',
    beats: [
      { at: 0, text: 'Bring over your spreadsheet' },
      { at: 42, text: 'Check the suggested field matches' },
      { at: 112, text: 'See which rows are ready' },
    ],
    title: 'Import bookings with AI-assisted mapping',
    description: 'Upload a spreadsheet and review suggested matches before importing.',
    icon: FileSpreadsheet,
    durationInFrames: 421,
    transitionInFrames: FADE,
    transitionType: 'dissolve',
  },
  {
    id: 'channel-sync',
    label: 'Airbnb sync',
    beats: [
      { at: 0, text: 'Keep calendars in sync' },
      { at: 34, text: 'Import Airbnb reservations for review' },
      { at: 122, text: 'Share the guest form link' },
    ],
    title: 'Sync calendars with Airbnb',
    description: 'Import reservations for review and share busy dates through your calendar link.',
    icon: RefreshCw,
    durationInFrames: 443,
    transitionInFrames: FADE,
    transitionType: 'dissolve',
  },
  {
    id: 'pricing',
    label: ADMIN_MODULE_LABEL.pricing,
    beats: [
      { at: 0, text: 'Set rates for open nights' },
      { at: 52, text: 'Turn on and preview Smart Pricing' },
      { at: 150, text: 'Apply rates to your calendar' },
    ],
    title: 'Preview Smart Pricing',
    description: 'Set a rate range, review suggested prices, and apply them to open nights.',
    icon: CalendarRange,
    durationInFrames: 402,
    transitionInFrames: ACT,
    transitionType: 'dissolve',
  },
  {
    id: 'finance',
    label: 'Finance',
    beats: [
      { at: 0, text: 'See income, expenses and profit' },
      { at: 101, text: 'Choose what to include' },
      { at: 145, text: 'Export your finance report' },
    ],
    title: 'See your property’s finances',
    description: 'Track booking income, record expenses, and export your report.',
    icon: DollarSign,
    durationInFrames: 409,
    transitionInFrames: FADE,
    transitionType: 'dissolve',
  },
  {
    id: 'maintenance',
    label: 'Maintenance',
    beats: [
      { at: 0, text: 'Track recurring upkeep' },
      { at: 70, text: 'Edit and mark a reminder done' },
      { at: 131, text: 'See the completed reminder' },
    ],
    title: 'Keep up with maintenance',
    description: 'Schedule tasks, get reminders, and mark jobs done.',
    icon: Wrench,
    durationInFrames: 425,
    transitionInFrames: FADE,
    transitionType: 'dissolve',
  },
  {
    id: 'analytics',
    label: 'Analytics',
    beats: [
      { at: 0, text: 'Track occupancy and nightly rates' },
      { at: 54, text: 'Open the AI review' },
      { at: 100, text: 'See what to improve next' },
    ],
    title: 'Review your property’s performance',
    description: 'See occupancy and rates, then open AI Review for suggestions.',
    icon: BarChart3,
    durationInFrames: 418,
    transitionInFrames: FADE,
    transitionType: 'dissolve',
  },
  {
    id: 'guest-inbox',
    label: ADMIN_MODULE_LABEL.inbox,
    beats: [
      { at: 0, text: 'Read all guest messages together' },
      { at: 55, text: 'Review the AI suggested reply' },
      { at: 150, text: 'Send the reply from your inbox' },
    ],
    title: 'Manage messages in Guest Inbox',
    description:
      'Read website, Facebook, and Instagram messages. Review suggested replies before sending.',
    icon: MessageSquare,
    durationInFrames: 452,
    transitionInFrames: ACT,
    transitionType: 'dissolve',
  },
  {
    id: 'ai-receptionist',
    label: 'AI receptionist',
    beats: [
      { at: 0, text: 'Offer a voice call in guest chat' },
      { at: 62, text: 'Kame answers a check-in question' },
      { at: 194, text: 'Guest can message the host' },
    ],
    title: 'Let guests call Kame from chat',
    description: 'Where enabled, guests can ask Kame about the property or message the host.',
    icon: PhoneCall,
    durationInFrames: 374,
    transitionInFrames: FADE,
    transitionType: 'dissolve',
  },
  {
    id: 'public-pages',
    label: 'Public pages',
    beats: [
      { at: 0, text: 'Customize your guest pages' },
      { at: 40, text: 'Edit the showcase headline' },
      { at: 92, text: 'See the guest preview update' },
    ],
    title: 'Preview your public pages as you edit',
    description: 'Edit your listing, stay guide, or showcase and see how it looks.',
    icon: Globe,
    durationInFrames: 412,
    transitionInFrames: FADE,
    transitionType: 'dissolve',
  },
  {
    id: 'guest-booking',
    label: 'Book direct',
    beats: [
      { at: 0, text: 'Get found by direct guests' },
      { at: 58, text: 'Pick open dates on your listing' },
      { at: 156, text: 'Open the booking request' },
    ],
    title: 'Let guests request a direct booking',
    description: 'Guests can find the listing, choose open dates, and submit a booking request.',
    icon: CalendarCheck,
    durationInFrames: 400,
    transitionInFrames: FADE,
    transitionType: 'dissolve',
  },
  {
    id: 'guest-journey',
    label: 'Guest stay',
    beats: [
      { at: 0, text: 'Welcome guests with a stay guide' },
      { at: 48, text: 'Help guests through chat' },
      { at: 156, text: 'Collect a review at checkout' },
    ],
    title: 'Show guests what to expect',
    description: 'Guests open the stay guide, message the host, and leave a review at checkout.',
    icon: Smartphone,
    durationInFrames: 419,
    transitionInFrames: FADE,
    transitionType: 'dissolve',
  },
  {
    id: 'templates',
    label: 'Templates',
    beats: [
      { at: 0, text: 'Set up your check-in email' },
      { at: 48, text: 'Customize the email guests receive' },
      { at: 96, text: 'Preview with sample guest details' },
    ],
    title: 'Preview your guest emails',
    description: 'Edit the check-in email and preview it with sample guest details.',
    icon: FileText,
    durationInFrames: 420,
    transitionInFrames: FADE,
    transitionType: 'dissolve',
  },
  {
    id: 'marketing-studio',
    label: 'Content Studio',
    beats: [
      { at: 0, text: 'Create content for your listing' },
      { at: 52, text: 'Design posts and edit videos' },
      { at: 154, text: 'Find your next post idea' },
    ],
    title: 'Create content in Content Studio',
    description: 'Create calendars, posts, and videos. Open Plan for ideas based on your listing.',
    icon: Megaphone,
    durationInFrames: 425,
    transitionInFrames: ACT,
    transitionType: 'dissolve',
  },
  {
    id: 'ai-photo',
    label: 'AI photos',
    beats: [
      { at: 0, text: 'Start with a reference photo' },
      { at: 55, text: 'Choose a look and generate' },
      { at: 124, text: 'Review the photo result' },
    ],
    title: 'Generate an image from your photos',
    description: 'Add a reference photo, describe the shot, and review the generated image.',
    icon: ImagePlus,
    durationInFrames: 394,
    transitionInFrames: FADE,
    transitionType: 'dissolve',
  },
  {
    id: 'ai-video',
    label: 'AI video',
    beats: [
      { at: 0, text: 'Start with a property photo' },
      { at: 38, text: 'Choose a camera move and generate' },
      { at: 110, text: 'Preview the finished clip' },
    ],
    title: 'Turn a photo into a short clip',
    description: 'Start with a photo, choose a camera move, and preview the generated clip.',
    icon: Clapperboard,
    durationInFrames: 397,
    transitionInFrames: FADE,
    transitionType: 'dissolve',
  },
  {
    id: 'team',
    label: 'Team',
    beats: [
      { at: 0, text: 'Give your team the right access' },
      { at: 48, text: 'Choose their property role' },
      { at: 146, text: 'Track the pending invite' },
    ],
    title: 'Give each teammate the right access',
    description: 'Invite people and give them a role that matches their work.',
    icon: Users,
    durationInFrames: 381,
    transitionInFrames: ACT,
    transitionType: 'dissolve',
  },
  {
    id: 'notifications',
    label: 'Alerts',
    beats: [
      { at: 0, text: 'Set up Telegram alerts' },
      { at: 38, text: 'Choose where alerts go' },
      { at: 93, text: 'See what your team receives' },
    ],
    title: 'Send alerts to your Telegram group',
    description: 'Choose the booking, inbox, and maintenance alerts you want to receive.',
    icon: Bell,
    durationInFrames: 410,
    transitionInFrames: FADE,
    transitionType: 'dissolve',
  },
  {
    id: 'ai-mode',
    label: 'AI mode',
    beats: [
      { at: 0, text: 'Ask Kame about your bookings' },
      { at: 62, text: 'Get an answer from your workspace' },
      { at: 112, text: 'Open relevant bookings beside chat' },
    ],
    title: 'Ask Kame about your bookings',
    description: 'Ask about your listings and open the relevant workspace beside the chat.',
    icon: MessageSquare,
    durationInFrames: 390,
    transitionInFrames: FADE,
    transitionType: 'dissolve',
  },
  {
    id: 'plans-billing',
    label: 'Plans',
    beats: [
      { at: 0, text: 'Compare plans priced per property' },
      { at: 38, text: 'Open organization billing' },
      { at: 78, text: 'See the plan and renewal date' },
    ],
    title: 'Manage your organization plan',
    description: 'One organization plan, priced per covered property.',
    icon: CreditCard,
    durationInFrames: 404,
    transitionInFrames: FADE,
    transitionType: 'dissolve',
  },
  {
    id: 'outro',
    label: 'Start free',
    title: 'Start free today',
    description: 'Set up your first property or parking listing.',
    icon: Rocket,
    bookend: true,
    durationInFrames: 414,
    transitionInFrames: ACT,
    transitionType: 'dissolve',
  },
];

const narrationById = Object.fromEntries(hostTourNarration.map((line) => [line.id, line.text]));

export const hostTourChapters: HostTourChapter[] = chapterMeta.map((chapter) => {
  const narration = narrationById[chapter.id];
  if (!narration) {
    throw new Error(`Missing narration for host tour chapter "${chapter.id}"`);
  }
  return {
    ...chapter,
    narration,
    audioSrc: hostTourNarrationAudioSrc(chapter.id),
  };
});

/** Feature chapters only (no intro/outro) — the "N features" count used in page copy. */
export const HOST_TOUR_FEATURE_COUNT = hostTourChapters.filter(
  (chapter) => !chapter.bookend
).length;

/** Per-chapter scene length, in frames. */
export const HOST_TOUR_CHAPTER_DURATIONS: number[] = hostTourChapters.map(
  (chapter) => chapter.durationInFrames
);

/** Per-chapter entering-transition overlap, in frames (index 0 is 0). */
export const HOST_TOUR_CHAPTER_TRANSITIONS: number[] = hostTourChapters.map(
  (chapter) => chapter.transitionInFrames
);

/**
 * Cumulative start frame of each chapter on the composition timeline, accounting for
 * `TransitionSeries` overlap: `start[i] = start[i-1] + duration[i-1] - transition[i]`.
 */
export const HOST_TOUR_CHAPTER_STARTS: number[] = hostTourChapters.reduce<number[]>(
  (starts, chapter, index) => {
    if (index === 0) {
      starts.push(0);
      return starts;
    }
    const previousStart = starts[index - 1];
    const previousDuration = hostTourChapters[index - 1].durationInFrames;
    starts.push(previousStart + previousDuration - chapter.transitionInFrames);
    return starts;
  },
  []
);

/** Total composition length: sum of scene durations minus all transition overlaps. */
export const HOST_TOUR_DURATION_IN_FRAMES =
  HOST_TOUR_CHAPTER_DURATIONS.reduce((total, frames) => total + frames, 0) -
  HOST_TOUR_CHAPTER_TRANSITIONS.reduce((total, frames) => total + frames, 0);

/** Index of the chapter that owns a given frame (last chapter whose start is at or before it). */
export function hostTourChapterIndexAtFrame(frame: number): number {
  let index = 0;
  for (let i = 0; i < HOST_TOUR_CHAPTER_STARTS.length; i += 1) {
    if (HOST_TOUR_CHAPTER_STARTS[i] <= frame) {
      index = i;
    } else {
      break;
    }
  }
  return index;
}

/** The readout changes on the same frame as the demonstration, including when seeking. */
export function hostTourBeatIndexAtFrame(beats: readonly HostTourBeat[], frame: number): number {
  return beats.reduce((active, beat, index) => (beat.at <= frame ? index : active), 0);
}
