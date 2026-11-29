import { useRef, useState } from 'react';

import { AnimatePresence, motion, useMotionValueEvent, useScroll, useSpring } from 'framer-motion';
import { Check, Sparkles } from 'lucide-react';

import {
  CheckInScene,
  ConfirmScene,
  PaperworkScene,
  RefundScene,
  RequestScene,
  STEP_EASE,
} from '@/features/guest/marketing/guest-home/components/BookingStepScenes';
import { homeV2Journey } from '@/features/guest/marketing/guest-home-v2/data/homeV2Content';
import type { PublicPropertyListItem } from '@/features/guest/marketing/properties/lib/propertiesQuery';
import { MarketingImage } from '@/features/guest/marketing/shared/components/MarketingImage';

import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { cn } from '@/lib/utils';

const STEPS = homeV2Journey.steps;

const N = STEPS.length;

/** Condo living room shown when no live stay has loaded yet. */
const FALLBACK_CONDO_PHOTO =
  'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=1200&q=85';

/**
 * `/home-v2` take on the pinned booking story: same scroll mechanics and scenes as the live
 * `BookingSteps`, plus the guest benefit of each step (a toast beside the trip preview on desktop,
 * a chip under the step on phone).
 */
export function HomeV2Journey({ stay }: { stay?: PublicPropertyListItem }) {
  const reduce = usePrefersReducedMotion();
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const { scrollYProgress } = useScroll({ target: trackRef, offset: ['start start', 'end end'] });
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 26, mass: 0.4 });

  useMotionValueEvent(scrollYProgress, 'change', (v) => {
    const next = Math.min(N - 1, Math.max(0, Math.floor(v * N)));
    setActive((c) => (c === next ? c : next));
  });

  const goTo = (i: number) => {
    const track = trackRef.current;
    if (!track) return;
    const top = track.getBoundingClientRect().top + window.scrollY;
    const travel = track.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + ((i + 0.5) / N) * travel, behavior: reduce ? 'auto' : 'smooth' });
  };

  const step = STEPS[active];

  return (
    <section aria-labelledby="home-v2-steps" className="relative bg-[hsl(var(--band))]">
      <div ref={trackRef} className="relative" style={{ height: `${N * 80 + 20}vh` }}>
        <div className="sticky top-0 flex h-[100dvh] items-center overflow-hidden pb-20 pt-[calc(var(--public-nav-h)+0.5rem)] lg:pb-4">
          <div className="public-shell flex h-full w-full flex-col gap-4 lg:grid lg:h-auto lg:grid-cols-12 lg:items-center lg:gap-12">
            {/* Copy + rail */}
            <div className="shrink-0 lg:col-span-5">
              <span className="border-border text-muted-foreground hidden rounded-full border px-3 py-1 text-[11px] font-semibold lg:inline-flex">
                {homeV2Journey.eyebrow}
              </span>
              <h2
                id="home-v2-steps"
                className="public-section-title text-foreground text-balance font-semibold lg:mt-3"
              >
                {homeV2Journey.title}
              </h2>

              {/* Phone / tablet: compact step header */}
              <div className="mt-4 lg:hidden">
                <div className="flex gap-1.5" role="group" aria-label="Booking steps">
                  {STEPS.map((s, i) => (
                    <button
                      key={s.title}
                      type="button"
                      aria-current={i === active ? 'step' : undefined}
                      aria-label={s.title}
                      onClick={() => goTo(i)}
                      className="focus-visible:ring-ring relative -my-2.5 h-11 flex-1 rounded outline-none focus-visible:ring-2"
                    >
                      <span className="bg-border absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 overflow-hidden rounded-full">
                        <motion.span
                          initial={false}
                          animate={{ scaleX: i <= active ? 1 : 0 }}
                          transition={{ duration: reduce ? 0 : 0.45, ease: STEP_EASE }}
                          className="bg-primary block h-full origin-left"
                        />
                      </span>
                    </button>
                  ))}
                </div>
                <div aria-live="polite">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={active}
                      initial={reduce ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduce ? undefined : { opacity: 0, y: -8 }}
                      transition={{ duration: 0.3, ease: STEP_EASE }}
                      className="mt-2"
                    >
                      <p className="text-foreground text-base font-semibold">
                        <span className="text-muted-foreground tabular-nums">
                          {active + 1}/{N}{' '}
                        </span>
                        {step.title}
                      </p>
                      <p className="text-muted-foreground mt-0.5 line-clamp-2 text-sm">
                        {step.body}
                      </p>
                      <PerkChip text={step.perk} className="mt-2" />
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>

              {/* Desktop rail */}
              <ol className="relative mt-10 hidden lg:block">
                <span aria-hidden className="bg-border absolute bottom-6 left-[17px] top-6 w-px" />
                <motion.span
                  aria-hidden
                  className="bg-primary absolute bottom-6 left-[17px] top-6 w-px origin-top"
                  style={{ scaleY: reduce ? scrollYProgress : progress }}
                />
                {STEPS.map((s, i) => {
                  const current = i === active;
                  const done = i < active;
                  return (
                    <li key={s.title}>
                      <button
                        type="button"
                        onClick={() => goTo(i)}
                        aria-current={current ? 'step' : undefined}
                        className="focus-visible:ring-ring group relative flex w-full gap-5 rounded-2xl py-3.5 pr-3 text-left outline-none focus-visible:ring-2"
                      >
                        <span
                          className={cn(
                            'relative z-[1] flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)]',
                            current &&
                              'bg-primary-strong text-primary-foreground ring-primary/15 scale-110 ring-[6px]',
                            done && 'bg-primary-strong text-primary-foreground',
                            !current &&
                              !done &&
                              'bg-background text-muted-foreground ring-border ring-1'
                          )}
                        >
                          {done ? <Check className="size-4" strokeWidth={3} aria-hidden /> : i + 1}
                        </span>
                        <span className="min-w-0 flex-1 pt-1">
                          <span
                            className={cn(
                              'block text-lg font-semibold leading-snug transition-colors duration-300',
                              current
                                ? 'text-foreground'
                                : 'text-muted-foreground group-hover:text-foreground'
                            )}
                          >
                            {s.title}
                          </span>
                          <motion.span
                            initial={false}
                            animate={{ height: current ? 'auto' : 0, opacity: current ? 1 : 0 }}
                            transition={{ duration: reduce ? 0 : 0.45, ease: STEP_EASE }}
                            className="block overflow-hidden"
                            aria-hidden={!current}
                          >
                            <span className="text-muted-foreground block max-w-md pt-1.5 text-[15px] leading-relaxed">
                              {s.body}
                            </span>
                          </motion.span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>

            {/* Trip page preview */}
            <div className="flex min-h-0 flex-1 justify-center lg:col-span-7 lg:justify-end">
              <TripPreview stay={stay} active={active} reduce={reduce} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function TripPreview({
  stay,
  active,
  reduce,
}: {
  stay?: PublicPropertyListItem;
  active: number;
  reduce: boolean;
}) {
  const step = STEPS[active];
  const stayName = stay?.name ?? 'Your condo stay';
  const photo = stay?.images[0] ?? FALLBACK_CONDO_PHOTO;
  const place = stay?.location ? stay.location.split(',')[0] : null;

  return (
    <div className="relative h-full max-h-[490px] w-full max-w-[400px] lg:h-auto lg:max-h-none lg:max-w-[580px]">
      {/* Benefit toast, desktop: pops in over the card's top-left corner on every step. */}
      <div className="pointer-events-none absolute -left-10 top-24 z-10 hidden lg:block xl:-left-16">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={step.perk}
            initial={reduce ? false : { opacity: 0, x: -16, y: 8, scale: 0.92 }}
            animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
            exit={reduce ? undefined : { opacity: 0, y: -10, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 320, damping: 24, delay: reduce ? 0 : 0.2 }}
            className="bg-card ring-border/70 flex items-center gap-2.5 rounded-2xl py-2.5 pl-2.5 pr-4 shadow-[0_24px_48px_-24px_rgba(15,23,42,0.45)] ring-1 dark:shadow-[0_24px_48px_-24px_rgba(0,0,0,0.8)]"
          >
            <span className="bg-primary-strong text-primary-foreground flex size-8 items-center justify-center rounded-xl">
              <Sparkles className="size-4" strokeWidth={2} aria-hidden />
            </span>
            <span className="text-foreground text-sm font-semibold">{step.perk}</span>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Double bezel: tray + card */}
      <div className="bg-foreground/[0.04] ring-foreground/[0.06] h-full rounded-[2rem] p-2 ring-1 lg:h-auto lg:rounded-[2.5rem] lg:p-2.5 dark:bg-white/[0.04]">
        <div className="bg-card flex h-full flex-col overflow-hidden rounded-[calc(2rem-0.5rem)] shadow-[0_40px_80px_-40px_rgba(15,23,42,0.35)] lg:h-[min(calc(100dvh-var(--public-nav-h)-5rem),660px)] lg:rounded-[calc(2.5rem-0.625rem)] dark:shadow-[0_40px_80px_-40px_rgba(0,0,0,0.7)]">
          {/* Property photo, inset like the trip page hero */}
          <div className="shrink-0 p-2.5 pb-0 lg:p-3 lg:pb-0">
            <div className="bg-muted relative h-24 overflow-hidden rounded-[1.25rem] sm:h-32 lg:h-40">
              <MarketingImage
                src={photo}
                alt=""
                fill
                sizes="(min-width: 1024px) 560px, 400px"
                className="object-cover"
              />
            </div>
          </div>

          {/* Trip info */}
          <div className="flex shrink-0 items-start justify-between gap-3 px-4 pt-3 lg:px-6 lg:pt-4">
            <div className="min-w-0">
              <p className="text-muted-foreground text-xs">Example trip</p>
              <p className="text-foreground truncate text-base font-semibold lg:text-xl">
                {stayName}
              </p>
              <p className="text-muted-foreground truncate text-xs lg:text-sm">
                {place ? `${place} · ` : ''}Fri to Sun · 2 guests
              </p>
            </div>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={step.pill}
                initial={reduce ? false : { opacity: 0, y: 6, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reduce ? undefined : { opacity: 0, y: -6, scale: 0.9 }}
                transition={{ duration: reduce ? 0 : 0.35, ease: STEP_EASE }}
                className="bg-primary-strong text-primary-foreground mt-1 shrink-0 rounded-full px-3 py-1 text-xs font-semibold lg:text-sm"
              >
                {step.pill}
              </motion.span>
            </AnimatePresence>
          </div>

          {/* Progress */}
          <div className="flex shrink-0 gap-1.5 px-4 pt-3 lg:px-6 lg:pt-4" aria-hidden>
            {STEPS.map((s, i) => (
              <span
                key={s.title}
                className="bg-muted h-1 flex-1 overflow-hidden rounded-full lg:h-1.5"
              >
                <motion.span
                  initial={false}
                  animate={{ scaleX: i <= active ? 1 : 0 }}
                  transition={{ duration: reduce ? 0 : 0.5, ease: STEP_EASE }}
                  className="bg-primary block h-full origin-left"
                />
              </span>
            ))}
          </div>

          {/* Scene */}
          <div className="relative min-h-0 flex-1 overflow-hidden px-4 pt-4 lg:px-6 lg:pb-5 lg:pt-5">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={active}
                className="h-full"
                initial={reduce ? false : { opacity: 0, y: 24, filter: 'blur(6px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={reduce ? undefined : { opacity: 0, y: -16, filter: 'blur(6px)' }}
                transition={{ duration: 0.4, ease: STEP_EASE }}
              >
                {active === 0 ? <RequestScene reduce={reduce} /> : null}
                {active === 1 ? <ConfirmScene reduce={reduce} stayName={stayName} /> : null}
                {active === 2 ? <PaperworkScene reduce={reduce} /> : null}
                {active === 3 ? <CheckInScene reduce={reduce} /> : null}
                {active === 4 ? <RefundScene reduce={reduce} /> : null}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The guest benefit of a step, in brand teal. */
function PerkChip({ text, className }: { text: string; className?: string }) {
  return (
    <span
      className={cn(
        'bg-primary/10 text-brand-ink inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold',
        className
      )}
    >
      <Check className="size-3.5" strokeWidth={2.5} aria-hidden />
      {text}
    </span>
  );
}
