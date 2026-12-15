import { useMemo, useRef, useState } from 'react';

import { Navigate, useParams } from 'react-router-dom';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

import {
  PropertiesFilters,
  PropertiesHero,
  PropertiesMap,
  PropertiesToolbar,
  PropertyCard,
  PropertyListItem,
  type ViewMode,
} from '@/features/guest/marketing/properties/components';
import {
  usePrefetchPublicProperties,
  usePublicProperties,
} from '@/features/guest/marketing/properties/hooks/usePublicProperties';
import { placeLabelFromPropertyLocation } from '@/features/guest/marketing/properties/lib/groupPropertiesByLocation';
import {
  clearPropertyFilters,
  countActivePropertyFilters,
  EMPTY_PROPERTIES_FACETS,
  parsePropertiesQuery,
  toPropertyCard,
  writePropertiesQuery,
  type PropertiesListingQuery,
  type PropertiesSort,
} from '@/features/guest/marketing/properties/lib/propertiesQuery';
import { ListingFilteredEmpty } from '@/features/guest/marketing/shared/components/ListingFilteredEmpty';
import { ListingLoadError } from '@/features/guest/marketing/shared/components/ListingLoadError';
import {
  ListingMapToggle,
  ListingMobileMapStage,
  ListingMobileResultsBar,
} from '@/features/guest/marketing/shared/components/ListingMobileResults';
import { ListingResultsPagination } from '@/features/guest/marketing/shared/components/ListingResultsPagination';
import { useListingUrlQuery } from '@/features/guest/marketing/shared/hooks/useListingUrlQuery';
import { formatListingCount } from '@/features/guest/marketing/shared/lib/listingCountLabel';
import { buildPropertyFilterChips } from '@/features/guest/marketing/shared/lib/listingFilterChips';
import { useListingFiltersOpen } from '@/features/guest/marketing/shared/lib/listingFiltersOpen';
import { humanizeLocationSlug } from '@/features/guest/marketing/shared/lib/locationSlug';

import {
  ListingGridSkeleton,
  ListingMapSkeleton,
  ListingRowSkeleton,
} from '@/components/skeletons/ListingGridSkeleton';
import { usePageTitle } from '@/lib/pageTitle';
import { buildPageTitle, minNightlyRate, placeDescription, placeTitle } from '@/lib/seo/seoMeta';
import { usePageMeta } from '@/lib/seo/usePageMeta';

function parseViewMode(raw: string | null): ViewMode {
  if (raw === 'list' || raw === 'map') return raw;
  return 'grid';
}

