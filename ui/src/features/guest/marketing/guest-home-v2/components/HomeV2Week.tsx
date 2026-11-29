import { type CSSProperties, useEffect, useRef, useState } from 'react';

import { AnimatePresence, motion, useMotionValueEvent, useScroll } from 'framer-motion';
import { Check, Lock, Pause, Play } from 'lucide-react';

import {
  homeV2Week,
  type HomeV2WeekMoment,
} from '@/features/guest/marketing/guest-home-v2/data/homeV2Week';
import type { PublicPropertyListItem } from '@/features/guest/marketing/properties/lib/propertiesQuery';
import { MarketingBrandLogo } from '@/features/guest/marketing/shared/components/MarketingBrandLogo';
import { MarketingImage } from '@/features/guest/marketing/shared/components/MarketingImage';

import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { PLATFORM_APP_NAME } from '@/lib/platformBranding';
import { cn } from '@/lib/utils';

const MOMENTS: readonly HomeV2WeekMoment[] = homeV2Week.moments;
const N = MOMENTS.length;
const DAYS = homeV2Week.days;
const LAST_DAY = DAYS.length - 1;
const EASE = [0.16, 1, 0.3, 1] as const;
/** Time each moment holds while "Play the week" runs. */
const PLAY_STEP_MS = 2200;

/** Condo photo used as the lock screen wallpaper until a live stay loads. */
const FALLBACK_WALLPAPER =
  'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=900&q=80';

/**
 * How booking works, told as one example week. The section pins while the visitor scrolls;
 * every scroll step moves the clock to the next moment, its alert lands on the phone's lock
 * screen, and (desktop) the message a guest might otherwise send the host is crossed out on
 * the right. The week strip shows where in the stay each moment falls and jumps there;
 * "Play the week" steps through it hands-free.
 */
