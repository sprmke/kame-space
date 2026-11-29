import { useState, type ReactNode } from 'react';

import { Link } from 'react-router-dom';

import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';

import { DevelopmentCard } from '@/features/guest/marketing/developments/components/DevelopmentCard';
import { ParkingSlotCard } from '@/features/guest/marketing/developments/components/ParkingSlotCard';
import { resolveParkingSlotImage } from '@/features/guest/marketing/developments/lib/parkingSlotMedia';
import type { Development } from '@/features/guest/marketing/developments/types';
import { Reveal } from '@/features/guest/marketing/for-hosts/shared/Reveal';
import {
  V5Heading,
  V5_SECTION_Y,
} from '@/features/guest/marketing/for-hosts/v5/components/V5Heading';
import {
  homeV2Browse,
  homeV2EmptyRail,
  homeV2SeeAllHint,
  type HomeV2BrowseKey,
} from '@/features/guest/marketing/guest-home-v2/data/homeV2Content';
import type { ParkingListEntry } from '@/features/guest/marketing/parkings/lib/parkingListEntries';
import { PropertyCard } from '@/features/guest/marketing/properties/components/PropertyCard';
import type { PublicPropertyListItem } from '@/features/guest/marketing/properties/lib/propertiesQuery';
import { ListingLoadError } from '@/features/guest/marketing/shared/components/ListingLoadError';
import { MarketingImage } from '@/features/guest/marketing/shared/components/MarketingImage';
import { useHorizontalCarouselScroll } from '@/features/guest/marketing/shared/hooks/useHorizontalCarouselScroll';
import type { PublicPlaceGroup } from '@/features/guest/marketing/shared/hooks/usePublicPlaceGroups';

import { KameMascotImage } from '@/components/branding/KameMascotImage';
import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { cn } from '@/lib/utils';

export type HomeV2Feed<T> = {
  items: T[];
  total: number;
  isLoading: boolean;
  isError: boolean;
  isFetching: boolean;
  refetch: () => void;
};

type Props = {
  stays: HomeV2Feed<PublicPropertyListItem>;
  residences: HomeV2Feed<Development>;
  parking: HomeV2Feed<ParkingListEntry>;
  cities: PublicPlaceGroup<unknown>[];
};

const EASE = [0.22, 1, 0.36, 1] as const;
/** Compact photo-first cards (`variant="carousel"`), the same ones the location rows use. */
const CARD_W = 'w-[72%] shrink-0 snap-start sm:w-[236px] lg:w-[244px]';

/**
 * Pick a listing type from three photo panels (an accordion on desktop, a tile row on phone),
 * then browse its live listings in a rail that always ends in "See all".
 */
