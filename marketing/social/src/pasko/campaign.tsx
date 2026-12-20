import { ArrowLeftRight, ArrowRight, CalendarDays, Check, MapPin } from 'lucide-react';
import { Img } from 'remotion';

import calendar from '../../../../ui/public/assets/mascot/pricing-calendar.png';
import parol from '../../../../ui/public/assets/mascot/christmas-parol.png';
import booking from '../../../../ui/public/assets/mascot/new-booking.png';
import { CampaignAction, CampaignHeadline, CampaignMark } from '../experiments/layout';
import { Box, Diamond, Frame, Sub, useFrameCtx } from '../primitives';
import { c, type Format, type FormatId, type ToneName } from '../theme';
import door from './art/parol-door.webp';
import home from './art/homecoming.webp';
import dinner from './art/noche-buena-inbox.webp';
import parking from './art/gift-parking.webp';

type ChristmasCreative = {
  tone: ToneName;
  art: string;
  lines: [string, string];
  detail?: string;
  insert?: 'message' | 'channels' | 'guide';
  cta?: string;
};

const ads: [string, ChristmasCreative][] = [
  [
    '42-christmas-homecoming',
    {
      tone: 'sand',
      art: home,
      lines: ['Sa wakas,', 'uwi na.'],
      detail: 'Find a stay close to family.',
      cta: 'Browse stays',
    },
  ],
  [
    '43-christmas-stay-guide',
    {
      tone: 'night',
      art: door,
      lines: ['Parol up.', 'Check-in sorted.'],
      detail: 'Keep your stay guide handy.',
      insert: 'guide',
    },
  ],
  [
    '44-christmas-parking',
    {
      tone: 'paper',
      art: parking,
      lines: ['Regalo? Check.', 'Parking?'],
      detail: 'Find a spot before the party.',
      cta: 'Browse parking',
    },
  ],
  [
    '45-noche-buena-inbox',
    {
      tone: 'night',
      art: dinner,
      lines: ['Noche Buena.', 'May nag-chat.'],
      detail: 'Keep guest messages in one inbox.',
      insert: 'message',
      cta: 'Explore Guest Inbox',
    },
  ],
  [
    '46-christmas-calendar',
    {
      tone: 'sand',
      art: calendar,
      lines: ['Two calendars.', 'One Noche Buena.'],
      insert: 'channels',
      cta: 'Explore calendar sync',
    },
  ],
];

function ProductInsert({ kind }: { kind: NonNullable<ChristmasCreative['insert']> }) {
  const { t } = useFrameCtx();
  const label = {
    display: 'flex',
    width: 'fit-content',
    alignItems: 'center',
    gap: 14,
    padding: '16px 23px',
    background: t.surface,
    border: `1px solid ${t.line}`,
    borderRadius: 20,
    fontWeight: 700,
    fontSize: 27,
  };

  if (kind === 'message') {
    return <div style={{ ...label, borderBottomLeftRadius: 4 }}>“Hi po, saan po parking?”</div>;
  }
  if (kind === 'guide') {
    return (
      <div style={label}>
        <MapPin size={28} color={t.accent} />
        Check-in · Parking · House rules
      </div>
    );
  }
  return (
    <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
      <div style={label}>
        <CalendarDays size={27} color={t.accent} /> Airbnb
      </div>
      <ArrowLeftRight size={28} color={t.accent} />
      <div style={label}>Kame Space</div>
    </div>
  );
}

