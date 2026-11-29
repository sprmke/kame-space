import { type ReactNode, useRef } from 'react';

import { motion, useInView } from 'framer-motion';
import {
  Car,
  Check,
  Copy,
  FileText,
  MapPin,
  MessageCircle,
  Phone,
  Ticket,
  Wifi,
} from 'lucide-react';

import { STEP_EASE } from '@/features/guest/marketing/guest-home/components/BookingStepScenes';
import {
  ArrowPillLink,
  SectionEyebrow,
} from '@/features/guest/marketing/guest-home/components/HomeSectionParts';
import type { PublicPropertyListItem } from '@/features/guest/marketing/properties/lib/propertiesQuery';
import { MarketingImage } from '@/features/guest/marketing/shared/components/MarketingImage';

import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { PLATFORM_APP_NAME } from '@/lib/platformBranding';
import { cn } from '@/lib/utils';

/** Condo living room shown when no live stay has loaded yet. */
const FALLBACK_CONDO_PHOTO =
  'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=600&q=80';

const ICON = { strokeWidth: 1.7, 'aria-hidden': true } as const;

/**
 * Why Kame Space: the guest features that come with a booking, each shown as a small piece of
 * the real product (trip page, parking slot, building forms, stay guide, voucher). Tiles fade
 * up once when the grid scrolls into view; reduced motion shows them as they are.
 */
export function WhyBookHere({ stay }: { stay?: PublicPropertyListItem }) {
  const reduce = usePrefersReducedMotion();
  const gridRef = useRef<HTMLUListElement>(null);
  const inView = useInView(gridRef, { once: true, margin: '-80px' });
  const play = reduce || inView;

  return (
    <section aria-labelledby="home-why" className="public-section-y">
      <div className="public-shell">
        <div className="max-w-2xl">
          <SectionEyebrow>Why {PLATFORM_APP_NAME}</SectionEyebrow>
          <h2
            id="home-why"
            className="public-section-title text-foreground mt-2 text-balance font-semibold"
          >
            Everything for your stay, in one place
          </h2>
          <p className="public-lead text-muted-foreground mt-3 max-w-xl text-pretty">
            Parking, building forms and check-in details come with the booking, so there is less to
            ask your host.
          </p>
        </div>

        <ul ref={gridRef} className="mt-8 grid gap-4 md:grid-cols-2 lg:mt-12 lg:grid-cols-3">
          <Tile
            index={0}
            play={play}
            reduce={reduce}
            className="md:col-span-2"
            title="Your whole trip on one page"
            body="Booking status, payments, arrival details and your host's contact, always in the same place."
          >
            <TripScene stay={stay} play={play} reduce={reduce} />
          </Tile>
          <Tile
            index={1}
            play={play}
            reduce={reduce}
            title="Parking by the night"
            body="Add a slot in the same building, or book one nearby."
          >
            <ParkingScene play={play} reduce={reduce} />
          </Tile>
          <Tile
            index={2}
            play={play}
            reduce={reduce}
            title="Building forms, handled"
            body="Your host prepares the forms the building needs from your booking details."
          >
            <FormsScene play={play} reduce={reduce} />
          </Tile>
          <Tile
            index={3}
            play={play}
            reduce={reduce}
            title="Stay guide on your phone"
            body="Wi-Fi, directions and house rules before you arrive. Nothing to install."
          >
            <GuideScene />
          </Tile>
          <Tile
            index={4}
            play={play}
            reduce={reduce}
            title="A reward for next time"
            body="Some hosts offer a chance to win a discount voucher for your next visit."
          >
            <VoucherScene play={play} reduce={reduce} />
          </Tile>
        </ul>

        <div className="mt-10 flex justify-center lg:mt-12">
          <ArrowPillLink to="/properties" className="w-full sm:w-auto sm:min-w-48">
            Find a stay
          </ArrowPillLink>
        </div>
      </div>
    </section>
  );
}

