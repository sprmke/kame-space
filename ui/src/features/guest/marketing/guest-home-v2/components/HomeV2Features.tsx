import { useEffect, useRef, useState, type ReactNode } from 'react';

import { motion, useInView } from 'framer-motion';
import { BadgeCheck, Bot, Car, Check, Gift, ShieldCheck, Star } from 'lucide-react';

import { Reveal } from '@/features/guest/marketing/for-hosts/shared/Reveal';
import {
  V5Heading,
  V5_SECTION_Y,
} from '@/features/guest/marketing/for-hosts/v5/components/V5Heading';
import { homeV2Features } from '@/features/guest/marketing/guest-home-v2/data/homeV2Content';

import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { cn } from '@/lib/utils';

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Bento of the guest advantages from `docs/product-positioning.md`. Each tile plays one small
 * scene the first time it scrolls into view; reduced motion shows the end state.
 */
export function HomeV2Features() {
  return (
    <section aria-label={homeV2Features.title} className={cn('public-shell', V5_SECTION_Y)}>
      <V5Heading title={homeV2Features.title} lead={homeV2Features.lead} />

      <div className="mt-8 grid gap-4 md:grid-cols-2 lg:mt-12 lg:grid-cols-3 lg:gap-5">
        <Tile
          className="md:col-span-2"
          title="Your whole trip on one page"
          body="Status, payments, arrival details and your deposit, all on one trip page."
          delay={0}
        >
          {(play, reduce) => <TripScene play={play} reduce={reduce} />}
        </Tile>
        <Tile
          title="Reviewed hosts and listings"
          body="Hosts and listings are reviewed before they go live. Look for the Recommended badge."
          delay={0.08}
        >
          {(play, reduce) => <ReviewedScene play={play} reduce={reduce} />}
        </Tile>
        <Tile
          title="Answers when your host is away"
          body="Participating stays have an AI receptionist. Ask for the host any time."
          delay={0}
        >
          {(play, reduce) => <ChatScene play={play} reduce={reduce} />}
        </Tile>
        <Tile
          title="Parking with your stay"
          body="Add a slot in the same building, or book parking on its own."
          delay={0.08}
        >
          {(play, reduce) => <ParkingScene play={play} reduce={reduce} />}
        </Tile>
        <Tile
          title="Rewards for next time"
          body="Some hosts give a voucher after checkout for your next visit."
          delay={0.16}
        >
          {(play, reduce) => <VoucherScene play={play} reduce={reduce} />}
        </Tile>
      </div>
    </section>
  );
}