function ChristmasPoster({ creative }: { creative: ChristmasCreative }) {
  const { kind, M, H, t } = useFrameCtx();
  const wide = kind === 'landscape';
  const story = kind === 'vertical';
  const art = wide
    ? { x: 1060, y: 134, w: 780, h: 820 }
    : story
      ? { x: 65, y: creative.insert === 'message' ? 830 : creative.cta ? 810 : 760, w: 950, h: 960 }
      : { x: 88, y: creative.insert ? 530 : 400, w: 904, h: creative.insert ? 648 : 794 };
  const bodyTop = wide ? 273 : story ? 346 : 150;
  const captionGap = wide ? 36 : 24;
  return (
    <>
      <CampaignMark />
      <Box x={M} y={bodyTop} w={wide ? 925 : 910}>
        <CampaignHeadline lines={creative.lines} size={wide ? 106 : 94} />
        {creative.detail && (
          <Sub size={wide ? 36 : 32} style={{ marginTop: captionGap }}>
            {creative.detail}
          </Sub>
        )}
        {creative.insert && (
          <div style={{ marginTop: captionGap }}>
            <ProductInsert kind={creative.insert} />
          </div>
        )}
      </Box>
      <Box
        {...art}
        style={{
          borderRadius: 50,
          border: `2px solid ${t.line}`,
          background: t.surface,
        }}
      >
        <Img
          src={creative.art}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            transform: creative.art === calendar ? 'scale(1.08)' : 'scale(0.96)',
          }}
        />
      </Box>
      {creative.cta && (
        <CampaignAction
          y={wide ? 774 : story ? (creative.insert === 'message' ? 719 : 652) : H - 124}
        >
          {creative.cta}
        </CampaignAction>
      )}
    </>
  );
}

const formats: FormatId[] = ['story', 'portrait', 'landscape'];

export const christmasStills = ads.map(([id, creative]) => {
  function Creative({ format }: { format: Format }) {
    return (
      <Frame tone={creative.tone} format={format}>
        <ChristmasPoster creative={creative} />
      </Frame>
    );
  }
  return [id, Creative, formats] as const;
});

const slides = [
  {
    tone: 'sand',
    lines: ['The holiday host', 'checklist.'],
    detail: 'Three checks before your Christmas arrivals.',
    art: parol,
  },
  {
    tone: 'paper',
    lines: ['Check your', 'holiday dates.'],
    detail: 'Open Pricing Calendar. Review blocked nights and nightly rates.',
    art: calendar,
  },
  {
    tone: 'paper',
    lines: ['Open upcoming', 'bookings.'],
    detail: 'Go over arrival times and check which guests need parking.',
    art: booking,
  },
  {
    tone: 'night',
    lines: ['Review your', 'stay guide.'],
    detail: 'Check the arrival instructions and parking notes before guests get the link.',
    art: door,
  },
] as const satisfies readonly ChristmasCreative[];

function ChecklistBody({ index }: { index: number }) {
  const { t, M, W } = useFrameCtx();
  const slide = slides[index];
  const last = index === slides.length - 1;

  return (
    <>
      <CampaignMark />
      <Box
        x={W - M - 150}
        y={79}
        w={150}
        style={{ display: 'flex', justifyContent: 'space-between' }}
      >
        {slides.map(({ art }, step) => (
          <Diamond
            key={art}
            size={step === index ? 16 : 11}
            color={step <= index ? t.mark : t.line}
          />
        ))}
      </Box>
      <Box x={M} y={153} w={W - 2 * M}>
        <CampaignHeadline lines={[...slide.lines]} size={96} />
        <Sub style={{ marginTop: 23 }} size={35}>
          {slide.detail}
        </Sub>
      </Box>
      <Box
        x={M}
        y={464}
        w={W - 2 * M}
        h={691}
        style={{ borderRadius: 52, background: t.surface, border: `2px solid ${t.line}` }}
      >
        <Img
          src={slide.art}
          style={{ width: '100%', height: '100%', objectFit: 'contain', transform: 'scale(0.95)' }}
        />
      </Box>
      {last ? (
        <CampaignAction y={1200}>Explore host tools</CampaignAction>
      ) : (
        <Box
          x={M}
          y={1218}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            fontWeight: 700,
            fontSize: 29,
            color: t.accent,
          }}
        >
          {index === 0 ? 'Swipe to save the checklist' : 'Next check'}
          <ArrowRight size={29} />
        </Box>
      )}
      {last && (
        <Box
          x={752}
          y={1222}
          style={{
            display: 'flex',
            gap: 12,
            alignItems: 'center',
            color: t.sub,
            fontWeight: 600,
            fontSize: 25,
          }}
        >
          <Check size={26} color={c.mint} /> Guide on Pro+
        </Box>
      )}
    </>
  );
}

function HolidayChecklist({ format, index }: { format: Format; index: number }) {
  return (
    <Frame tone={slides[index].tone} format={format}>
      <ChecklistBody index={index} />
    </Frame>
  );
}

export const christmasCarousels = [
  ['47-christmas-host-checklist', slides.length, HolidayChecklist] as const,
];