function Tile({
  index,
  play,
  reduce,
  title,
  body,
  className,
  children,
}: {
  index: number;
  play: boolean;
  reduce: boolean;
  title: string;
  body: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <motion.li
      initial={reduce ? false : { opacity: 0, y: 24 }}
      animate={play ? { opacity: 1, y: 0 } : undefined}
      transition={{ duration: 0.6, ease: STEP_EASE, delay: reduce ? 0 : index * 0.08 }}
      className={cn(
        'bg-card ring-border/70 flex flex-col rounded-[1.75rem] p-2 ring-1',
        'shadow-[0_30px_60px_-44px_rgba(15,23,42,0.4)] dark:shadow-[0_30px_60px_-44px_rgba(0,0,0,0.8)]',
        className
      )}
    >
      <div
        aria-hidden
        className="bg-muted/60 relative flex min-h-48 flex-1 items-center justify-center overflow-hidden rounded-[1.25rem] px-5 py-6 lg:min-h-56"
      >
        {children}
      </div>
      <div className="px-4 pb-4 pt-4 lg:px-5 lg:pb-5">
        <h3 className="text-foreground text-lg font-semibold leading-snug">{title}</h3>
        <p className="text-muted-foreground mt-1 text-pretty text-[15px] leading-relaxed">{body}</p>
      </div>
    </motion.li>
  );
}

/** Pops a small check in after `delay` seconds once the grid is in view. */
function CheckDot({ play, reduce, delay }: { play: boolean; reduce: boolean; delay: number }) {
  return (
    <motion.span
      initial={reduce ? false : { scale: 0, opacity: 0 }}
      animate={play ? { scale: 1, opacity: 1 } : undefined}
      transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 460, damping: 22, delay }}
      className="bg-primary-strong text-primary-foreground flex size-5 shrink-0 items-center justify-center rounded-full"
    >
      <Check className="size-3" strokeWidth={3} />
    </motion.span>
  );
}

const SURFACE = 'bg-card ring-border/70 rounded-2xl ring-1 shadow-sm';

