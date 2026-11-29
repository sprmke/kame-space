import { Coffee, Film, Camera, Moon, Sandwich, Soup, Waves, Clock, Diamond } from 'lucide-react';
import { Img } from 'remotion';

import arrival from '../../../../ui/public/assets/mascot/arrival.png';
import hop from '../../../../ui/public/assets/mascot/happy-hop.png';
import { Box, Frame, Sub, useFrameCtx } from '../primitives';
import { c, type Format, type FormatId, type ToneName } from '../theme';
import host from './art/welcome-tray.webp';
import pillow from './art/pillow-pile.webp';
import rain from './art/rain-window.webp';
import { CampaignAction, CampaignHeadline, CampaignMark } from './layout';

type ArtDirection = {
  tone: ToneName;
  lines: string[];
  art: string;
  cta: string;
  scale: number;
};

const rainCheck: ArtDirection = {
  tone: 'night',
  lines: ['Rain check?', 'Stay in.'],
  art: rain,
  cta: 'Browse stays',
  scale: 1,
};

const pillowPile: ArtDirection = {
  tone: 'sand',
  lines: ['Out of office.', 'In a pillow pile.'],
  art: pillow,
  cta: 'Browse stays',
  scale: 1.04,
};

const littleThings: ArtDirection = {
  tone: 'paper',
  lines: ['The little things', 'feel like home.'],
  art: host,
  cta: 'Meet Kame Space for hosts',
  scale: 1.02,
};

function IllustratedBody({ direction }: { direction: ArtDirection }) {
  const { W, H, M, kind, t } = useFrameCtx();
  const wide = kind === 'landscape';
  const story = kind === 'vertical';
  const art = wide
    ? { x: 1005, y: 100, w: 860, h: 875 }
    : story
      ? { x: 53, y: 700, w: 974, h: 965 }
      : { x: 74, y: 346, w: 932, h: 825 };
  return (
    <>
      <CampaignMark />
      <Box x={M} y={wide ? 330 : story ? 358 : 155}>
        <CampaignHeadline lines={direction.lines} size={wide ? 114 : story ? 110 : 100} />
      </Box>
      <div
        style={{
          position: 'absolute',
          left: M,
          top: wide ? 662 : story ? 625 : H - 142,
          width: wide ? 775 : W - M * 2,
          borderTop: `2px solid ${t.line}`,
        }}
      />
      <CampaignAction y={wide ? 708 : story ? 654 : H - 115}>{direction.cta}</CampaignAction>
      <Box {...art}>
        <Img
          src={direction.art}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            transform: `scale(${direction.scale})`,
          }}
        />
      </Box>
    </>
  );
}

function illustrated(direction: ArtDirection) {
  return ({ format }: { format: Format }) => (
    <Frame format={format} tone={direction.tone}>
      <IllustratedBody direction={direction} />
    </Frame>
  );
}

const messages = [
  { text: 'Staycation sa Saturday?', outgoing: false },
  { text: 'G ako!', outgoing: true },
  { text: 'Wait, lahat tayo free?', outgoing: false },
];

function GroupChatBody() {
  const { M, kind, t } = useFrameCtx();
  const wide = kind === 'landscape';
  const story = kind === 'vertical';
  return (
    <>
      <CampaignMark />
      <Box x={M} y={wide ? 328 : story ? 355 : 160}>
        <CampaignHeadline lines={['The group chat', 'said G.']} size={wide ? 114 : 104} />
        <Sub size={wide ? 44 : 37} style={{ marginTop: 26 }}>
          Screenshot this historic moment.
        </Sub>
      </Box>
      <Box
        x={wide ? 935 : M}
        y={wide ? 182 : story ? 678 : 471}
        w={wide ? 850 : 912}
        h={wide ? 714 : story ? 812 : 776}
        style={{ borderRadius: 62, background: c.white, border: `2px solid ${t.line}` }}
      >
        <div
          style={{
            position: 'absolute',
            top: 54,
            left: 48,
            right: 48,
            display: 'flex',
            flexDirection: 'column',
            gap: 19,
          }}
        >
          {messages.map(({ text, outgoing }) => (
            <div
              key={text}
              style={{
                alignSelf: outgoing ? 'flex-end' : 'flex-start',
                padding: '18px 29px',
                borderRadius: outgoing ? '32px 32px 6px 32px' : '32px 32px 32px 6px',
                background: outgoing ? c.brandDeep : c.tintPlane,
                color: outgoing ? c.white : c.ink,
                fontSize: wide ? 37 : 39,
                fontWeight: 700,
              }}
            >
              {text}
            </div>
          ))}
        </div>
        <Img
          src={hop}
          style={{
            position: 'absolute',
            right: 6,
            bottom: wide ? -15 : 0,
            width: wide ? 425 : 470,
            height: wide ? 425 : 470,
            objectFit: 'contain',
          }}
        />
      </Box>
    </>
  );
}

