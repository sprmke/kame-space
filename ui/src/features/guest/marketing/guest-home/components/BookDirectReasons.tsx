import { type ReactNode, useRef } from 'react';

import { motion, useInView } from 'framer-motion';
import { BadgeCheck, Moon, Percent } from 'lucide-react';

import { STEP_EASE } from '@/features/guest/marketing/guest-home/components/BookingStepScenes';

import type { KameMascotPose } from '@/components/branding/kameMascotAssets';
import { KameMascotImage } from '@/components/branding/KameMascotImage';
import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { cn } from '@/lib/utils';

type Badge = { icon: typeof Percent; label: string };

/**
 * Three reasons to book direct. Wording stays inside the approved guest claims in
 * `docs/product-positioning.md`: "may" pay less (never "always cheaper"), hosts and listings are
 * checked (never "scam-free"), and only some stays have the AI assistant.
 */
const REASONS: { title: string; body: string; pose: KameMascotPose; badge: Badge }[] = [
  {
    title: 'You may pay less',
    body: "Hosts here don't lose a cut of each booking to us, so they have room to give you a better price.",
    pose: 'finance-ledger',
    badge: { icon: Percent, label: 'Direct rate' },
  },
  {
    title: 'Real hosts, checked listings',
    body: "We check each host's ID and every listing before it goes live. Look for the Recommended badge for extra checks.",
    pose: 'success-toast',
    badge: { icon: BadgeCheck, label: 'Recommended' },
  },
  {
    title: 'Answers, even at 2 AM',
    body: 'Some stays have an AI assistant that replies right away. If you need a person, ask for the host.',
    pose: 'phone',
    badge: { icon: Moon, label: 'Check-in is at 2 PM' },
  },
];

/**
 * Why book direct: three cards, each led by a Kame pose and one badge that names the point.
 * The badge pops in once the row scrolls into view; reduced motion shows it in place and the
 * mascot does not float. Desktop: three across. Tablet: picture beside the text. Phone: stacked.
 */
export function BookDirectReasons() {
  const reduce = usePrefersReducedMotion();
  const listRef = useRef<HTMLUListElement>(null);
  const inView = useInView(listRef, { once: true, margin: '-80px' });
  const play = reduce || inView;

  return (
    <section aria-labelledby="home-direct" className="public-section-y bg-[hsl(var(--band))]">
      <div className="public-shell">
        <h2
          id="home-direct"
          className="public-section-title text-foreground max-w-2xl text-balance font-semibold"
        >
          Why book direct
        </h2>

        <ul ref={listRef} className="mt-8 grid gap-4 lg:mt-12 lg:grid-cols-3">
          {REASONS.map((reason, i) => (
            <Card key={reason.title} index={i} play={play} reduce={reduce} {...reason}>
              <MascotScene
                pose={reason.pose}
                badge={reason.badge}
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
        className="bg-primary/[0.07] relative flex h-60 items-end justify-center overflow-hidden rounded-[1.25rem] lg:h-64"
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

/** Kame in a soft spotlight, with the card's badge popping in over its shoulder. */
function MascotScene({
  pose,
  badge,
  index,
  play,
  reduce,
}: {
  pose: KameMascotPose;
  badge: Badge;
  index: number;
  play: boolean;
  reduce: boolean;
}) {
  const Icon = badge.icon;
  return (
    <>
      <span className="bg-background/70 absolute bottom-[-30%] left-1/2 size-64 -translate-x-1/2 rounded-full lg:size-72" />
      <div className={cn('relative mb-2 w-40 lg:w-44', !reduce && 'motion-safe:animate-float')}>
        <KameMascotImage
          pose={pose}
          lazy
          className="drop-shadow-[0_16px_22px_rgba(15,23,42,0.18)]"
        />
      </div>
      <motion.span
        initial={reduce ? false : { scale: 0.5, opacity: 0, rotate: -12 }}
        animate={play ? { scale: 1, opacity: 1, rotate: -4 } : undefined}
        transition={
          reduce
            ? { duration: 0 }
            : { type: 'spring', stiffness: 380, damping: 16, delay: 0.5 + index * 0.15 }
        }
        className="bg-primary-strong text-primary-foreground absolute right-5 top-6 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold shadow-[0_12px_24px_-12px_rgba(15,23,42,0.6)] lg:right-6"
      >
        <Icon className="size-4" strokeWidth={2} />
        {badge.label}
      </motion.span>
    </>
  );
}
