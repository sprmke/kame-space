import { Link } from 'react-router-dom';

import { motion } from 'framer-motion';
import { ArrowRight, Check, X } from 'lucide-react';

import {
  V5Heading,
  V5_SECTION_Y,
} from '@/features/guest/marketing/for-hosts/v5/components/V5Heading';
import {
  homeV2Closing,
  homeV2Compare,
} from '@/features/guest/marketing/guest-home-v2/data/homeV2Content';
import { MarketingBrandLogo } from '@/features/guest/marketing/shared/components/MarketingBrandLogo';

import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { PLATFORM_APP_NAME } from '@/lib/platformBranding';
import { cn } from '@/lib/utils';

const EASE = [0.22, 1, 0.36, 1] as const;
/** Topic | usual sites | Kame Space. Phone stacks each row into one card. */
const COLS = 'lg:grid lg:grid-cols-[13rem_minmax(0,1fr)_minmax(0,1.15fr)] lg:items-center';

/**
 * Plain side-by-side: what a guest handles alone on usual booking sites vs what comes with the
 * booking here. Rows rise in as they scroll into view and the Kame Space check springs in.
 */
export function HomeV2Compare() {
  const reduce = usePrefersReducedMotion();

  return (
    <section
      aria-label={homeV2Compare.title}
      className={cn('public-shell overflow-x-clip', V5_SECTION_Y)}
    >
      <V5Heading title={homeV2Compare.title} lead={homeV2Compare.lead} />

      <div className="relative mt-8 lg:mt-12">
        {/* Highlighted Kame Space column behind the third grid column (desktop). */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 hidden w-[calc((100%-13rem)*1.15/2.15)] lg:block"
        >
          <div className="bg-primary/[0.06] ring-primary/25 h-full rounded-[1.75rem] ring-1 dark:bg-white/[0.04]" />
        </div>

        <div className={cn(COLS, 'relative hidden lg:grid')}>
          <span />
          <p className="text-muted-foreground px-6 py-5 text-sm font-semibold">
            {homeV2Compare.elsewhereLabel}
          </p>
          <div className="flex items-center gap-2.5 px-6 py-5">
            <MarketingBrandLogo
              showWordmark={false}
              markClassName="size-7 rounded-lg md:size-7 md:rounded-lg"
            />
            <p className="text-foreground text-sm font-semibold">{PLATFORM_APP_NAME}</p>
          </div>
        </div>

        <ul className="relative flex flex-col gap-3 lg:gap-0">
          {homeV2Compare.rows.map((row, i) => {
            const Icon = row.icon;
            return (
              <motion.li
                key={row.topic}
                initial={reduce ? false : { opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-60px' }}
                transition={{ duration: 0.5, ease: EASE, delay: reduce ? 0 : (i % 3) * 0.06 }}
                className={cn(
                  COLS,
                  'bg-card ring-border/70 group rounded-2xl p-4 ring-1 lg:rounded-none lg:bg-transparent lg:p-0 lg:ring-0',
                  i > 0 && 'lg:border-border/60 lg:border-t'
                )}
              >
                <div className="flex items-center gap-3 lg:py-5 lg:pl-1">
                  <span className="bg-muted text-foreground group-hover:bg-primary/10 group-hover:text-primary-strong flex size-10 shrink-0 items-center justify-center rounded-xl transition-colors">
                    <Icon className="size-[18px]" strokeWidth={1.6} aria-hidden />
                  </span>
                  <p className="text-foreground text-[15px] font-semibold">{row.topic}</p>
                </div>

                <p className="text-muted-foreground mt-3 flex items-start gap-2.5 text-sm leading-snug lg:mt-0 lg:px-6 lg:text-[15px]">
                  <X
                    className="text-muted-foreground/70 mt-0.5 size-4 shrink-0"
                    strokeWidth={2.25}
                    aria-hidden
                  />
                  <span>
                    <span className="text-muted-foreground/80 block text-[11px] font-semibold lg:sr-only">
                      {homeV2Compare.elsewhereLabel}
                    </span>
                    {row.elsewhere}
                  </span>
                </p>

                <div className="mt-2 flex items-start gap-2.5 lg:mt-0 lg:px-6">
                  <motion.span
                    initial={reduce ? false : { scale: 0 }}
                    whileInView={{ scale: 1 }}
                    viewport={{ once: true, margin: '-60px' }}
                    transition={
                      reduce
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 420, damping: 18, delay: 0.25 }
                    }
                    className="bg-primary-strong text-primary-foreground mt-px flex size-5 shrink-0 items-center justify-center rounded-full"
                    aria-hidden
                  >
                    <Check className="size-3" strokeWidth={3} />
                  </motion.span>
                  <p className="text-foreground text-sm font-medium leading-snug lg:text-[15px]">
                    <span className="text-brand-ink block text-[11px] font-semibold lg:sr-only">
                      {PLATFORM_APP_NAME}
                    </span>
                    {row.here}
                  </p>
                </div>
              </motion.li>
            );
          })}
        </ul>
      </div>

      <p className="text-muted-foreground mt-5 text-center text-xs lg:mt-6">
        {homeV2Compare.footnote}
      </p>

      <div className="mt-6 flex justify-center lg:mt-8">
        <Link
          to="/properties"
          className="bg-primary-strong text-primary-foreground focus-visible:ring-ring group inline-flex h-12 items-center gap-3 rounded-full pl-6 pr-1.5 text-[15px] font-semibold outline-none transition-transform duration-300 focus-visible:ring-2 focus-visible:ring-offset-2 active:scale-[0.98]"
        >
          {homeV2Closing.primaryCta}
          <span className="flex size-9 items-center justify-center rounded-full bg-white/15 transition-transform duration-500 group-hover:translate-x-0.5">
            <ArrowRight className="size-4" aria-hidden />
          </span>
        </Link>
      </div>
    </section>
  );
}
