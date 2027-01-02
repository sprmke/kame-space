import { ArrowRight, ArrowLeftRight, Calendar, MessageCircle } from 'lucide-react';
import { Img } from 'remotion';

import arrival from '../../../../ui/public/assets/mascot/arrival.png';
import confirmed from '../../../../ui/public/assets/mascot/booking-confirmed.png';
import favorites from '../../../../ui/public/assets/mascot/favorites.png';
import inbox from '../../../../ui/public/assets/mascot/guest-inbox.png';
import parkingGuide from '../../../../ui/public/assets/mascot/parking-guide.png';
import parking from '../../../../ui/public/assets/mascot/parking-listings.png';
import pool from '../../../../ui/public/assets/mascot/pool-float.png';
import calendar from '../../../../ui/public/assets/mascot/pricing-calendar.png';
import checkIn from '../../../../ui/public/assets/mascot/template-check-in-instructions.png';
import { Box, Cta, Diamond, Em, Frame, Headline, Sub, useFrameCtx, Wordmark } from '../primitives';
import { c, type Format, type FormatId, type ToneName } from '../theme';
import { hostGuestPosts } from './copy';

type PostId = keyof typeof hostGuestPosts;
type Creative = {
  lines: [string, string];
  text: string;
  image: string;
  tone: ToneName;
  detail?: 'chat' | 'sync';
};

const singlePosts: [PostId, Creative][] = [
  [
    '24-weekend-stays',
    {
      lines: ['Where to', 'this weekend?'],
      text: 'Find stays for the dates you have in mind.',
      image: pool,
      tone: 'sand',
    },
  ],
  [
    '25-find-parking',
    {
      lines: ['Where do', 'we park?'],
      text: 'Find a spot before you head out.',
      image: parking,
      tone: 'night',
    },
  ],
  [
    '26-save-a-stay',
    {
      lines: ['Love it?', 'Save it.'],
      text: 'Keep your favorite stays handy.',
      image: favorites,
      tone: 'paper',
    },
  ],
  [
    '27-one-guest-inbox',
    {
      lines: ['Where did they', 'message you?'],
      text: 'Bring connected channels into one Guest Inbox.',
      image: inbox,
      tone: 'night',
      detail: 'chat',
    },
  ],
  [
    '28-calendar-sync',
    {
      lines: ['Two calendars.', 'Less date juggling.'],
      text: 'Sync availability with Airbnb.',
      image: calendar,
      tone: 'paper',
      detail: 'sync',
    },
  ],
];

const checkInSlides: Creative[] = [
  {
    lines: ['Arrive ready', 'to check in.'],
    text: 'Three things to do before you reach the lobby.',
    image: arrival,
    tone: 'sand',
  },
  {
    lines: ['Find your', 'stay guide.'],
    text: 'Check your email for a link from your host.',
    image: confirmed,
    tone: 'paper',
  },
  {
    lines: ['Check the', 'parking notes.'],
    text: 'Driving in? See what your host says about where to park.',
    image: parkingGuide,
    tone: 'paper',
  },
  {
    lines: ['Keep the link', 'handy.'],
    text: 'Open your stay guide when you arrive for your host’s check-in steps.',
    image: checkIn,
    tone: 'sand',
  },
];

function ProductDetail({ detail }: { detail: NonNullable<Creative['detail']> }) {
  const { t } = useFrameCtx();
  const pill = {
    display: 'flex',
    alignItems: 'center',
    gap: 14,
    padding: '17px 24px',
    background: t.surface,
    border: `1px solid ${t.line}`,
    borderRadius: 26,
    fontWeight: 700,
    fontSize: 28,
  };

  return detail === 'chat' ? (
    <div style={{ ...pill, marginLeft: 72, borderBottomLeftRadius: 5 }}>
      <MessageCircle size={30} color={t.accent} />
      Hi po, may parking?
    </div>
  ) : (
    <div style={{ display: 'flex', gap: 15, alignItems: 'center' }}>
      <div style={pill}>
        <Calendar size={27} color={t.accent} /> Airbnb
      </div>
      <ArrowLeftRight size={28} color={t.accent} />
      <div style={pill}>Kame Space</div>
    </div>
  );
}