function TripScene({
  stay,
  play,
  reduce,
}: {
  stay?: PublicPropertyListItem;
  play: boolean;
  reduce: boolean;
}) {
  const name = stay?.name ?? 'City view condo';
  const photo = stay?.images[0] ?? FALLBACK_CONDO_PHOTO;
  const facts = [
    { label: 'Payment', value: 'Paid' },
    { label: 'Deposit', value: 'Held' },
    { label: 'Check-in', value: '2 PM' },
  ];

  return (
    <div className={cn(SURFACE, 'w-full max-w-lg p-4 sm:p-5')}>
      <div className="flex items-center gap-3">
        <div className="bg-muted relative size-12 shrink-0 overflow-hidden rounded-xl">
          <MarketingImage src={photo} alt="" fill sizes="48px" className="object-cover" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-foreground truncate text-[15px] font-semibold">{name}</p>
          <p className="text-muted-foreground truncate text-xs">Example trip · Fri to Sun</p>
        </div>
        <span className="bg-primary-strong text-primary-foreground hidden shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold sm:inline-flex">
          Ready for check-in
        </span>
      </div>

      <div className="mt-4 flex gap-1.5">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className="bg-muted h-1.5 flex-1 overflow-hidden rounded-full">
            <motion.span
              initial={reduce ? false : { scaleX: 0 }}
              animate={play && i < 4 ? { scaleX: 1 } : undefined}
              transition={{ duration: 0.5, ease: STEP_EASE, delay: reduce ? 0 : 0.3 + i * 0.12 }}
              className="bg-primary block h-full origin-left"
            />
          </span>
        ))}
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-2">
        {facts.map((f) => (
          <div key={f.label} className="bg-muted/70 rounded-xl px-3 py-2">
            <dt className="text-muted-foreground text-[11px]">{f.label}</dt>
            <dd className="text-foreground truncate text-[13px] font-semibold">{f.value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 flex gap-2">
        <span className="border-border text-foreground flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full border text-[13px] font-semibold">
          <MessageCircle className="size-4" {...ICON} />
          Message host
        </span>
        <span className="border-border text-foreground flex size-9 items-center justify-center rounded-full border">
          <Phone className="size-4" {...ICON} />
        </span>
      </div>
    </div>
  );
}

function ParkingScene({ play, reduce }: { play: boolean; reduce: boolean }) {
  return (
    <div className="flex w-full max-w-[15rem] flex-col items-center gap-3">
      <div className="grid w-full grid-cols-3 gap-0">
        {['113', '114', '115'].map((slot) => {
          const mine = slot === '114';
          return (
            <div
              key={slot}
              className={cn(
                'border-foreground/15 flex h-24 flex-col items-center justify-between border-x border-t border-dashed pb-2 pt-2',
                mine && 'bg-primary/10'
              )}
            >
              <span className="text-muted-foreground text-[11px] font-semibold tabular-nums">
                {slot}
              </span>
              {mine ? (
                <motion.span
                  initial={reduce ? false : { y: 28, opacity: 0 }}
                  animate={play ? { y: 0, opacity: 1 } : undefined}
                  transition={{ duration: 0.7, ease: STEP_EASE, delay: reduce ? 0 : 0.5 }}
                  className="bg-primary-strong text-primary-foreground flex size-10 items-center justify-center rounded-xl"
                >
                  <Car className="size-5" {...ICON} />
                </motion.span>
              ) : null}
            </div>
          );
        })}
      </div>
      <span className={cn(SURFACE, 'flex items-center gap-2 px-3 py-1.5 text-xs font-semibold')}>
        <CheckDot play={play} reduce={reduce} delay={1} />
        Slot 114 reserved · Fri to Sun
      </span>
    </div>
  );
}

function FormsScene({ play, reduce }: { play: boolean; reduce: boolean }) {
  const forms = ['Guest access form', 'Pet form'];
  return (
    <div className="flex w-full max-w-[16rem] flex-col gap-2">
      {forms.map((form, i) => (
        <div key={form} className={cn(SURFACE, 'flex items-center gap-3 px-3 py-3')}>
          <span className="bg-muted text-foreground flex size-9 shrink-0 items-center justify-center rounded-xl">
            <FileText className="size-4" {...ICON} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-foreground truncate text-[13px] font-semibold">{form}</p>
            <p className="text-brand-ink text-[11px] font-semibold">Approved</p>
          </div>
          <CheckDot play={play} reduce={reduce} delay={0.6 + i * 0.25} />
        </div>
      ))}
    </div>
  );
}

function GuideScene() {
  return (
    <div className="flex w-full max-w-[16rem] flex-col gap-2">
      <div className={cn(SURFACE, 'px-4 py-3')}>
        <div className="flex items-center gap-2">
          <Wifi className="text-brand-ink size-4" {...ICON} />
          <p className="text-foreground text-[13px] font-semibold">Wi-Fi</p>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-muted-foreground text-[11px]">Network</p>
            <p className="text-foreground truncate font-mono text-xs">Unit12B_5G</p>
          </div>
          <span className="bg-muted text-muted-foreground flex size-7 items-center justify-center rounded-lg">
            <Copy className="size-3.5" {...ICON} />
          </span>
        </div>
      </div>
      <div className={cn(SURFACE, 'flex items-center gap-2 px-4 py-3')}>
        <MapPin className="text-brand-ink size-4" {...ICON} />
        <p className="text-foreground text-[13px] font-semibold">Directions to the unit</p>
      </div>
    </div>
  );
}

function VoucherScene({ play, reduce }: { play: boolean; reduce: boolean }) {
  return (
    <motion.div
      initial={reduce ? false : { rotate: 0, scale: 0.94 }}
      animate={play ? { rotate: -4, scale: 1 } : undefined}
      transition={
        reduce ? { duration: 0 } : { type: 'spring', stiffness: 220, damping: 16, delay: 0.5 }
      }
      className="bg-primary-strong text-primary-foreground relative flex w-full max-w-[15rem] overflow-hidden rounded-2xl shadow-[0_20px_40px_-24px_rgba(15,23,42,0.6)]"
    >
      <div className="flex-1 px-4 py-4">
        <p className="text-[11px] font-semibold text-white/80">Next-stay voucher</p>
        <p className="mt-0.5 text-3xl font-bold tracking-tight">10% off</p>
        <p className="mt-1 text-[11px] text-white/80">Same property</p>
      </div>
      <div className="relative flex w-14 items-center justify-center border-l border-dashed border-white/40">
        <Ticket className="size-5" {...ICON} />
      </div>
    </motion.div>
  );
}