export function HomeV2Week({ stay }: { stay?: PublicPropertyListItem }) {
  const reduce = usePrefersReducedMotion();
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(false);
  const { scrollYProgress } = useScroll({ target: trackRef, offset: ['start start', 'end end'] });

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

  // Play: scroll to the next moment on a timer; stops at the last one, on Pause, or as soon
  // as the visitor scrolls, swipes or presses a key themselves.
  const restartingRef = useRef(false);
  const replayGuardRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!playing) return undefined;
    if (restartingRef.current) {
      // Replaying from the end: wait for the jump back to Monday to land.
      if (active !== 0) return undefined;
      restartingRef.current = false;
    }
    if (active >= N - 1) {
      setPlaying(false);
      return undefined;
    }
    const t = window.setTimeout(() => goTo(active + 1), PLAY_STEP_MS);
    return () => window.clearTimeout(t);
    // goTo only reads refs and `reduce`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, active]);

  useEffect(() => {
    if (!playing) return undefined;
    const stop = (event: Event) => {
      // A tap or key on a button (Pause itself, a day on the strip) is that button's own action.
      if (event.target instanceof Element && event.target.closest('button')) return;
      restartingRef.current = false;
      setPlaying(false);
    };
    const opts = { passive: true } as const;
    window.addEventListener('wheel', stop, opts);
    window.addEventListener('touchstart', stop, opts);
    window.addEventListener('keydown', stop);
    return () => {
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchstart', stop);
      window.removeEventListener('keydown', stop);
    };
  }, [playing]);

  const togglePlay = () => {
    window.clearTimeout(replayGuardRef.current);
    if (playing) {
      restartingRef.current = false;
      setPlaying(false);
      return;
    }
    if (active >= N - 1) {
      restartingRef.current = true;
      goTo(0);
      // If the jump back is interrupted before Monday, stop instead of waiting forever.
      replayGuardRef.current = window.setTimeout(() => {
        if (!restartingRef.current) return;
        restartingRef.current = false;
        setPlaying(false);
      }, 3000);
    }
    setPlaying(true);
  };

  const moment = MOMENTS[active];
  const wallpaper = stay?.images[0] ?? FALLBACK_WALLPAPER;

  return (
    <section aria-labelledby="home-v2-week" className="relative bg-[hsl(var(--band))]">
      {/* Screen readers get the whole story as a list; the pinned stage is visual. */}
      <ol className="sr-only">
        {MOMENTS.map((m) => (
          <li key={m.title}>
            {m.dayName}: {m.title}. {m.you} {m.handled}
          </li>
        ))}
      </ol>

      <div ref={trackRef} className="relative" style={{ height: `${N * 70 + 30}vh` }}>
        <div className="sticky top-0 flex h-[100dvh] flex-col overflow-hidden pb-20 pt-[calc(var(--public-nav-h)+1rem)] lg:pb-6 lg:pt-[calc(var(--public-nav-h)+1.75rem)]">
          <div className="public-shell flex min-h-0 w-full flex-1 flex-col">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2
                  id="home-v2-week"
                  className="text-foreground text-balance text-xl font-bold leading-tight tracking-[-0.025em] md:text-3xl lg:text-[2.5rem] lg:leading-[1.1]"
                >
                  {homeV2Week.title}
                </h2>
                <p className="public-lead text-muted-foreground mt-2 hidden lg:block">
                  {homeV2Week.lead}
                </p>
              </div>
              <button
                type="button"
                onClick={togglePlay}
                aria-pressed={playing}
                className="border-border bg-background text-foreground hover:bg-muted focus-visible:ring-ring inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold outline-none transition-colors focus-visible:ring-2"
              >
                {playing ? (
                  <Pause className="size-4" aria-hidden />
                ) : (
                  <Play className="size-4" aria-hidden />
                )}
                <span className="hidden sm:inline">
                  {playing ? homeV2Week.pause : homeV2Week.play}
                </span>
                <span className="sr-only sm:hidden">
                  {playing ? homeV2Week.pause : homeV2Week.play}
                </span>
              </button>
            </div>

            <WeekStrip active={active} reduce={reduce} onPick={goTo} />

            <div className="mt-3 flex min-h-0 flex-1 flex-col gap-3 lg:mt-6 lg:grid lg:grid-cols-12 lg:items-center lg:gap-8">
              {/* Moment copy */}
              <div className="shrink-0 lg:col-span-4" aria-hidden>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={active}
                    initial={reduce ? false : { opacity: 0, y: 14, filter: 'blur(6px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    exit={reduce ? undefined : { opacity: 0, y: -10, filter: 'blur(6px)' }}
                    transition={{ duration: reduce ? 0 : 0.4, ease: EASE }}
                  >
                    <p className="text-brand-ink text-sm font-semibold tabular-nums">
                      {moment.dayName} · {moment.time} {moment.meridiem}
                      <span className="text-muted-foreground font-medium lg:hidden">
                        {' '}
                        · {homeV2Week.sampleNote}
                      </span>
                    </p>
                    <p className="text-foreground mt-1 text-xl font-bold tracking-[-0.02em] lg:text-[2rem] lg:leading-tight">
                      {moment.title}
                    </p>
                    <dl className="mt-2 grid gap-2 lg:mt-6 lg:gap-4">
                      <div className="hidden gap-3 lg:flex">
                        <dt className="text-muted-foreground w-[4.5rem] shrink-0 pt-px text-sm font-semibold">
                          {homeV2Week.youLabel}
                        </dt>
                        <dd className="text-foreground text-[15px] leading-relaxed">
                          {moment.you}
                        </dd>
                      </div>
                      <div className="flex gap-3">
                        <dt className="text-brand-ink hidden w-[4.5rem] shrink-0 pt-px text-sm font-semibold lg:block">
                          {homeV2Week.handledLabel}
                        </dt>
                        <dd className="text-muted-foreground lg:text-foreground line-clamp-2 text-sm leading-relaxed lg:line-clamp-none lg:text-[15px]">
                          {moment.handled}
                        </dd>
                      </div>
                    </dl>
                    {/* Phone: the message this moment saves, crossed out under the copy. */}
                    {moment.elsewhere ? (
                      <div className="mt-2 lg:hidden">
                        <Bubble moment={moment} reduce={reduce} compact />
                      </div>
                    ) : null}
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Phone */}
              <div className="relative flex min-h-0 flex-1 justify-center overflow-hidden lg:col-span-4 lg:h-full lg:items-center lg:overflow-visible">
                <LockScreen
                  active={active}
                  reduce={reduce}
                  wallpaper={wallpaper}
                  stayName={stay?.name}
                />
              </div>

              {/* Desktop: messages a typical booking might still need, crossed out as they land. */}
              <div className="hidden lg:col-span-4 lg:block" aria-hidden>
                <p className="text-muted-foreground text-sm font-semibold">
                  {homeV2Week.elsewhereTitle}
                </p>
                <div className="mt-4 flex flex-col gap-3">
                  {MOMENTS.map((m, i) =>
                    m.elsewhere ? (
                      <motion.div
                        key={m.title}
                        initial={false}
                        animate={{
                          opacity: i <= active ? 1 : 0.35,
                          x: i <= active ? 0 : 12,
                        }}
                        transition={{ duration: reduce ? 0 : 0.45, ease: EASE }}
                      >
                        <Bubble moment={m} reduce={reduce} struck={i <= active} />
                      </motion.div>
                    ) : null
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** A chat message a guest might send a host. Crossed out once the booking covers it. */
function Bubble({
  moment,
  reduce,
  struck = true,
  compact = false,
}: {
  moment: HomeV2WeekMoment;
  reduce: boolean;
  struck?: boolean;
  compact?: boolean;
}) {
  if (!moment.elsewhere) return null;
  const strike: CSSProperties = {
    backgroundImage: 'linear-gradient(currentColor, currentColor)',
    backgroundRepeat: 'no-repeat',
    backgroundPosition: '0 58%',
    backgroundSize: struck ? '100% 1.5px' : '0% 1.5px',
    transition: reduce ? 'none' : 'background-size 600ms cubic-bezier(0.16,1,0.3,1) 250ms',
  };

  return (
    <div
      className={cn(
        'bg-background ring-border/80 max-w-[20rem] rounded-2xl rounded-bl-md px-3.5 py-2.5 ring-1',
        compact && 'flex max-w-none items-center gap-3 py-2'
      )}
    >
      <p
        className={cn(
          'text-sm leading-snug transition-colors duration-500',
          struck ? 'text-muted-foreground' : 'text-foreground',
          compact && 'min-w-0 flex-1 truncate text-[13px]'
        )}
      >
        <span className="box-decoration-clone" style={strike}>
          {moment.elsewhere.text}
        </span>
      </p>
      <p
        className={cn(
          'mt-1 flex items-center gap-1 text-[11px] font-semibold',
          compact && 'mt-0 shrink-0',
          struck ? 'text-brand-ink' : 'text-muted-foreground'
        )}
      >
        {struck ? (
          <>
            <Check className="size-3" strokeWidth={3} />
            {homeV2Week.notNeeded}
          </>
        ) : (
          moment.elsewhere.sentAt
        )}
      </p>
    </div>
  );
}

/**
 * Ten days on one line: the nights of the stay shaded, a dot on every moment, and a marker
 * that slides to the current moment. Moment days are buttons that scroll the story there.
 */
function WeekStrip({
  active,
  reduce,
  onPick,
}: {
  active: number;
  reduce: boolean;
  onPick: (i: number) => void;
}) {
  const current = MOMENTS[active].day;
  const { from, to } = homeV2Week.stay;
  const colPct = 100 / DAYS.length;

  return (
    <div className="relative mt-4 lg:mt-7">
      {/* Nights of the stay */}
      <span
        aria-hidden
        className="bg-primary/10 absolute inset-y-0 rounded-xl"
        style={{ left: `${from * colPct}%`, width: `${(to - from + 1) * colPct}%` }}
      />

      <div
        className="relative grid"
        style={{ gridTemplateColumns: `repeat(${DAYS.length}, minmax(0, 1fr))` }}
      >
        {DAYS.map((day, i) => {
          const mIndex = MOMENTS.findIndex((m) => m.day === i);
          const isMoment = mIndex >= 0;
          const reached = i <= current;
          const inner = (
            <>
              <span
                className={cn(
                  'text-[11px] font-semibold transition-colors duration-300 sm:text-xs',
                  i === current
                    ? 'text-foreground'
                    : reached
                      ? 'text-muted-foreground'
                      : 'text-muted-foreground/60'
                )}
              >
                {day}
              </span>
              <span className="mt-3 h-2" />
            </>
          );
          return isMoment ? (
            <button
              key={i}
              type="button"
              onClick={() => onPick(mIndex)}
              aria-label={`${MOMENTS[mIndex].dayName}: ${MOMENTS[mIndex].title}`}
              aria-current={mIndex === active ? 'step' : undefined}
              className="focus-visible:ring-ring flex min-h-12 flex-col items-center justify-center rounded-xl pt-1.5 outline-none focus-visible:ring-2"
            >
              {inner}
            </button>
          ) : (
            <span
              key={i}
              aria-hidden
              className="flex min-h-12 flex-col items-center justify-center pt-1.5"
            >
              {inner}
            </span>
          );
        })}
      </div>

      {/* Track from the first day's center to the last day's center */}
      <div
        aria-hidden
        className="pointer-events-none absolute bottom-[13px] h-0.5"
        style={{ left: `${colPct / 2}%`, right: `${colPct / 2}%` }}
      >
        <span className="bg-border absolute inset-0 rounded-full" />
        <motion.span
          className="bg-primary-strong absolute inset-0 origin-left rounded-full"
          initial={false}
          animate={{ scaleX: current / LAST_DAY }}
          transition={{ duration: reduce ? 0 : 0.6, ease: EASE }}
        />
        {MOMENTS.map((m) => (
          <span
            key={m.title}
            className={cn(
              'absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors duration-300',
              m.day <= current ? 'bg-primary-strong' : 'bg-muted-foreground/35'
            )}
            style={{ left: `${(m.day / LAST_DAY) * 100}%` }}
          />
        ))}
        <motion.span
          className="bg-primary-strong ring-primary/20 absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full ring-[5px]"
          initial={false}
          animate={{ left: `${(current / LAST_DAY) * 100}%` }}
          transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 260, damping: 30 }}
        />
      </div>
    </div>
  );
}

/**
 * A phone lock screen over a photo of the stay. The clock rolls to each moment's time and its
 * alert drops in on top of the stack; older alerts shrink back behind it.
 */
function LockScreen({
  active,
  reduce,
  wallpaper,
  stayName,
}: {
  active: number;
  reduce: boolean;
  wallpaper: string;
  stayName?: string;
}) {
  const moment = MOMENTS[active];
  // Newest first; three on screen.
  const visible = MOMENTS.slice(0, active + 1)
    .map((m, index) => ({ m, index }))
    .reverse()
    .slice(0, 3);

  return (
    <div
      aria-hidden
      className="relative w-[248px] self-start rounded-t-[2.4rem] bg-neutral-950 p-2 pb-0 shadow-[0_30px_60px_-30px_rgba(15,23,42,0.55)] sm:w-[280px] lg:w-[292px] lg:self-center lg:rounded-[2.75rem] lg:pb-2"
    >
      <div className="relative h-[560px] overflow-hidden rounded-t-[2rem] lg:h-[min(580px,calc(100dvh-var(--public-nav-h)-17.5rem))] lg:rounded-[2.2rem]">
        <MarketingImage src={wallpaper} alt="" fill sizes="300px" className="object-cover" />
        <span className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/30 to-black/60" />
        <span className="absolute left-1/2 top-2.5 h-6 w-24 -translate-x-1/2 rounded-full bg-black" />

        <div className="relative flex h-full flex-col items-center px-3 pt-11 text-white">
          <Lock className="size-4 text-white/90" strokeWidth={2} />
          <p className="mt-2 text-sm font-semibold">{moment.dayName}</p>
          <div className="relative h-[4.25rem] w-full overflow-hidden text-center">
            <AnimatePresence initial={false}>
              <motion.p
                key={active}
                initial={reduce ? false : { y: '100%', opacity: 0 }}
                animate={{ y: '0%', opacity: 1 }}
                exit={reduce ? undefined : { y: '-100%', opacity: 0 }}
                transition={{ duration: 0.5, ease: EASE }}
                className="absolute inset-x-0 top-0 text-[4rem] font-semibold tabular-nums leading-none tracking-[-0.03em]"
              >
                {moment.time}
              </motion.p>
            </AnimatePresence>
          </div>

          <div className="mt-5 w-full">
            <AnimatePresence initial={false}>
              {visible.map(({ m, index }, depth) => (
                <motion.div
                  key={index}
                  layout={!reduce}
                  initial={reduce ? false : { opacity: 0, y: -28, scale: 0.94 }}
                  animate={{
                    opacity: depth === 0 ? 1 : depth === 1 ? 0.9 : 0.7,
                    y: 0,
                    scale: depth === 0 ? 1 : depth === 1 ? 0.96 : 0.92,
                  }}
                  exit={reduce ? undefined : { opacity: 0, scale: 0.88 }}
                  transition={
                    reduce ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 30 }
                  }
                  className="mb-2 origin-top rounded-[1.1rem] bg-white/90 px-3 py-2.5 shadow-[0_10px_24px_-14px_rgba(0,0,0,0.5)] backdrop-blur-md"
                >
                  <div className="flex items-center gap-2">
                    <MarketingBrandLogo
                      showWordmark={false}
                      markClassName="size-5 rounded-md shadow-none md:size-5 md:rounded-md md:shadow-none"
                    />
                    <span className="text-[11px] font-semibold text-neutral-600">
                      {PLATFORM_APP_NAME}
                    </span>
                    <span className="ml-auto text-[11px] text-neutral-500">
                      {depth === 0 ? 'now' : m.dayName.slice(0, 3)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[13px] font-semibold leading-snug text-neutral-900">
                    {m.alert.title}
                  </p>
                  <p className="line-clamp-1 text-[12px] leading-snug text-neutral-700">
                    {index === 0 && stayName ? `${stayName} · ${m.alert.body}` : m.alert.body}
                  </p>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          <p className="absolute bottom-4 hidden rounded-full bg-black/40 px-2.5 py-1 text-[10px] font-semibold text-white lg:block">
            {homeV2Week.sampleNote}
          </p>
        </div>
      </div>
    </div>
  );
}