function Tile({
  title,
  body,
  delay,
  className,
  children,
}: {
  title: string;
  body: string;
  delay: number;
  className?: string;
  children: (play: boolean, reduce: boolean) => ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-80px' });
  const reduce = usePrefersReducedMotion();
  const play = reduce || inView;

  return (
    <Reveal delay={delay} className={cn('flex', className)}>
      <article
        ref={ref}
        className="bg-card ring-border/70 hover:ring-primary/30 flex w-full flex-col rounded-3xl p-2.5 ring-1 transition-shadow duration-500 hover:shadow-[0_30px_60px_-40px_rgba(15,23,42,0.45)]"
      >
        <div
          aria-hidden
          className="bg-muted/60 relative flex h-48 items-center justify-center overflow-hidden rounded-[1.25rem] px-5 dark:bg-white/[0.04]"
        >
          {children(play, reduce)}
        </div>
        <div className="px-3.5 pb-4 pt-5">
          <h3 className="text-foreground text-lg font-semibold tracking-[-0.01em]">{title}</h3>
          <p className="text-muted-foreground mt-1.5 text-[15px] leading-relaxed">{body}</p>
        </div>
      </article>
    </Reveal>
  );
}

function enter(play: boolean, reduce: boolean, delay: number, y = 12) {
  return {
    initial: reduce ? false : { opacity: 0, y },
    animate: play ? { opacity: 1, y: 0 } : undefined,
    transition: { duration: 0.5, ease: EASE, delay: reduce ? 0 : delay },
  } as const;
}

/** Flips true `ms` after `play`, for a second beat inside a scene. */
function useAfter(play: boolean, ms: number, reduce: boolean) {
  const [on, setOn] = useState(reduce);
  useEffect(() => {
    if (!play || reduce) return undefined;
    const t = window.setTimeout(() => setOn(true), ms);
    return () => window.clearTimeout(t);
  }, [play, ms, reduce]);
  return on;
}

function TripScene({ play, reduce }: { play: boolean; reduce: boolean }) {
  const rows = [
    { label: 'Booking', value: 'Confirmed', fill: 1 },
    { label: 'Payment', value: 'Paid in full', fill: 1 },
    { label: 'Check-in', value: 'Fri, 2:00 PM', fill: 0.66 },
    { label: 'Deposit', value: 'Refund on the way', fill: 0.4 },
  ];
  return (
    <div className="grid w-full max-w-xl gap-2 sm:grid-cols-2">
      {rows.map((row, i) => (
        <motion.div
          key={row.label}
          {...enter(play, reduce, 0.1 + i * 0.12)}
          className={cn(
            'bg-card ring-border/60 rounded-2xl px-4 py-3 ring-1',
            i > 1 && 'hidden sm:block'
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-muted-foreground text-xs">{row.label}</p>
            {row.fill === 1 ? (
              <Check className="text-primary-strong size-3.5" strokeWidth={3} />
            ) : null}
          </div>
          <p className="text-foreground mt-0.5 truncate text-sm font-semibold">{row.value}</p>
          <span className="bg-muted mt-2 block h-1 overflow-hidden rounded-full">
            <motion.span
              initial={reduce ? false : { scaleX: 0 }}
              animate={play ? { scaleX: row.fill } : undefined}
              transition={{ duration: 0.9, ease: EASE, delay: reduce ? 0 : 0.35 + i * 0.12 }}
              className="bg-primary block h-full origin-left"
            />
          </span>
        </motion.div>
      ))}
    </div>
  );
}

function ReviewedScene({ play, reduce }: { play: boolean; reduce: boolean }) {
  const stamped = useAfter(play, 650, reduce);
  return (
    <motion.div
      {...enter(play, reduce, 0.1)}
      className="bg-card ring-border/60 relative w-56 rounded-2xl p-3 ring-1"
    >
      <div className="bg-muted flex h-16 items-center justify-center rounded-xl">
        <ShieldCheck className="text-primary-strong size-7" strokeWidth={1.6} />
      </div>
      <p className="text-foreground mt-2.5 text-sm font-semibold">City view condo</p>
      <p className="text-muted-foreground flex items-center gap-1 text-xs">
        <Star className="size-3 fill-current" /> Reviewed listing
      </p>
      <motion.span
        initial={reduce ? false : { scale: 1.8, opacity: 0, rotate: -12 }}
        animate={stamped ? { scale: 1, opacity: 1, rotate: -6 } : undefined}
        transition={{ type: 'spring', stiffness: 380, damping: 16 }}
        className="bg-primary-strong text-primary-foreground absolute -right-4 -top-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold shadow-lg"
      >
        <BadgeCheck className="size-3.5" />
        Recommended
      </motion.span>
    </motion.div>
  );
}

function ChatScene({ play, reduce }: { play: boolean; reduce: boolean }) {
  const answered = useAfter(play, 1500, reduce);
  return (
    <div className="flex w-full max-w-[17rem] flex-col gap-2">
      <motion.p
        {...enter(play, reduce, 0.1)}
        className="bg-primary-strong text-primary-foreground ml-auto max-w-[85%] rounded-2xl rounded-br-md px-3.5 py-2 text-sm"
      >
        What time is check-in?
      </motion.p>
      <div className="flex items-end gap-2">
        <span className="bg-card ring-border/60 flex size-7 shrink-0 items-center justify-center rounded-full ring-1">
          <Bot className="text-primary-strong size-4" strokeWidth={1.75} />
        </span>
        <motion.div
          {...enter(play, reduce, 0.5)}
          className="bg-card ring-border/60 min-h-9 rounded-2xl rounded-bl-md px-3.5 py-2 text-sm ring-1"
        >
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
                  animate={reduce ? undefined : { y: [0, -3, 0] }}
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

function ParkingScene({ play, reduce }: { play: boolean; reduce: boolean }) {
  return (
    <motion.div
      {...enter(play, reduce, 0.1, 20)}
      className="bg-card ring-border/60 flex w-64 overflow-hidden rounded-2xl ring-1"
    >
      <div className="bg-primary-strong text-primary-foreground flex w-16 flex-col items-center justify-center gap-1">
        <Car className="size-5" strokeWidth={1.75} />
        <span className="text-[10px] font-semibold">PARK</span>
      </div>
      <div className="border-border relative flex-1 border-l border-dashed px-4 py-3">
        <p className="text-muted-foreground text-xs">Same building</p>
        <p className="text-foreground text-base font-semibold">B2 · Slot 14</p>
        <p className="text-muted-foreground text-xs">Fri to Sun · 2 nights</p>
        <motion.span
          initial={reduce ? false : { scale: 0 }}
          animate={play ? { scale: 1 } : undefined}
          transition={{ type: 'spring', stiffness: 420, damping: 18, delay: reduce ? 0 : 0.7 }}
          className="bg-primary/10 text-brand-ink mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
        >
          <Check className="size-3" strokeWidth={3} /> Reserved
        </motion.span>
      </div>
    </motion.div>
  );
}

function VoucherScene({ play, reduce }: { play: boolean; reduce: boolean }) {
  return (
    <motion.div
      {...enter(play, reduce, 0.1, 20)}
      className="bg-primary-strong text-primary-foreground relative w-60 overflow-hidden rounded-2xl p-4 shadow-[0_20px_40px_-24px_hsl(var(--primary))]"
    >
      <Gift className="size-5" strokeWidth={1.75} />
      <p className="mt-3 text-2xl font-bold leading-none tracking-tight">10% off</p>
      <p className="mt-1 text-xs text-white/85">Your next stay at this place</p>
      {!reduce ? (
        <motion.span
          aria-hidden
          initial={{ x: '-120%' }}
          animate={play ? { x: '220%' } : undefined}
          transition={{ duration: 1.1, ease: 'easeInOut', delay: 0.6 }}
          className="absolute inset-y-0 left-0 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent"
        />
      ) : null}
    </motion.div>
  );
}
