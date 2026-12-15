import { useEffect, useRef, useState, type ComponentType, type PointerEvent } from 'react';

import { Link } from 'react-router-dom';

import {
  AnimatePresence,
  motion,
  useAnimationControls,
  useInView,
  useMotionValue,
  useSpring,
  useTransform,
} from 'framer-motion';
import { ArrowRight, Check, Play } from 'lucide-react';

import { V5_SECTION_PB } from '@/features/guest/marketing/for-hosts/v5/components/V5Heading';
import {
  HeroAskCard,
  HeroFeeCard,
  HeroInboxCard,
  HeroStudioCard,
} from '@/features/guest/marketing/for-hosts/v5/components/V5HeroCards';
import { V5TourDialog } from '@/features/guest/marketing/for-hosts/v5/components/V5TourDialog';
import {
  V5_SIGNUP_CTA,
  v5Hero,
  type V5JobId,
} from '@/features/guest/marketing/for-hosts/v5/data/hostLandingV5';

import { KameMascotImage } from '@/components/branding/KameMascotImage';
import { useIsHoverFine, useIsMobile, usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { captureAppEvent } from '@/lib/posthog/capture';
import { cn } from '@/lib/utils';

const { jobs } = v5Hero;
const EASE = [0.16, 1, 0.3, 1] as const;
/** About how long a switch takes: the panel leaves, Kame glides over, the next panel lands. */
const SWITCH_MS = 1400;
/** How long a scene holds still once its switch has finished. */
const HOLD_MS = 2000;

/**
 * From `sm` Kame is 58% of the stage width (`sm:w-[58%]`) and the panel 42% (`sm:w-[42%]`).
 * The pair overlaps by 12% (the transparent edge of the art and the props, never Kame's face)
 * and sits centred with a 6% margin, so the panel is `sm:left-[6%]` or `sm:right-[6%]`.
 * Kame's spots are its `x` offsets, in its own widths, from the stage's left edge.
 */
const KAME_LEFT = `${(6 / 58) * 100}%`;
const KAME_RIGHT = `${(36 / 58) * 100}%`;

/**
 * One scene per core feature: Kame in that feature's pose and its panel on the other side.
 * Panels alternate sides and heights so each switch moves Kame across the stage.
 */
const SCENES: Record<V5JobId, { Card: ComponentType; side: 'left' | 'right'; position: string }> = {
  ai: { Card: HeroAskCard, side: 'right', position: 'sm:right-[6%] sm:top-[15%]' },
  marketing: {
    Card: HeroStudioCard,
    side: 'left',
    position: 'sm:bottom-[15%] sm:left-[6%]',
  },
  messages: {
    Card: HeroInboxCard,
    side: 'right',
    position: 'sm:bottom-[15%] sm:right-[6%]',
  },
  pricing: { Card: HeroFeeCard, side: 'left', position: 'sm:left-[6%] sm:top-[15%]' },
};

/**
 * Hero panel tones. `tinted` is the original teal wash; set `HERO_TONE` back to it to revert.
 * `soft` keeps light mode identical and swaps the dark wash for a neutral card with a dimmer
 * wash. The wash is one soft radial light behind the stage (below `lg` the stage sits under the
 * copy, so the light sits low), not a blurred blob, so it reads the same in both themes.
 */
const STAGE_LIGHT =
  'bg-[radial-gradient(70%_45%_at_50%_80%,hsl(var(--primary)/0.12),transparent_75%)] lg:bg-[radial-gradient(45%_70%_at_76%_50%,hsl(var(--primary)/0.12),transparent_75%)]';
const HERO_SURFACES = {
  tinted: { panel: 'bg-primary/[0.07] dark:bg-primary/10', glow: STAGE_LIGHT },
  soft: {
    panel: 'bg-primary/[0.07] dark:bg-card dark:ring-1 dark:ring-inset dark:ring-white/[0.06]',
    glow: cn(STAGE_LIGHT, 'dark:opacity-70'),
  },
} as const;
const HERO_TONE: keyof typeof HERO_SURFACES = 'soft';
const HERO_SURFACE = HERO_SURFACES[HERO_TONE];

/**
 * Hero for `/for-hosts`: the offer on the left, and Kame with one core feature at a time on
 * the right. The panel fades out, Kame hops across the stage into the next pose, the next
 * panel rises in on the side Kame left, and the scene holds 2s before the next switch.
 * Hovering the panel holds the scene. Nothing on the stage can be focused, tapped, selected or
 * dragged. The stage follows the pointer on mouse devices, pauses off screen, and holds the
 * first scene under reduced motion.
 */
export function V5Hero() {
  const reduceMotion = usePrefersReducedMotion();
  const hoverFine = useIsHoverFine();
  // Phones show Kame beside the panel in a row, so neither glides nor drifts there.
  const isPhone = useIsMobile();
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const inView = useInView(stageRef, { amount: 0.4 });
  const hop = useAnimationControls();
  const mounted = useRef(false);

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const pointerX = useSpring(rawX, { stiffness: 120, damping: 20 });
  const pointerY = useSpring(rawY, { stiffness: 120, damping: 20 });
  const mascotX = useTransform(pointerX, (value) => value * -10);
  const mascotY = useTransform(pointerY, (value) => value * -6);
  const cardX = useTransform(pointerX, (value) => value * 18);
  const cardY = useTransform(pointerY, (value) => value * 11);

  // A timeout per scene, so leaving a hovered panel gives the scene a full hold again.
  useEffect(() => {
    if (paused || !inView || reduceMotion) return;
    const id = window.setTimeout(
      () => setActive((current) => (current + 1) % jobs.length),
      SWITCH_MS + HOLD_MS
    );
    return () => window.clearTimeout(id);
  }, [active, paused, inView, reduceMotion]);

  // Kame hops while gliding to the next spot.
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (reduceMotion) return;
    void hop.start({ y: [0, -14, 0], transition: { duration: 0.7, ease: EASE, delay: 0.1 } });
  }, [active, hop, reduceMotion]);

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!hoverFine || isPhone || reduceMotion) return;
    const rect = event.currentTarget.getBoundingClientRect();
    rawX.set(((event.clientX - rect.left) / rect.width - 0.5) * 2);
    rawY.set(((event.clientY - rect.top) / rect.height - 0.5) * 2);
  };

  const handlePointerLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  const job = jobs[active];
  const { Card, side, position } = SCENES[job.id];
  const instant = { duration: 0 };

  return (
    <section className={cn('public-page-top public-shell relative', V5_SECTION_PB)}>
      <div
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className={cn(HERO_SURFACE.panel, 'relative overflow-hidden rounded-3xl lg:rounded-[2rem]')}
      >
        <div
          aria-hidden
          className={cn(HERO_SURFACE.glow, 'pointer-events-none absolute inset-0')}
        />

        <div className="relative grid gap-8 px-5 pb-6 pt-8 sm:px-8 sm:pb-8 sm:pt-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-center lg:gap-6 lg:px-12 lg:py-14 xl:grid-cols-[0.95fr_1.05fr] xl:px-16">
          {/* Offer */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EASE }}
          >
            <h1 className="text-foreground text-[2rem] font-bold leading-[1.08] tracking-[-0.03em] md:text-5xl md:leading-[1.05] lg:text-[2.5rem] xl:text-6xl xl:leading-[1.04]">
              <span className="block">{v5Hero.headline[0]}</span>
              <span className="text-primary-strong dark:text-primary block">
                {v5Hero.headline[1]}
              </span>
            </h1>
            <p className="public-lead text-muted-foreground dark:text-foreground/80 mt-4 max-w-[38ch] text-pretty lg:mt-5">
              {v5Hero.lead.before}
              <strong className="text-brand-ink dark:text-primary font-bold">
                {v5Hero.lead.brand}
              </strong>
              {v5Hero.lead.after}
            </p>
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:items-center lg:mt-8">
              <Link
                to={V5_SIGNUP_CTA.to}
                onClick={() => captureAppEvent('for_hosts_cta_clicked', { cta: 'create_account' })}
                className="public-cta bg-primary-strong focus-visible:ring-ring group inline-flex items-center justify-center gap-2 rounded-full font-semibold text-white transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
              >
                {V5_SIGNUP_CTA.label}
                <ArrowRight
                  className="size-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </Link>
              <V5TourDialog>
                <button
                  type="button"
                  className="public-cta border-border bg-background/70 text-foreground hover:bg-background focus-visible:ring-ring inline-flex items-center justify-center gap-2 rounded-full border font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                >
                  <Play className="text-primary size-4" aria-hidden />
                  {v5Hero.tourCta.label}
                </button>
              </V5TourDialog>
            </div>
            <ul className="text-muted-foreground dark:text-foreground/80 mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[13px] font-medium lg:mt-6">
              {v5Hero.facts.map((fact) => (
                <li key={fact} className="flex items-center gap-1.5">
                  <Check className="text-primary size-4 shrink-0" strokeWidth={2.5} aria-hidden />
                  {fact}
                </li>
              ))}
            </ul>
          </motion.div>

          {/* Stage */}
          <div ref={stageRef}>
            <motion.div
              aria-hidden
              initial={reduceMotion ? false : { opacity: 0, y: 28, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 120, damping: 18, delay: 0.15 }}
              // Phones: Kame stands beside the panel (a row, not a stack), so the stage costs
              // one panel of height; min-h = the tallest panel, so a switch never moves the
              // page. From `sm` Kame and the panel share a fixed-height stage side by side.
              className="relative mx-auto flex min-h-[14.25rem] max-w-[40rem] cursor-default select-none flex-row items-center justify-center [-webkit-tap-highlight-color:transparent] sm:block sm:h-[25rem] sm:min-h-0 lg:h-[26rem] xl:h-[30rem] [&_img]:pointer-events-none"
            >
              {/* Kame. Phones: its transparent right margin tucks under the panel (`-mr-3`). */}
              <motion.div
                initial={false}
                animate={{ x: isPhone ? '0%' : side === 'right' ? KAME_LEFT : KAME_RIGHT }}
                transition={reduceMotion ? instant : { type: 'spring', stiffness: 65, damping: 16 }}
                className="relative z-10 -mr-3 w-[7.5rem] shrink-0 max-[359px]:w-20 sm:absolute sm:inset-y-0 sm:left-0 sm:mr-0 sm:flex sm:w-[58%] sm:items-center"
              >
                {/* Kame's halo: a soft disc and one thin ring centred on Kame, gliding with it, so
                    Kame always stands in its own spotlight. It skips the pointer drift, which
                    gives Kame a little depth in front of it. */}
                <span className="pointer-events-none absolute left-1/2 top-[52%] hidden aspect-square w-[92%] -translate-x-1/2 -translate-y-1/2 sm:block">
                  <span className="absolute inset-0 rounded-full bg-[radial-gradient(circle,hsl(var(--primary)/0.16)_0%,hsl(var(--primary)/0.07)_45%,transparent_70%)] dark:bg-[radial-gradient(circle,hsl(var(--primary)/0.14)_0%,hsl(var(--primary)/0.05)_45%,transparent_70%)]" />
                  <span className="border-primary/15 dark:border-primary/20 absolute inset-[6%] rounded-full border" />
                </span>
                <motion.div style={{ x: mascotX, y: mascotY }} className="relative w-full">
                  <span className="absolute bottom-[5%] left-1/2 h-4 w-[50%] -translate-x-1/2 rounded-[100%] bg-black/15 blur-md dark:bg-black/50" />
                  <motion.span animate={hop} className="relative block">
                    {jobs.map((item, index) => {
                      const on = index === active;
                      return (
                        <motion.span
                          key={item.id}
                          initial={false}
                          animate={on ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.85 }}
                          transition={
                            reduceMotion
                              ? instant
                              : on
                                ? { type: 'spring', stiffness: 200, damping: 22, delay: 0.2 }
                                : { duration: 0.3 }
                          }
                          className={cn('block origin-bottom', index > 0 && 'absolute inset-0')}
                        >
                          <KameMascotImage pose={item.pose} priority={index === 0} />
                        </motion.span>
                      );
                    })}
                  </motion.span>
                </motion.div>
              </motion.div>

              {/* The panel. Phones: one grid cell, so the old and new panel cross-fade in
                  place. From `sm` the cell dissolves and each panel takes its own corner. */}
              <div className="grid w-48 min-w-0 shrink items-center sm:contents">
                <AnimatePresence initial={false}>
                  <motion.div
                    key={job.id}
                    onPointerEnter={() => setPaused(true)}
                    onPointerLeave={() => setPaused(false)}
                    initial={
                      reduceMotion ? false : { opacity: 0, y: 24, scale: 0.94, filter: 'blur(6px)' }
                    }
                    animate={{
                      opacity: 1,
                      y: 0,
                      scale: 1,
                      filter: 'blur(0px)',
                      transition: reduceMotion
                        ? instant
                        : {
                            default: { type: 'spring', stiffness: 140, damping: 22, delay: 0.5 },
                            opacity: { duration: 0.45, delay: 0.5 },
                            filter: { duration: 0.5, delay: 0.5 },
                          },
                    }}
                    exit={{
                      opacity: 0,
                      ...(reduceMotion ? {} : { y: -12, scale: 0.97, filter: 'blur(4px)' }),
                      transition: reduceMotion ? instant : { duration: 0.3, ease: 'easeIn' },
                    }}
                    className={cn('z-20 min-w-0 [grid-area:1/1] sm:absolute sm:w-[42%]', position)}
                  >
                    <motion.div style={{ x: cardX, y: cardY }}>
                      <div
                        className="motion-safe:animate-float"
                        style={{ animationDuration: '6s' }}
                      >
                        <div className="border-border bg-card rounded-2xl border p-3.5 shadow-[0_24px_48px_-24px_hsl(var(--shadow-color)/0.5)] xl:p-4">
                          <Card />
                        </div>
                      </div>
                    </motion.div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}
