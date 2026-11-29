import { useRef, useState, type CSSProperties, type UIEvent } from 'react';

import { motion, useInView, useMotionValueEvent, useScroll, useTransform } from 'framer-motion';

import {
  V5Heading,
  V5_SECTION_Y,
} from '@/features/guest/marketing/for-hosts/v5/components/V5Heading';
import { V5PoseStack } from '@/features/guest/marketing/for-hosts/v5/components/V5PoseStack';
import { v5Setup } from '@/features/guest/marketing/for-hosts/v5/data/hostLandingV5';

import { KameMascotImage } from '@/components/branding/KameMascotImage';
import { useIsBelowLg, usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { cn } from '@/lib/utils';

const EASE = [0.22, 1, 0.36, 1] as const;
/** One of the 4 columns at `lg` (`gap-8` = 2rem between them). */
const COLUMN = '((100% - 6rem) / 4)';
/** Steps are centred in their columns, so the rail runs from the first column's centre to the last's. */
const RAIL_STYLE = { left: `calc(${COLUMN} / 2)`, right: `calc(${COLUMN} / 2)` };
const { steps } = v5Setup;
const LAST = steps.length - 1;
const POSES = steps.map((step) => step.pose);
/** From `lg` the section pins for this much scroll: one stretch per step plus a short hold. */
const TRACK_STYLE = { '--setup-track': `${steps.length * 40 + 60}vh` } as CSSProperties;

/**
 * Four setup moves on a rail. From `lg` the section pins while the reader scrolls: the rail
 * fills, each step lights up in turn, and that step's Kame pops up above it and stays, so the
 * row builds to all four (filing tray, settings dial, megaphone, beach chair). Scrolling back
 * takes them away again in reverse. On phones and tablets the steps are a swipeable snap row and
 * Kame, beside the title, follows the swipe.
 */
export function V5Setup() {
  const reduceMotion = usePrefersReducedMotion();
  const isBelowLg = useIsBelowLg();
  const trackRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLOListElement>(null);
  const inView = useInView(railRef, { once: true, margin: '-100px' });
  const draw = reduceMotion || inView;

  const { scrollYProgress } = useScroll({ target: trackRef, offset: ['start start', 'end end'] });
  // Each step owns an equal stretch of the pinned scroll; the last stretch holds the beach chair.
  const [scrolled, setScrolled] = useState(0);
  useMotionValueEvent(scrollYProgress, 'change', (value) => {
    const next = Math.min(LAST, Math.max(0, Math.floor(value * steps.length)));
    setScrolled((current) => (current === next ? current : next));
  });
  // The rail reaches each step's icon at the moment that step lights up.
  const railFill = useTransform(scrollYProgress, (value) =>
    Math.min(1, (value * steps.length) / LAST)
  );

  const [picked, setPicked] = useState<number | null>(null);
  const shown = isBelowLg ? (picked ?? (reduceMotion ? LAST : 0)) : scrolled;

  const followSwipe = (event: UIEvent<HTMLOListElement>) => {
    const row = event.currentTarget;
    const card = row.querySelector('li');
    if (!card) return;
    const atEnd = row.scrollLeft >= row.scrollWidth - row.clientWidth - 4;
    const index = atEnd ? LAST : Math.round(row.scrollLeft / (card.offsetWidth + 12));
    setPicked(Math.min(LAST, Math.max(0, index)));
  };

  return (
    <section id="get-started" className={cn('scroll-mt-20', V5_SECTION_Y, 'lg:py-0')}>
      {/* From `lg` a tall track with a pinned viewport, like the booking story; below it the
          track and pin switch off and the section flows normally. */}
      <div ref={trackRef} style={TRACK_STYLE} className="relative lg:h-[var(--setup-track)]">
        <div className="lg:sticky lg:top-0 lg:flex lg:h-[100dvh] lg:items-center lg:pt-[var(--public-nav-h)]">
          <div className="public-shell w-full">
            <div className="flex items-end justify-between gap-4 lg:justify-center">
              <V5Heading
                title={v5Setup.title}
                lead={v5Setup.lead}
                className="lg:mx-auto lg:text-center"
                leadClassName="lg:mx-auto"
              />
              <V5PoseStack
                poses={POSES}
                active={steps[shown].pose}
                className="-mb-2 w-24 shrink-0 sm:w-28 lg:hidden"
              />
            </div>

            {/* One Kame per step, in the same four columns as the steps so each sits over its
                icon. A step's Kame shows once the scroll reaches it and stays. */}
            <div aria-hidden className="mt-6 hidden h-48 grid-cols-4 gap-8 lg:grid">
              {steps.map((step, index) => {
                const on = index <= shown;
                return (
                  <motion.div
                    key={step.pose}
                    initial={false}
                    animate={
                      on ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 24, scale: 0.85 }
                    }
                    transition={
                      reduceMotion
                        ? { duration: 0 }
                        : on
                          ? { type: 'spring', stiffness: 260, damping: 18 }
                          : { duration: 0.2 }
                    }
                    className="flex origin-bottom items-end justify-center"
                  >
                    <KameMascotImage pose={step.pose} lazy className="w-44" />
                  </motion.div>
                );
              })}
            </div>

            <ol
              ref={railRef}
              onScroll={isBelowLg ? followSwipe : undefined}
              // A sideways-scrolling row has to be reachable by keyboard; on desktop it is a grid.
              tabIndex={isBelowLg ? 0 : undefined}
              className="focus-visible:ring-ring relative -mx-[var(--public-shell-px)] mt-7 flex snap-x snap-mandatory gap-3 overflow-x-auto px-[var(--public-shell-px)] pb-2 [scrollbar-width:none] focus-visible:outline-none focus-visible:ring-2 lg:mx-0 lg:mt-1 lg:grid lg:grid-cols-4 lg:gap-8 lg:overflow-visible lg:px-0 lg:pb-0 [&::-webkit-scrollbar]:hidden"
            >
              <span
                aria-hidden
                className="bg-border absolute top-6 hidden h-px lg:block"
                style={RAIL_STYLE}
              />
              <motion.span
                aria-hidden
                className="bg-primary absolute top-6 hidden h-px origin-left lg:block"
                style={{ ...RAIL_STYLE, scaleX: railFill }}
              />
              {steps.map((step, index) => {
                const Icon = step.icon;
                return (
                  <motion.li
                    key={step.title}
                    initial={reduceMotion ? false : { opacity: 0, y: 16 }}
                    animate={draw ? { opacity: 1, y: 0 } : undefined}
                    transition={{
                      duration: 0.5,
                      delay: reduceMotion ? 0 : 0.15 + index * 0.15,
                      ease: EASE,
                    }}
                    className="border-border bg-card relative w-[78%] shrink-0 snap-start rounded-3xl border p-5 sm:w-[46%] lg:flex lg:w-auto lg:flex-col lg:items-center lg:border-0 lg:bg-transparent lg:p-0 lg:text-center"
                  >
                    <div className="flex items-center justify-between lg:justify-center">
                      <span
                        className={cn(
                          'relative z-10 flex size-12 items-center justify-center rounded-2xl border transition-colors duration-300',
                          index === shown
                            ? 'border-primary-strong bg-primary-strong text-white'
                            : index < shown
                              ? 'border-primary/40 bg-background text-primary'
                              : 'border-border bg-background text-muted-foreground'
                        )}
                      >
                        <Icon className="size-5" aria-hidden />
                      </span>
                      <span
                        aria-hidden
                        className="text-muted-foreground text-sm font-semibold tabular-nums lg:hidden"
                      >
                        {index + 1} / {steps.length}
                      </span>
                    </div>
                    <h3 className="text-foreground mt-4 text-lg font-bold tracking-tight lg:mt-5">
                      {step.title}
                    </h3>
                    <p className="text-muted-foreground mt-1.5 text-pretty text-sm leading-relaxed lg:max-w-[15rem] lg:text-balance">
                      {step.body}
                    </p>
                  </motion.li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
