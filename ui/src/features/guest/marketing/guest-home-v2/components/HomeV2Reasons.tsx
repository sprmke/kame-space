import { type ReactNode, useEffect, useRef, useState } from 'react';

import { motion, useInView } from 'framer-motion';
import { BadgeCheck, Bot, ShieldCheck, Star } from 'lucide-react';

import {
  V5_SECTION_Y,
  V5_TITLE_CLASS,
} from '@/features/guest/marketing/for-hosts/v5/components/V5Heading';
import {
  homeV2Reasons,
  homeV2Scenes,
} from '@/features/guest/marketing/guest-home-v2/data/homeV2Content';

import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { cn } from '@/lib/utils';

const EASE = [0.16, 1, 0.3, 1] as const;
const { items } = homeV2Reasons;

/**
 * Three reasons to book here, each a full-width row: the claim set large on the left and a
 * small proof that plays once on the right. No cards: rows are divided by hairlines so the
 * claims carry the section.
 */
export function HomeV2Reasons() {
  return (
    <section aria-labelledby="home-v2-reasons" className={cn('public-shell', V5_SECTION_Y)}>
      <h2 id="home-v2-reasons" className={V5_TITLE_CLASS}>
        {homeV2Reasons.title}
      </h2>
      <div className="mt-6 lg:mt-10">
        <Reason {...items.rate}>
          {(play, reduce) => <RateProof play={play} reduce={reduce} />}
        </Reason>
        <Reason {...items.reviewed}>
          {(play, reduce) => <ReviewedProof play={play} reduce={reduce} />}
        </Reason>
        <Reason {...items.answers}>
          {(play, reduce) => <AnswerProof play={play} reduce={reduce} />}
        </Reason>
      </div>
    </section>
  );
}

function Reason({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children: (play: boolean, reduce: boolean) => ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-120px' });
  const reduce = usePrefersReducedMotion();
  const play = reduce || inView;

  return (
    <div
      ref={ref}
      className="border-border/70 grid gap-6 border-t py-8 lg:grid-cols-12 lg:items-center lg:gap-10 lg:py-12"
    >
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 18 }}
        animate={play ? { opacity: 1, y: 0 } : undefined}
        transition={{ duration: 0.6, ease: EASE }}
        className="lg:col-span-7"
      >
        <h3 className="text-foreground text-balance text-2xl font-bold leading-tight tracking-[-0.025em] sm:text-3xl lg:text-[2.25rem]">
          {title}
        </h3>
        <p className="public-lead text-muted-foreground mt-3 max-w-xl text-pretty">{body}</p>
      </motion.div>
      <div
        aria-hidden
        className="flex min-h-40 items-center justify-center lg:col-span-5 lg:justify-end"
      >
        {children(play, reduce)}
      </div>
    </div>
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

function enter(play: boolean, reduce: boolean, delay: number, y = 14) {
  return {
    initial: reduce ? false : { opacity: 0, y },
    animate: play ? { opacity: 1, y: 0 } : undefined,
    transition: { duration: 0.55, ease: EASE, delay: reduce ? 0 : delay },
  } as const;
}

/** An example booking whose per-booking platform cut pops in as ₱0. */
function RateProof({ play, reduce }: { play: boolean; reduce: boolean }) {
  const zeroed = useAfter(play, 900, reduce);
  const [rateRow, cutRow] = homeV2Scenes.rate.rows;
  return (
    <motion.div
      {...enter(play, reduce, 0.1)}
      className="bg-card ring-border/70 w-full max-w-sm rounded-2xl p-5 shadow-[0_24px_48px_-32px_rgba(15,23,42,0.45)] ring-1"
    >
      <p className="text-muted-foreground text-xs font-semibold">{homeV2Scenes.rate.heading}</p>
      <div className="mt-3 flex items-center justify-between gap-3 text-sm">
        <span className="text-muted-foreground">{rateRow.label}</span>
        <span className="text-foreground font-semibold">{rateRow.value}</span>
      </div>
      <div className="border-border mt-3 flex items-center justify-between gap-3 border-t pt-3 text-sm">
        <span className="text-muted-foreground">{cutRow.label}</span>
        <motion.span
          initial={reduce ? false : { scale: 0.6, opacity: 0 }}
          animate={zeroed ? { scale: 1, opacity: 1 } : undefined}
          transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 18 }}
          className="bg-primary/10 text-brand-ink rounded-full px-2.5 py-0.5 text-lg font-bold tabular-nums"
        >
          {cutRow.value}
        </motion.span>
      </div>
      <p className="text-muted-foreground mt-3 text-[11px]">{homeV2Scenes.rate.note}</p>
    </motion.div>
  );
}

