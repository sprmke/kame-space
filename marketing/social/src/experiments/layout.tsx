import { Fragment, type ReactNode } from 'react';

import { Box, Cta, Em, Headline, useFrameCtx, Wordmark } from '../primitives';

export function CampaignHeadline({ lines, size }: { lines: string[]; size: number }) {
  return (
    <Headline size={size}>
      {lines.map((line, i) => (
        <Fragment key={line}>
          {i > 0 && <br />}
          {i === lines.length - 1 ? <Em>{line}</Em> : line}
        </Fragment>
      ))}
    </Headline>
  );
}

export function CampaignMark() {
  const { kind, M } = useFrameCtx();
  const top = { vertical: 250, portrait: 64, landscape: 84, square: 64 };
  return (
    <Box x={M} y={top[kind]}>
      <Wordmark size={kind === 'landscape' ? 43 : 36} />
    </Box>
  );
}

export function CampaignAction({ children, y }: { children: ReactNode; y: number }) {
  const { M, kind } = useFrameCtx();
  return (
    <Box x={M} y={y}>
      <Cta size={kind === 'landscape' ? 1.15 : 1}>{children}</Cta>
    </Box>
  );
}
