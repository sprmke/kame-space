import { type ReactNode, useEffect, useRef, useState } from 'react';

import { motion, useInView } from 'framer-motion';
import { BadgeCheck, Bot, Check, ShieldCheck, UserRound } from 'lucide-react';

import { STEP_EASE } from '@/features/guest/marketing/guest-home/components/BookingStepScenes';
import { SectionEyebrow } from '@/features/guest/marketing/guest-home/components/HomeSectionParts';

import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { PLATFORM_APP_NAME } from '@/lib/platformBranding';
import { cn } from '@/lib/utils';

/**
 * Three reasons to book direct, worded from the approved guest claims in
 * `docs/product-positioning.md`. Do not strengthen them (no "always cheaper", "scam-free"
 * or "24/7 AI on every listing").
 */
const REASONS = {
  rate: {
    title: 'Book direct. You may find a better rate.',
    body: 'Hosts here pay a flat plan, not a cut of every booking, so there is room for a better direct rate.',
  },
  reviewed: {
    title: 'Hosts and listings are reviewed.',
    body: 'Every listing is checked before it goes live. Look for the Recommended badge for stronger identity and listing checks.',
  },
  answers: {
    title: 'Answers, even late at night.',
    body: 'Participating stays have an AI receptionist for quick answers. Ask for the host when you need a person.',
  },
} as const;

/**
 * Why book direct: three cards, each with a small proof that plays once when the row scrolls
 * into view. Cards sit side by side on desktop; on tablet each card puts its proof beside the
 * text; on phone they stack. Reduced motion shows every proof in its final state.
 */
export function BookDirectReasons() {
  const reduce = usePrefersReducedMotion();
  const listRef = useRef<HTMLUListElement>(null);
  const inView = useInView(listRef, { once: true, margin: '-80px' });
  const play = reduce || inView;

  return (
    <section aria-labelledby="home-direct" className="public-section-y bg-[hsl(var(--band))]">
      <div className="public-shell">
        <div className="max-w-2xl">
          <SectionEyebrow>Book direct</SectionEyebrow>
          <h2
            id="home-direct"
            className="public-section-title text-foreground mt-2 text-balance font-semibold"
          >
            Why guests book direct on {PLATFORM_APP_NAME}
          </h2>
        </div>

        <ul ref={listRef} className="mt-8 grid gap-4 lg:mt-12 lg:grid-cols-3">
          <Card index={0} play={play} reduce={reduce} {...REASONS.rate}>
            <RateProof play={play} reduce={reduce} />
          </Card>
          <Card index={1} play={play} reduce={reduce} {...REASONS.reviewed}>
            <ReviewedProof play={play} reduce={reduce} />
          </Card>
          <Card index={2} play={play} reduce={reduce} {...REASONS.answers}>
            <AnswerProof play={play} reduce={reduce} />
          </Card>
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
  children,
}: {
  index: number;
  play: boolean;
  reduce: boolean;
  title: string;
  body: string;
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
        className="bg-muted/60 flex min-h-56 items-center justify-center overflow-hidden rounded-[1.25rem] px-5 py-6 lg:h-64"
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

/** Flips true `ms` after `play`, for a second beat inside a proof. */
function useAfter(play: boolean, ms: number, reduce: boolean) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!play || reduce) return undefined;
    const t = window.setTimeout(() => setOn(true), ms);
    return () => window.clearTimeout(t);
  }, [play, ms, reduce]);
  return reduce || on;
}

const SURFACE =
  'bg-card ring-border/70 rounded-2xl ring-1 shadow-[0_20px_40px_-28px_rgba(15,23,42,0.45)] dark:shadow-[0_20px_40px_-28px_rgba(0,0,0,0.8)]';

/** An example booking whose per-booking platform cut pops in as ₱0. */
function RateProof({ play, reduce }: { play: boolean; reduce: boolean }) {
  const zeroed = useAfter(play, 900, reduce);
  return (
    <div className={cn(SURFACE, 'w-full max-w-[17rem] p-4')}>
      <p className="text-muted-foreground text-xs font-semibold">Example booking</p>
      <div className="mt-3 flex items-center justify-between gap-3 text-[13px]">
        <span className="text-muted-foreground">Nightly rate</span>
        <span className="text-foreground font-semibold">Set by your host</span>
      </div>
      <div className="border-border mt-3 flex items-center justify-between gap-3 border-t pt-3 text-[13px]">
        <span className="text-muted-foreground">Cut per booking to {PLATFORM_APP_NAME}</span>
        <motion.span
          initial={reduce ? false : { scale: 0.6, opacity: 0 }}
          animate={zeroed ? { scale: 1, opacity: 1 } : undefined}
          transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 18 }}
          className="bg-primary/10 text-brand-ink shrink-0 rounded-full px-2.5 py-0.5 text-lg font-bold tabular-nums"
        >
          ₱0
        </motion.span>
      </div>
      <p className="text-muted-foreground mt-3 text-[11px]">On current host plans</p>
    </div>
  );
}

