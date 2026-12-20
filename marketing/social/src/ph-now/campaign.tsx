import { Img, interpolate, useCurrentFrame } from 'remotion';

import parol from '../../../../ui/public/assets/mascot/christmas-parol.png';
import discover from '../../../../ui/public/assets/mascot/discover.png';
import calendar from '../../../../ui/public/assets/mascot/travel-dates.png';
import { CampaignAction, CampaignHeadline, CampaignMark } from '../experiments/layout';
import { Box, Diamond, Frame, Sub, useFrameCtx } from '../primitives';
import { type Format, type FormatId, type ToneName, formats } from '../theme';
import market from './art/bazaar-bags.webp';
import watchParty from './art/game-night.webp';

type EventAd = {
  tone: ToneName;
  art: string;
  lines: string[];
  detail: string;
  action?: string;
};

const gameNight: EventAd = {
  tone: 'night',
  art: watchParty,
  lines: ['Game on.', 'Stay in.'],
  detail: 'Send this to your watch-party crew.',
};

const concepts = [
  [
    '37-passionfest',
    {
      tone: 'paper',
      art: discover,
      lines: ['Tara, BGC!'],
      detail: 'BGC Passionfest · Nov. 29',
    },
  ],
  [
    '38-long-weekend',
    {
      tone: 'sand',
      art: calendar,
      lines: ['Monday', 'can wait.'],
      detail: 'Nov. 30 · Bonifacio Day',
      action: 'Browse stays',
    },
  ],
  [
    '39-parol-trip',
    {
      tone: 'night',
      art: parol,
      lines: ['Parol season,', 'Pampanga style.'],
      detail: 'Plan a holiday road trip.',
      action: 'Browse stays',
    },
  ],
  [
    '40-bazaar-bags',
    {
      tone: 'sand',
      art: market,
      lines: ['Gifts for everyone.', 'A break for you.'],
      detail: 'Dec. 11–20 · World Trade Center Metro Manila',
      action: 'Browse stays',
    },
  ],
  ['41-game-night', gameNight],
] as const satisfies readonly (readonly [string, EventAd])[];

function EventBody({ ad, frame }: { ad: EventAd; frame?: number }) {
  const { kind, H, W, M, t } = useFrameCtx();
  const wide = kind === 'landscape';
  const story = kind === 'vertical';
  const isBazaar = ad.art === market;
  const isParol = ad.lines.includes('Pampanga style.');
  const artX = wide ? 1002 : story ? 55 : 106;
  const artW = wide ? 870 : story ? 970 : 868;
  const artY = wide ? 77 : story ? 720 : 430;
  const artH = wide ? 935 : story ? 1030 : ad.action ? 752 : 839;
  const enter =
    frame === undefined
      ? 1
      : interpolate(frame, [6, 37], [0, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        });
  const detailOpacity =
    frame === undefined
      ? 1
      : interpolate(frame, [45, 65], [0, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        });
  return (
    <>
      <CampaignMark />
      <Box x={M} y={wide ? 333 : story ? 342 : 149} w={wide ? 840 : W - 2 * M}>
        <CampaignHeadline
          lines={ad.lines}
          size={isBazaar ? (wide ? 98 : 94) : isParol && wide ? 105 : wide ? 117 : 110}
        />
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            marginTop: 25,
            gap: 18,
            opacity: detailOpacity,
          }}
        >
          <Diamond color={t.mark} size={16} />
          <Sub size={wide ? 30 : 32}>{ad.detail}</Sub>
        </div>
      </Box>
      <Box
        x={artX}
        y={artY}
        w={artW}
        h={artH}
        style={{
          borderRadius: 64,
          background: t.surface,
          border: `1px solid ${t.line}`,
          opacity: enter,
          transform: `translateY(${(1 - enter) * 38}px)`,
        }}
      >
        <Img
          src={ad.art}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            transform: ad.art === watchParty ? 'scale(0.92)' : 'scale(0.97)',
          }}
        />
      </Box>
      {ad.action && (
        <CampaignAction y={wide ? 749 : story ? 622 : H - 129}>{ad.action}</CampaignAction>
      )}
    </>
  );
}

const media: FormatId[] = ['story', 'portrait', 'landscape'];

export const philippineNowStills = concepts.map(([id, ad]) => {
  function Creative({ format }: { format: Format }) {
    return (
      <Frame tone={ad.tone} format={format}>
        <EventBody ad={ad} />
      </Frame>
    );
  }
  return [id, Creative, media] as const;
});

export const GAME_NIGHT_FRAMES = 195;

export function GameNightShort() {
  const frame = useCurrentFrame();
  return (
    <Frame tone={gameNight.tone} format={formats.story}>
      <EventBody ad={gameNight} frame={frame} />
    </Frame>
  );
}
