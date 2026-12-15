import { type ReactNode, useRef } from 'react';

import { motion, useInView } from 'framer-motion';

import { STEP_EASE } from '@/features/guest/marketing/guest-home/components/BookingStepScenes';

import type { KameMascotPose } from '@/components/branding/kameMascotAssets';
import { KameMascotImage } from '@/components/branding/KameMascotImage';
import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { PLATFORM_APP_NAME } from '@/lib/platformBranding';
import { cn } from '@/lib/utils';

/**
 * Three reasons to book direct. Titles are Mike's (2026-11-30). The bodies keep each claim
 * honest against `docs/product-positioning.md`: hosts *can* give a better price (not always
 * cheaper), and 24/7 answers apply to stays with the AI assistant, not every listing.
 * The coordinated poses sit at the left, center, and right of their panels.
 */
const REASONS: {
  title: string;
  body: string;
  pose: KameMascotPose;
  edge: 'left' | 'bottom' | 'right';
}[] = [
  {
    title: 'Find lower rates',
    body: "Hosts don't pay us a cut of each booking, so they can give you a better price.",
    pose: 'book-direct-lower-rates',
    edge: 'left',
  },
  {
    title: 'Verified hosts and listings',
    body: 'Every host verifies their ID, and every listing is approved before guests can book it.',
    pose: 'book-direct-verified',
    edge: 'bottom',
  },
  {
    title: 'Get answers 24/7',
    body: 'Stays with our AI assistant reply any time, day or night. You can always ask for the host too.',
    pose: 'v5-ai-receptionist',
    edge: 'right',
  },
];

/**
 * Why Kame Space: three cards, each led by a Kame pose on a soft panel. The mascot rises in
 * once the row scrolls into view; reduced motion shows it in place. Desktop: three across.
 * Tablet: picture beside the text. Phone: stacked.
 */
export function BookDirectReasons() {
  const reduce = usePrefersReducedMotion();
  const listRef = useRef<HTMLUListElement>(null);
  const inView = useInView(listRef, { once: true, margin: '-80px' });
  const play = reduce || inView;

  return (
    <section aria-labelledby="home-direct" className="public-section-y">
      <div className="public-shell">
        <h2
          id="home-direct"
          className="public-section-title text-foreground max-w-2xl text-balance font-semibold"
        >
          Why {PLATFORM_APP_NAME}
        </h2>

        <ul ref={listRef} className="mt-8 grid gap-4 lg:mt-12 lg:grid-cols-3">
          {REASONS.map((reason, i) => (
            <Card key={reason.title} index={i} play={play} reduce={reduce} {...reason}>
              <MascotScene
                pose={reason.pose}
                edge={reason.edge}
                index={i}
                play={play}
                reduce={reduce}
              />
            </Card>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Card({
  index,
  play,
  reduce,
  title,
  body,
  edge,
  children,
}: {
  index: number;
  play: boolean;
  reduce: boolean;
  title: string;
  body: string;
  edge: (typeof REASONS)[number]['edge'];
  children: ReactNode;
}) {
  return (
    <motion.li
      initial={reduce ? false : { opacity: 0, y: 24 }}
      animate={play ? { opacity: 1, y: 0 } : undefined}
      transition={{ duration: 0.6, ease: STEP_EASE, delay: reduce ? 0 : index * 0.1 }}
      className="bg-card ring-border/70 grid gap-2 rounded-[1.75rem] p-2 shadow-[0_30px_60px_-44px_rgba(15,23,42,0.4)] ring-1 md:grid-cols-2 lg:grid-cols-1 lg:grid-rows-[auto_1fr] dark:shadow-[0_30px_60px_-44px_rgba(0,0,0,0.8)]"
    >
      <div
        aria-hidden
        className={cn(
          'bg-primary/[0.07] relative flex h-60 items-end justify-center rounded-[1.25rem] lg:h-64',
          edge !== 'right' && 'overflow-hidden'
        )}
      >
        {children}
      </div>
      <div className="flex flex-col justify-center px-4 pb-4 pt-3 md:py-6 lg:justify-start lg:px-5 lg:pb-6 lg:pt-4">
        <h3 className="text-foreground text-balance text-xl font-semibold leading-snug tracking-[-0.01em] lg:text-[1.375rem]">
          {title}
        </h3>
        <p className="text-muted-foreground mt-2 text-pretty text-[15px] leading-relaxed">{body}</p>
      </div>
    </motion.li>
  );
}

/** Kame rising into a card-specific position in the panel. */
function MascotScene({
  pose,
  edge,
  index,
  play,
  reduce,
}: {
  pose: KameMascotPose;
  edge: 'left' | 'bottom' | 'right';
  index: number;
  play: boolean;
  reduce: boolean;
}) {
  const positionClassName = {
    // Match the receptionist's mirrored crop and scale on the opposite edge.
    left: '-bottom-1 left-0 w-52 -translate-x-[7.5%] lg:w-56',
    // The verified sprite has transparent padding beneath its gripping paws.
    bottom: '-bottom-3 left-1/2 w-56 max-w-[calc(100%-2rem)] -translate-x-1/2 lg:w-60',
    // The existing receptionist art has a little transparent canvas after its cut edge.
    right: 'bottom-0 right-0 w-52 translate-x-[7.5%] lg:w-56',
  }[edge];

  // Position on the wrapper; motion owns the inner transform (it would override translate-x).
  return (
    <div className={cn('absolute', positionClassName)}>
      <motion.div
        initial={reduce ? false : { y: 40, opacity: 0 }}
        animate={play ? { y: 0, opacity: 1 } : undefined}
        transition={{ duration: 0.7, ease: STEP_EASE, delay: reduce ? 0 : 0.3 + index * 0.12 }}
      >
        <KameMascotImage
          pose={pose}
          lazy
          className={cn(
            'drop-shadow-[0_16px_22px_rgba(15,23,42,0.16)]',
            edge === 'left' && '-scale-x-100'
          )}
        />
      </motion.div>
    </div>
  );
}