/** The listing review checklist ticks through, then the Recommended badge stamps on. */
function ReviewedProof({ play, reduce }: { play: boolean; reduce: boolean }) {
  const stamped = useAfter(play, 1500, reduce);
  const checks = ['Host ID checked', 'Hosting rights checked', 'Listing approved'];
  return (
    <div className={cn(SURFACE, 'relative w-full max-w-[16rem] p-4')}>
      <div className="flex items-center gap-2">
        <span className="bg-primary/10 text-brand-ink flex size-8 items-center justify-center rounded-lg">
          <ShieldCheck className="size-4" strokeWidth={1.8} />
        </span>
        <p className="text-foreground text-[13px] font-semibold">Listing review</p>
      </div>
      <ul className="mt-3 space-y-2">
        {checks.map((label, i) => (
          <li key={label} className="flex items-center gap-2 text-[13px]">
            <motion.span
              initial={reduce ? false : { scale: 0, opacity: 0 }}
              animate={play ? { scale: 1, opacity: 1 } : undefined}
              transition={
                reduce
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 460, damping: 22, delay: 0.4 + i * 0.3 }
              }
              className="bg-primary-strong text-primary-foreground flex size-4 shrink-0 items-center justify-center rounded-full"
            >
              <Check className="size-2.5" strokeWidth={3.5} />
            </motion.span>
            <span className="text-foreground">{label}</span>
          </li>
        ))}
      </ul>
      <motion.span
        initial={reduce ? false : { scale: 1.8, opacity: 0, rotate: -14 }}
        animate={stamped ? { scale: 1, opacity: 1, rotate: -6 } : undefined}
        transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 16 }}
        className="bg-primary-strong text-primary-foreground absolute -right-3 -top-3 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold shadow-[0_10px_20px_-10px_rgba(15,23,42,0.6)]"
      >
        <BadgeCheck className="size-3.5" />
        Recommended
      </motion.span>
    </div>
  );
}

/** A 2 AM question: typing dots, then the receptionist's answer and a way to reach the host. */
function AnswerProof({ play, reduce }: { play: boolean; reduce: boolean }) {
  const answered = useAfter(play, 1600, reduce);
  return (
    <div className="flex w-full max-w-[17rem] flex-col gap-2">
      <p className="text-muted-foreground self-center text-[11px] font-semibold tabular-nums">
        2:14 AM
      </p>
      <p className="bg-primary-strong text-primary-foreground ml-auto max-w-[85%] rounded-2xl rounded-br-md px-3.5 py-2 text-[13px]">
        Hi, what time is check-in?
      </p>
      <div className="flex items-end gap-2">
        <span className="bg-card ring-border/70 flex size-7 shrink-0 items-center justify-center rounded-full ring-1">
          <Bot className="text-brand-ink size-3.5" strokeWidth={1.8} />
        </span>
        <div className="bg-card ring-border/70 min-h-9 rounded-2xl rounded-bl-md px-3.5 py-2 text-[13px] ring-1">
          {answered ? (
            <motion.span
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-foreground block"
            >
              From 2 PM. Your stay guide has the directions.
            </motion.span>
          ) : (
            <span className="flex h-5 items-center gap-1">
              {[0, 1, 2].map((d) => (
                <motion.span
                  key={d}
                  className="bg-muted-foreground/60 size-1.5 rounded-full"
                  animate={play ? { y: [0, -3, 0] } : undefined}
                  transition={{ duration: 0.8, repeat: Infinity, delay: d * 0.15 }}
                />
              ))}
            </span>
          )}
        </div>
      </div>
      <motion.span
        initial={reduce ? false : { opacity: 0, y: 6 }}
        animate={answered ? { opacity: 1, y: 0 } : undefined}
        transition={{ duration: 0.4, ease: STEP_EASE, delay: reduce ? 0 : 0.4 }}
        className="border-border bg-card text-foreground mt-1 inline-flex items-center gap-1.5 self-start rounded-full border px-3 py-1 text-xs font-semibold"
      >
        <UserRound className="size-3.5" strokeWidth={1.8} />
        Ask for the host
      </motion.span>
    </div>
  );
}