export function PropertiesLocationPage() {
  const { location = '' } = useParams<{ location: string }>();
  const locationSlug = location.trim().toLowerCase();
  const reduceMotion = useReducedMotion();
  const [filtersOpen, setFiltersOpen] = useListingFiltersOpen();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const resultsRef = useRef<HTMLElement>(null);
  const {
    query: listingQuery,
    setFilters,
    patchQuery,
    goToPage,
    viewParam,
    setViewParam,
  } = useListingUrlQuery<PropertiesListingQuery>({
    parse: parsePropertiesQuery,
    write: writePropertiesQuery,
    scope: { locationSlug },
    unscope: { locationSlug: '' },
  });
  const prefetchPage = usePrefetchPublicProperties();
  const viewMode = parseViewMode(viewParam);
  const hasFilters = countActivePropertyFilters(listingQuery) > 0;

  const { data, isLoading, isError, isFetching, refetch } = usePublicProperties(
    listingQuery,
    Boolean(locationSlug)
  );

  const properties = useMemo(() => (data?.data ?? []).map(toPropertyCard), [data?.data]);
  const place =
    properties[0] != null
      ? placeLabelFromPropertyLocation(properties[0].location)
      : locationSlug
        ? locationSlug
            .split('-')
            .filter(Boolean)
            .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
            .join(' ')
        : null;
  const totalResults = data?.total ?? 0;
  const countLabel = formatListingCount(totalResults, 'home', 'homes');
  const appliedFilterCount = buildPropertyFilterChips(listingQuery).length;
  const setViewMode = (mode: ViewMode) => setViewParam(mode === 'grid' ? null : mode);
  const placeName = place ?? humanizeLocationSlug(locationSlug);
  usePageTitle(buildPageTitle(placeTitle('property', placeName)));
  usePageMeta({
    description: placeDescription({
      family: 'property',
      place: placeName,
      count: totalResults,
      priceFrom: minNightlyRate(properties),
    }),
    canonicalPath: `/properties/in/${locationSlug}`,
  });

  if (!locationSlug) {
    return <Navigate to="/properties" replace />;
  }

  // Unknown place (nothing listed there at all) → back to the index. With filters
  // applied, an empty result shows the filtered-empty state instead.
  if (!isLoading && !isError && totalResults === 0 && !hasFilters) {
    return <Navigate to="/properties" replace />;
  }

  return (
    <div className="bg-background min-h-screen">
      <PropertiesHero />

      <ListingMobileResultsBar
        countLabel={data ? countLabel : null}
        activeFilterCount={appliedFilterCount}
        onOpenFilters={() => setMobileFiltersOpen(true)}
      />

      <div className="flex min-w-0">
        <PropertiesFilters
          isOpen={filtersOpen}
          onClose={() => setFiltersOpen(false)}
          isMobile={false}
          value={listingQuery}
          onChange={setFilters}
          facets={data?.facets ?? EMPTY_PROPERTIES_FACETS}
        />

        <PropertiesFilters
          isOpen={mobileFiltersOpen}
          onClose={() => setMobileFiltersOpen(false)}
          isMobile={true}
          value={listingQuery}
          onChange={setFilters}
          facets={data?.facets ?? EMPTY_PROPERTIES_FACETS}
          sortBy={listingQuery.sort}
          onSortChange={(next) => patchQuery({ sort: next as PropertiesSort })}
        />

        <main
          ref={resultsRef}
          className="min-w-0 flex-1 scroll-mt-36 overflow-x-hidden lg:scroll-mt-16"
        >
          <PropertiesToolbar
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            sortBy={listingQuery.sort}
            onSortChange={(next) => patchQuery({ sort: next as PropertiesSort })}
            totalResults={totalResults}
            filtersOpen={filtersOpen}
            onToggleFilters={() => setFiltersOpen(!filtersOpen)}
          />

          <h1 className="text-foreground px-4 pt-4 text-lg font-semibold tracking-tight sm:px-6 sm:pt-5 sm:text-xl">
            Homes in {place}
          </h1>

          {isError ? (
            <ListingLoadError noun="homes" onRetry={() => void refetch()} retrying={isFetching} />
          ) : isLoading ? (
            <div className="min-w-0 p-4 sm:p-6">
              {viewMode === 'map' ? (
                <ListingMapSkeleton />
              ) : viewMode === 'list' ? (
                <ListingRowSkeleton maxWidthClassName="max-w-4xl" />
              ) : (
                <ListingGridSkeleton
                  columnsClassName="grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5"
                  imageAspectClassName="aspect-[4/3]"
                />
              )}
            </div>
          ) : properties.length === 0 ? (
            <ListingFilteredEmpty
              noun="homes"
              onClearFilters={() => setFilters(clearPropertyFilters(listingQuery))}
            />
          ) : (
            <AnimatePresence mode="wait">
              {viewMode === 'map' ? (
                <motion.div
                  key="map"
                  initial={reduceMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={reduceMotion ? undefined : { opacity: 0 }}
                  className="min-w-0 pt-4 lg:p-6"
                >
                  <ListingMobileMapStage
                    countLabel={countLabel}
                    loading={isFetching}
                    onShowList={() => setViewMode('grid')}
                  >
                    <PropertiesMap properties={properties} />
                  </ListingMobileMapStage>
                </motion.div>
              ) : (
                <motion.div
                  key={`${locationSlug}-${viewMode}-${listingQuery.page}`}
                  initial={reduceMotion ? false : { opacity: 0 }}
                  animate={{ opacity: isFetching ? 0.7 : 1 }}
                  exit={reduceMotion ? undefined : { opacity: 0 }}
                  className="min-w-0 space-y-6 p-4 sm:p-6"
                >
                  {viewMode === 'grid' ? (
                    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                      {properties.map((property, index) => (
                        <PropertyCard key={property.id} property={property} index={index} />
                      ))}
                    </div>
                  ) : (
                    <div className="mx-auto max-w-4xl space-y-4">
                      {properties.map((property, index) => (
                        <PropertyListItem key={property.id} property={property} index={index} />
                      ))}
                    </div>
                  )}
                  <ListingResultsPagination
                    onPrefetchPage={(page) => prefetchPage({ ...listingQuery, page })}
                    page={data?.page ?? listingQuery.page}
                    total={totalResults}
                    pageSize={data?.pageSize ?? listingQuery.pageSize}
                    disabled={isFetching}
                    onPageChange={goToPage}
                    scrollTargetRef={resultsRef}
                  />
                  <ListingMapToggle onShowMap={() => setViewMode('map')} />
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </main>
      </div>
    </div>
  );
}