function Progress({ index }: { index: number }) {
  const { t } = useFrameCtx();

  return (
    <div
      style={{
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: 148,
        height: 34,
      }}
    >
      <div style={{ position: 'absolute', inset: '15px 4px', background: t.line }} />
      {checkInSlides.map((slide, i) => (
        <Diamond
          key={slide.image}
          size={i === index ? 17 : 11}
          color={i <= index ? t.mark : t.line}
        />
      ))}
    </div>
  );
}

function Poster({ creative, id, index }: { creative: Creative; id: PostId; index?: number }) {
  const { kind, M, W, H, t } = useFrameCtx();
  const story = kind === 'vertical';
  const post = hostGuestPosts[id];
  const carousel = index !== undefined;
  const hasNext = carousel && index < checkInSlides.length - 1;
  const artTop = story ? 746 : 440;
  const artHeight = story ? 998 : 742;
  const artWidth = W - 2 * M;
  const ink = t.dark ? c.nightSurface : creative.tone === 'sand' ? c.sandLine : c.tintPlane;
  const footerTop = H - 148;

  return (
    <>
      <Box
        x={M}
        y={story ? 255 : 72}
        w={artWidth}
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
      >
        <Wordmark size={36} />
        {carousel && <Progress index={index} />}
      </Box>
      <Box x={M} y={story ? 338 : 154} w={artWidth}>
        <Headline size={92}>
          {creative.lines[0]}
          <br />
          <Em>{creative.lines[1]}</Em>
        </Headline>
        <Sub size={32} style={{ marginTop: 20, maxWidth: 840 }}>
          {creative.text}
        </Sub>
      </Box>
      <Box
        x={M}
        y={artTop}
        w={artWidth}
        h={artHeight}
        style={{ overflow: 'hidden', borderRadius: 54, background: ink }}
      >
        <Img
          src={creative.image}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            transform: creative.detail ? 'translateY(4%) scale(0.86)' : 'scale(1.03)',
          }}
        />
        {creative.detail && (
          <div
            style={{
              position: 'absolute',
              top: story ? 64 : 40,
              left: 0,
              right: 0,
              display: 'flex',
              justifyContent: 'center',
            }}
          >
            <ProductDetail detail={creative.detail} />
          </div>
        )}
      </Box>
      <Box
        x={M}
        y={story ? 636 : footerTop}
        w={artWidth}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
      >
        {hasNext ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              color: t.accent,
              fontWeight: 700,
              fontSize: 30,
            }}
          >
            {index === 0 ? 'Swipe for the checklist' : 'Next'}
            <ArrowRight size={27} />
          </div>
        ) : (
          <>
            <Cta>{post.cta}</Cta>
            <span style={{ fontSize: 27, fontWeight: 600, color: t.sub }}>kamespace.com</span>
          </>
        )}
      </Box>
    </>
  );
}

const stillFormats: FormatId[] = ['portrait', 'story'];

const posterStills = singlePosts.map(([id, creative]) => {
  const Concept = ({ format }: { format: Format }) => (
    <Frame format={format} tone={creative.tone}>
      <Poster id={id} creative={creative} />
    </Frame>
  );
  return [id, Concept, stillFormats] as const;
});

function ArrivalPoll({ format }: { format: Format }) {
  return (
    <Frame format={format} tone="brand">
      <Box x={84} y={255}>
        <Wordmark size={36} />
      </Box>
      <Box x={84} y={350}>
        <Headline size={104}>
          What do you
          <br />
          <Em>check first?</Em>
        </Headline>
        <Sub size={36} style={{ marginTop: 24 }}>
          You’re about to arrive at your stay.
        </Sub>
      </Box>
      <Box x={84} y={1040} w={912} h={720} style={{ background: c.sand, borderRadius: 54 }}>
        <Img src={arrival} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
      </Box>
    </Frame>
  );
}

export const hostGuestStills = [
  ...posterStills,
  ['30-arrival-poll', ArrivalPoll, ['story'] as FormatId[]] as const,
];

function CheckInSlide({ index, format }: { index: number; format: Format }) {
  const creative = checkInSlides[index];
  return (
    <Frame format={format} tone={creative.tone}>
      <Poster id="29-check-in-carousel" creative={creative} index={index} />
    </Frame>
  );
}

export const hostGuestCarousels = [
  ['29-check-in-carousel', checkInSlides.length, CheckInSlide] as const,
];