export function HomeV2Browse({ stays, residences, parking, cities }: Props) {
  const reduce = usePrefersReducedMotion();
  const [picked, setActive] = useState<HomeV2BrowseKey>('stays');

  const covers: Record<HomeV2BrowseKey, string | undefined> = {
    stays: stays.items[0]?.images[0],
    residences: residences.items[0]?.coverImage || residences.items[0]?.images[0],
    parking: parking.items[0] ? resolveParkingSlotImage(parking.items[0].slot) : undefined,
  };
  const totals: Record<HomeV2BrowseKey, HomeV2Feed<unknown>> = { stays, residences, parking };
  // A type with nothing listed is hidden once its feed settles, so the section never opens
  // on an empty panel. Still loading or errored types stay visible.
  const shown = homeV2Browse.types.filter((t) => {
    const feed = totals[t.key];
    return feed.isLoading || feed.isError || feed.total > 0;
  });
  const active: HomeV2BrowseKey = shown.some((t) => t.key === picked)
    ? picked
    : (shown[0]?.key ?? 'stays');

  return (
    <section aria-label={homeV2Browse.title} className={cn('public-shell', V5_SECTION_Y)}>
      <V5Heading title={homeV2Browse.title} lead={homeV2Browse.lead} />

      <Reveal delay={0.05} className="mt-7 lg:mt-10">
        <div
          role="group"
          aria-label="Listing type"
          className="grid gap-2 sm:gap-3 lg:flex lg:h-[22rem] lg:gap-4"
          style={{ gridTemplateColumns: `repeat(${Math.max(shown.length, 1)}, minmax(0, 1fr))` }}
        >
          {shown.map((type) => {
            const on = type.key === active;
            const feed = totals[type.key];
            const Icon = type.icon;
            return (
              <button
                key={type.key}
                type="button"
                aria-pressed={on}
                aria-controls="home-v2-rail"
                onClick={() => setActive(type.key)}
                style={{ flexGrow: on ? 2.3 : 1 }}
                className={cn(
                  'focus-visible:ring-ring group relative h-28 min-w-0 overflow-hidden rounded-2xl text-left outline-none ring-offset-2 transition-[flex-grow,box-shadow] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:ring-2 motion-reduce:transition-none sm:h-36 lg:h-full lg:basis-0 lg:rounded-[1.75rem]',
                  on
                    ? 'ring-primary shadow-[0_30px_60px_-34px_rgba(15,23,42,0.55)] ring-2 lg:ring-0'
                    : 'ring-0'
                )}
              >
                <MarketingImage
                  src={covers[type.key] ?? type.fallbackPhoto}
                  alt=""
                  fill
                  sizes="(min-width: 1024px) 640px, 33vw"
                  className={cn(
                    'object-cover transition-transform duration-[1200ms] ease-out motion-reduce:transition-none',
                    on ? 'scale-100' : 'scale-105 group-hover:scale-100'
                  )}
                />
                <span
                  aria-hidden
                  className={cn(
                    'absolute inset-0 bg-gradient-to-t transition-opacity duration-500',
                    on
                      ? 'from-black/75 via-black/25 to-transparent'
                      : 'from-black/80 via-black/45 to-black/10'
                  )}
                />
                <span className="absolute inset-x-0 bottom-0 flex flex-col p-3 text-white sm:p-4 lg:p-6">
                  <span className="hidden size-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25 backdrop-blur lg:flex">
                    <Icon className="size-5" strokeWidth={1.75} aria-hidden />
                  </span>
                  <span className="text-[15px] font-semibold leading-tight sm:text-lg lg:mt-3 lg:text-2xl">
                    {type.label}
                  </span>
                  <span className="text-xs tabular-nums text-white/85 sm:text-sm">
                    {feed.isLoading || feed.total < 3 ? '\u00a0' : `${feed.total} listed`}
                  </span>
                  <span
                    className={cn(
                      'hidden overflow-hidden text-[15px] leading-snug text-white/90 transition-[max-height,opacity,margin] duration-500 lg:block',
                      on ? 'mt-2 max-h-16 opacity-100' : 'max-h-0 opacity-0'
                    )}
                  >
                    {type.line}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </Reveal>

      <div
        id="home-v2-rail"
        role="region"
        aria-label={homeV2Browse.types.find((t) => t.key === active)?.label}
        className="mt-6 lg:mt-8"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={active}
            initial={reduce ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.35, ease: EASE }}
          >
            {active === 'stays' ? (
              <Rail type="stays" feed={stays}>
                {stays.items.map((stay, i) => (
                  <div key={stay.id} className={CARD_W} data-rail-card>
                    <PropertyCard property={stay} index={i} variant="carousel" />
                  </div>
                ))}
              </Rail>
            ) : null}
            {active === 'residences' ? (
              <Rail type="residences" feed={residences}>
                {residences.items.map((dev, i) => (
                  <div key={dev.id} className={CARD_W} data-rail-card>
                    <DevelopmentCard development={dev} index={i} variant="carousel" />
                  </div>
                ))}
              </Rail>
            ) : null}
            {active === 'parking' ? (
              <Rail type="parking" feed={parking}>
                {parking.items.map((entry, i) => (
                  <div key={entry.slot.id} className={CARD_W} data-rail-card>
                    <ParkingSlotCard
                      slot={entry.slot}
                      developmentSlug={entry.developmentSlug}
                      developmentName={entry.developmentName}
                      city={entry.city}
                      detailSlug={entry.detailSlug}
                      index={i}
                      variant="carousel"
                    />
                  </div>
                ))}
              </Rail>
            ) : null}

            {active === 'stays' && cities.length > 0 && stays.items.length > 0 ? (
              <nav aria-label="Stays by city" className="mt-6 flex flex-wrap gap-2">
                {cities.map((c) => (
                  <Link
                    key={c.locationSlug}
                    to={`/properties/in/${c.locationSlug}`}
                    className="public-chip border-border text-foreground hover:border-foreground/30 hover:bg-muted focus-visible:ring-ring inline-flex items-center rounded-full border font-medium outline-none transition-colors focus-visible:ring-2"
                  >
                    {c.place}
                    <span className="text-muted-foreground ml-1.5 tabular-nums">{c.total}</span>
                  </Link>
                ))}
              </nav>
            ) : null}
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}

function Rail<T>({
  type,
  feed,
  children,
}: {
  type: HomeV2BrowseKey;
  feed: HomeV2Feed<T>;
  children: ReactNode;
}) {
  const meta = homeV2Browse.types.find((t) => t.key === type)!;
  const reduce = usePrefersReducedMotion();
  const { scrollRef, canScrollLeft, canScrollRight, scrollByCards } = useHorizontalCarouselScroll(
    [feed.items.length, type],
    '[data-rail-card]'
  );

  if (feed.isError && feed.items.length === 0) {
    return <ListingLoadError noun={meta.noun} onRetry={feed.refetch} retrying={feed.isFetching} />;
  }

  return (
    <div>
      {canScrollLeft || canScrollRight ? (
        <div className="hidden justify-end gap-2 sm:flex">
          <ArrowButton
            label="Scroll back"
            disabled={!canScrollLeft}
            onClick={() => scrollByCards(-1, reduce ? 'auto' : 'smooth')}
          >
            <ChevronLeft className="size-4" aria-hidden />
          </ArrowButton>
          <ArrowButton
            label="Scroll forward"
            disabled={!canScrollRight}
            onClick={() => scrollByCards(1, reduce ? 'auto' : 'smooth')}
          >
            <ChevronRight className="size-4" aria-hidden />
          </ArrowButton>
        </div>
      ) : null}

      {!feed.isLoading && !feed.isError && feed.items.length === 0 ? (
        <p className="text-muted-foreground text-sm">{homeV2EmptyRail(meta.noun)}</p>
      ) : null}

      <div
        ref={scrollRef}
        aria-busy={feed.isLoading || undefined}
        className="scrollbar-hide -mx-4 mt-3 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:-mx-8 lg:scroll-px-8 lg:px-8"
      >
        {feed.isLoading ? <span className="sr-only">Loading {meta.noun}</span> : null}
        {feed.isLoading
          ? Array.from({ length: 4 }, (_, i) => (
              <div key={i} className={CARD_W} aria-hidden>
                <div className="bg-muted aspect-[4/3] animate-pulse rounded-xl sm:aspect-square" />
                <div className="bg-muted mt-2 h-4 w-3/4 animate-pulse rounded" />
                <div className="bg-muted mt-1.5 h-3.5 w-1/2 animate-pulse rounded" />
                <div className="bg-muted mt-1.5 h-3.5 w-1/3 animate-pulse rounded" />
              </div>
            ))
          : children}
        {!feed.isLoading ? (
          <SeeAllCard type={type} total={feed.total} shown={feed.items.length} />
        ) : null}
      </div>
    </div>
  );
}

/** Last card in every rail: a clear way into the full list, even when the rail is short. */
function SeeAllCard({
  type,
  total,
  shown,
}: {
  type: HomeV2BrowseKey;
  total: number;
  shown: number;
}) {
  const meta = homeV2Browse.types.find((t) => t.key === type)!;
  return (
    <Link
      to={meta.to}
      data-rail-card
      className={cn(
        CARD_W,
        'bg-primary-strong focus-visible:ring-ring group relative flex min-h-[15rem] flex-col justify-between overflow-hidden rounded-xl p-5 text-white outline-none focus-visible:ring-2 focus-visible:ring-offset-2'
      )}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute -right-16 -top-20 size-60 rounded-full border-[44px] border-white/5"
      />
      <span className="relative">
        <span className="block text-xl font-bold leading-tight tracking-[-0.02em]">
          {total > shown ? `See all ${total} ${meta.noun}` : `Browse all ${meta.noun}`}
        </span>
        <span className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-white">
          {homeV2SeeAllHint}
          <ArrowRight
            className="size-4 transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </span>
      </span>
      <span className="pointer-events-none relative -mb-5 ml-auto w-28" aria-hidden>
        <KameMascotImage
          pose="discover"
          lazy
          className="drop-shadow-[0_16px_26px_rgba(0,0,0,0.3)] transition-transform duration-500 group-hover:-translate-y-1"
        />
      </span>
    </Link>
  );
}

function ArrowButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="border-border text-foreground hover:bg-muted focus-visible:ring-ring flex size-11 items-center justify-center rounded-full border outline-none transition-colors focus-visible:ring-2 disabled:opacity-35"
    >
      {children}
    </button>
  );
}
