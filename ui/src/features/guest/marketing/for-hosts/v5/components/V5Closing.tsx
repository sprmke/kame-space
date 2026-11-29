import { Link } from 'react-router-dom';

import { motion } from 'framer-motion';
import { ArrowRight, Check } from 'lucide-react';

import { Reveal } from '@/features/guest/marketing/for-hosts/shared/Reveal';
import { V5_SECTION_Y } from '@/features/guest/marketing/for-hosts/v5/components/V5Heading';
import {
  V5_PRICING_CTA,
  V5_SIGNUP_CTA,
  v5Closing,
} from '@/features/guest/marketing/for-hosts/v5/data/hostLandingV5';

import { KameMascotImage } from '@/components/branding/KameMascotImage';
import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { captureAppEvent } from '@/lib/posthog/capture';
import { cn } from '@/lib/utils';

/**
 * Closing band, laid out like the guest home's closing band (`StayBand`), with the old host-band Kame pose
 * and padding trimmed so the two-line title still gives the same panel height: a solid brand panel with
 * the two-line title, one line, three facts in a row and two actions on the left, and Kame standing on the bottom
 * edge on the right. Kame rises in once as the band scrolls into view.
 */
export function V5Closing() {
  const reduceMotion = usePrefersReducedMotion();

  return (
    <section className={cn('public-shell', V5_SECTION_Y)}>
      <Reveal className="bg-primary-strong text-primary-foreground relative overflow-hidden rounded-3xl shadow-[0_28px_70px_-40px_hsl(var(--primary))] lg:rounded-[1.75rem]">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-28 size-[22rem] rounded-full border-[56px] border-white/5 sm:size-[26rem] sm:border-[64px]"
        />
        <div
          aria-hidden
          className="bg-primary/20 pointer-events-none absolute -bottom-40 left-1/4 size-[18rem] rounded-full blur-3xl"
        />

        {/* The band, not Kame, decides when Kame rises: Kame starts lowered and partly clipped
            by the band's edge, so its own visibility is not a reliable trigger. */}
        <motion.div
          initial={reduceMotion ? false : 'lowered'}
          whileInView="risen"
          viewport={{ once: true, amount: 0.3 }}
          className="relative flex min-h-[17rem] flex-col sm:min-h-[18.5rem] md:block md:min-h-[20rem] lg:min-h-[21.5rem]"
        >
          <div className="relative z-10 px-6 pb-5 pt-8 sm:px-8 sm:pb-6 sm:pt-10 md:max-w-[calc(100%-15rem)] md:pb-10 md:pt-12 lg:max-w-[calc(100%-18rem)] lg:px-12 lg:pb-12 lg:pt-14 xl:max-w-[calc(100%-20rem)]">
            <h2 className="whitespace-pre-line text-2xl font-bold leading-[1.1] tracking-tight max-[374px]:text-[1.375rem] sm:text-3xl md:text-[1.85rem] lg:text-[2.15rem]">
              {v5Closing.title}
            </h2>
            <p className="text-primary-foreground mt-3 max-w-xl text-pretty text-base leading-relaxed sm:text-lg">
              {v5Closing.lead}
            </p>
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-white sm:text-[15px]">
              {v5Closing.facts.map((fact) => (
                <li key={fact} className="flex items-center gap-1.5">
                  <Check className="size-4 shrink-0 text-white" aria-hidden />
                  {fact}
                </li>
              ))}
            </ul>
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <Link
                to={V5_SIGNUP_CTA.to}
                onClick={() => captureAppEvent('for_hosts_cta_clicked', { cta: 'create_account' })}
                className="public-cta text-primary-strong group inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-semibold outline-none transition-colors hover:bg-white/90 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-transparent"
              >
                {V5_SIGNUP_CTA.label}
                <ArrowRight
                  className="size-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </Link>
              <Link
                to={V5_PRICING_CTA.to}
                onClick={() => captureAppEvent('for_hosts_cta_clicked', { cta: 'view_pricing' })}
                className="public-cta inline-flex min-h-11 items-center justify-center rounded-full border border-white/40 px-6 text-sm font-semibold text-white outline-none transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white"
              >
                {V5_PRICING_CTA.label}
              </Link>
            </div>
          </div>

          <motion.div
            aria-hidden
            variants={{ lowered: { y: 90, opacity: 0 }, risen: { y: 0, opacity: 1 } }}
            transition={{ type: 'spring', stiffness: 110, damping: 15, delay: 0.25 }}
            className="pointer-events-none relative mx-auto w-56 shrink-0 sm:w-64 md:absolute md:bottom-0 md:right-1 md:mx-0 md:w-64 lg:right-3 lg:w-80 xl:right-5 xl:w-[22rem]"
          >
            <div className="motion-safe:animate-float relative -mb-10 sm:-mb-11 md:-mb-12 lg:-mb-[3.25rem]">
              <KameMascotImage
                pose="public-pages"
                className="drop-shadow-[0_18px_30px_rgba(0,0,0,0.28)]"
              />
            </div>
          </motion.div>
        </motion.div>
      </Reveal>
    </section>
  );
}