function ReviewedProof({ play, reduce }: { play: boolean; reduce: boolean }) {
  const stamped = useAfter(play, 700, reduce);
  const s = homeV2Scenes.reviewed;
  return (
    <motion.div
      {...enter(play, reduce, 0.1)}
      className="bg-card ring-border/70 relative w-60 rounded-2xl p-3 shadow-[0_24px_48px_-32px_rgba(15,23,42,0.45)] ring-1"
    >
      <div className="bg-muted flex h-20 items-center justify-center rounded-xl">
        <ShieldCheck className="text-primary-strong size-8" strokeWidth={1.5} />
      </div>
      <p className="text-foreground mt-3 text-sm font-semibold">{s.name}</p>
      <p className="text-muted-foreground flex items-center gap-1 text-xs">
        <Star className="size-3 fill-current" /> {s.note}
      </p>
      <motion.span
        initial={reduce ? false : { scale: 1.8, opacity: 0, rotate: -14 }}
        animate={stamped ? { scale: 1, opacity: 1, rotate: -6 } : undefined}
        transition={{ type: 'spring', stiffness: 380, damping: 16 }}
        className="bg-primary-strong text-primary-foreground absolute -right-5 -top-3 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold shadow-[0_10px_20px_-10px_rgba(15,23,42,0.6)]"
      >
        <BadgeCheck className="size-3.5" />
        {s.badge}
      </motion.span>
    </motion.div>
  );
}

function AnswerProof({ play, reduce }: { play: boolean; reduce: boolean }) {
  const answered = useAfter(play, 1500, reduce);
  const c = homeV2Scenes.chat;
  return (
    <div className="flex w-full max-w-sm flex-col gap-2">
      <motion.p
        {...enter(play, reduce, 0.05)}
        className="text-muted-foreground self-center text-[11px] font-semibold tabular-nums"
      >
        {c.time}
      </motion.p>
      <motion.p
        {...enter(play, reduce, 0.15)}
        className="bg-primary-strong text-primary-foreground ml-auto max-w-[85%] rounded-2xl rounded-br-md px-3.5 py-2 text-sm"
      >
        {c.ask}
      </motion.p>
      <div className="flex items-end gap-2">
        <span className="bg-card ring-border/70 flex size-8 shrink-0 items-center justify-center rounded-full ring-1">
          <Bot className="text-primary-strong size-4" strokeWidth={1.75} />
        </span>
        <motion.div
          {...enter(play, reduce, 0.5)}
          className="bg-card ring-border/70 min-h-9 rounded-2xl rounded-bl-md px-3.5 py-2 text-sm ring-1"
        >
          {answered ? (
            <motion.span
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-foreground block"
            >
              {c.answer}
            </motion.span>
          ) : (
            <span className="flex h-5 items-center gap-1">
              {[0, 1, 2].map((d) => (
                <motion.span
                  key={d}
                  className="bg-muted-foreground/60 size-1.5 rounded-full"
                  animate={reduce || !play ? undefined : { y: [0, -3, 0] }}
                  transition={{ duration: 0.8, repeat: Infinity, delay: d * 0.15 }}
                />
              ))}
            </span>
          )}
        </motion.div>
      </div>
    </div>
  );
}