function GroupChat({ format }: { format: Format }) {
  return (
    <Frame format={format} tone="tint">
      <GroupChatBody />
    </Frame>
  );
}

const bingo = [
  ['Snack run', Sandwich],
  ['Pool photo', Waves],
  ['Long nap', Moon],
  ['Extra rice', Soup],
  ['Free space', Diamond],
  ['Movie night', Film],
  ['Late breakfast', Clock],
  ['Group selfie', Camera],
  ['One more coffee', Coffee],
] as const;

function BingoBody() {
  const { M, kind, t } = useFrameCtx();
  const wide = kind === 'landscape';
  const story = kind === 'vertical';
  return (
    <>
      <CampaignMark />
      <Box x={M} y={wide ? 344 : story ? 340 : 140}>
        <CampaignHeadline
          lines={wide ? ['Staycation', 'bingo.'] : ['Staycation bingo.']}
          size={wide ? 140 : 104}
        />
        <Sub size={wide ? 42 : 34} style={{ marginTop: 26 }}>
          Screenshot it. Mark three in a row.
        </Sub>
      </Box>
      <Box
        x={wide ? 924 : M}
        y={wide ? 119 : story ? 552 : 347}
        w={wide ? 865 : 912}
        h={wide ? 843 : story ? 752 : 865}
        style={{
          display: 'grid',
          gridTemplate: 'repeat(3, 1fr) / repeat(3, 1fr)',
          gap: 12,
          padding: 12,
          boxSizing: 'border-box',
          background: t.line,
          borderRadius: 44,
        }}
      >
        {bingo.map(([label, Icon]) => {
          const free = label === 'Free space';
          return (
            <div
              key={label}
              style={{
                background: free ? c.brandDeep : t.surface,
                color: free ? c.white : t.fg,
                borderRadius: 32,
                display: 'flex',
                flexDirection: 'column',
                gap: 20,
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 700,
                fontSize: wide ? 26 : 28,
              }}
            >
              <Icon
                size={wide ? 62 : story ? 56 : 68}
                color={free ? c.white : t.accent}
                strokeWidth={1.8}
              />
              {label}
            </div>
          );
        })}
      </Box>
    </>
  );
}

function Bingo({ format }: { format: Format }) {
  return (
    <Frame format={format} tone="paper">
      <BingoBody />
    </Frame>
  );
}

function CheckInSong({ format }: { format: Format }) {
  return (
    <Frame format={format} tone="brand">
      <CampaignMark />
      <Box x={84} y={348}>
        <CampaignHeadline lines={['What’s your', 'check-in song?']} size={113} />
        <Sub size={36} style={{ marginTop: 28 }}>
          First track after you drop your bags.
        </Sub>
      </Box>
      <Box x={84} y={1110} w={912} h={660} style={{ background: c.sand, borderRadius: 60 }}>
        <Img src={arrival} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
      </Box>
    </Frame>
  );
}

const allOrientations: FormatId[] = ['story', 'portrait', 'landscape'];

export const experimentStills = [
  ['31-rain-check', illustrated(rainCheck), allOrientations],
  ['32-pillow-pile', illustrated(pillowPile), allOrientations],
  ['33-group-chat-go', GroupChat, allOrientations],
  ['34-staycation-bingo', Bingo, allOrientations],
  ['35-little-things', illustrated(littleThings), allOrientations],
  ['36-check-in-song', CheckInSong, ['story'] as FormatId[]],
] as const;
