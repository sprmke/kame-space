import { motion } from 'framer-motion';
import { Star, Users, Bed, Bath, Building2, Award, Clock, Home, Shield } from 'lucide-react';

import {
  developmentDetailPath,
  type ResolvedPublicDevelopment,
} from '@/features/guest/marketing/developments/lib/resolvePublicDevelopment';
import { shouldShowPropertyFloors } from '@/features/guest/marketing/properties/lib/propertyOverviewStats';
import type { ResolvedPropertyHost } from '@/features/guest/marketing/properties/types/publicProperty';
import { ListingExpandableText } from '@/features/guest/marketing/shared/components/ListingExpandableText';
import {
  ListingFactPanel,
  type ListingFact,
} from '@/features/guest/marketing/shared/components/ListingFactPanel';
import {
  ListingHostCard,
  type ListingHostInfo,
} from '@/features/guest/marketing/shared/components/ListingHostCard';
import { ListingPlaceMeta } from '@/features/guest/marketing/shared/components/ListingPlaceMeta';
import { ListingRecommendedBadge } from '@/features/guest/marketing/shared/components/ListingRecommendedBadge';
import { buildPropertyPlacementLabels } from '@/features/guest/marketing/shared/lib/listingPlacement';

import type { ResolvedCancellationPolicyDisplay } from '@/features/dashboard/org/lib/cancellationPolicy';

interface PropertyOverviewProps {
  name: string;
  type: string;
  description: string | null;
  location: {
    address: string;
    city: string;
    state?: string | null;
    country: string;
  };
  stats: {
    bedrooms?: number | null;
    /** "1 queen bed · 1 sofa bed", shown under the bedroom count. */
    bedSummary?: string | null;
    bathrooms?: number | null;
    maxGuests?: number | null;
    floors?: number | null;
  };
  residenceName?: string | null;
  development?: ResolvedPublicDevelopment | null;
  tower?: string | null;
  unitNumber?: string | null;
  towerAndUnit?: string | null;
  checkInTime?: string;
  checkOutTime?: string;
  rating?: number | null;
  reviews?: number | null;
  isSuperhost?: boolean;
  /** Host-wide badge — shown on the host card. */
  verifiedBadge?: boolean;
  /** This listing's badge — shown next to the listing type. */
  recommendedBadge?: boolean;
  host?: ResolvedPropertyHost;
  selfCheckIn?: boolean;
  showMarketingFeatures?: boolean;
  cancellationPolicy?: ResolvedCancellationPolicyDisplay;
  onContactHost?: () => void;
}

const propertyTypeLabels: Record<string, string> = {
  APARTMENT: 'Apartment',
  CONDO: 'Condo',
  HOUSE: 'House',
  VILLA: 'Villa',
  RESORT: 'Resort',
  HOTEL: 'Hotel',
  OTHER: 'Property',
};

export function PropertyOverview({
  name,
  type,
  description,
  location,
  stats,
  residenceName = null,
  development = null,
  tower = null,
  unitNumber = null,
  towerAndUnit = null,
  checkInTime = '2:00 PM',
  checkOutTime = '11:00 AM',
  rating,
  reviews,
  isSuperhost = false,
  verifiedBadge = false,
  recommendedBadge = false,
  host,
  selfCheckIn = false,
  showMarketingFeatures = true,
  cancellationPolicy,
  onContactHost,
}: PropertyOverviewProps) {
  const locationString = [location.city, location.state, location.country]
    .filter(Boolean)
    .join(', ');

  const placementLabels = buildPropertyPlacementLabels({ tower, unitNumber, towerAndUnit });

  const showFloors = shouldShowPropertyFloors(type, residenceName);
  const floorCount = stats.floors ?? 1;

  const orgName = host?.organizationName?.trim() || 'Host';
  const hostAvatar = host?.organizationLogoUrl || host?.ownerAvatarUrl || null;

  const facts: ListingFact[] = [];
  if (stats.maxGuests) {
    facts.push({ id: 'guests', icon: Users, label: 'Guests', value: String(stats.maxGuests) });
  }
  if (stats.bedrooms) {
    facts.push({
      id: 'bedrooms',
      icon: Bed,
      label: stats.bedrooms === 1 ? 'Bedroom' : 'Bedrooms',
      value: String(stats.bedrooms),
      note: stats.bedSummary || null,
    });
  }
  if (stats.bathrooms) {
    facts.push({
      id: 'bathrooms',
      icon: Bath,
      label: stats.bathrooms === 1 ? 'Bathroom' : 'Bathrooms',
      value: String(stats.bathrooms),
    });
  }
  if (showFloors) {
    facts.push({
      id: 'floors',
      icon: Building2,
      label: floorCount === 1 ? 'Floor' : 'Floors',
      value: String(floorCount),
    });
  }
  facts.push(
    {
      id: 'check-in',
      icon: Clock,
      label: 'Check-in',
      value: checkInTime,
      note: selfCheckIn ? 'Self check-in' : null,
    },
    { id: 'check-out', icon: Clock, label: 'Check-out', value: checkOutTime }
  );
  if (cancellationPolicy?.showListingHighlight) {
    facts.push({
      id: 'cancellation',
      icon: Shield,
      label: 'Cancellation',
      value: cancellationPolicy.title,
    });
  }

  const hostSubtitle = showMarketingFeatures
    ? isSuperhost
      ? 'Superhost with excellent reviews'
      : 'Hosting for over a year'
    : null;

  const listingHost: ListingHostInfo | null = host
    ? {
        organizationName: orgName,
        organizationSlug: host.organizationSlug,
        ownerName: host.ownerName,
        ownerAvatarUrl: hostAvatar,
        organizationLogoUrl: host.organizationLogoUrl,
        isSuperhost,
        verifiedBadge,
      }
    : null;

  return (
    <div className="@container @xl:space-y-6 min-w-0 space-y-4">
      {/* Header */}
      <div className="min-w-0">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5"
        >
          <h1 className="text-foreground @xl:text-3xl @5xl:text-4xl min-w-0 break-words text-xl font-bold sm:text-2xl">
            {name}
          </h1>
          <span className="bg-primary/10 text-brand-ink @xl:px-3 @xl:py-1 @xl:text-sm inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium">
            <Home className="h-3.5 w-3.5" />
            {propertyTypeLabels[type] || type}
          </span>
          {isSuperhost ? (
            <span className="@xl:px-3 @xl:py-1 @xl:text-sm inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-400">
              <Award className="h-3.5 w-3.5" />
              Superhost
            </span>
          ) : null}
          {recommendedBadge ? <ListingRecommendedBadge size="md" /> : null}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="min-w-0 space-y-2"
        >
          {rating != null && reviews != null ? (
            <div className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-sm">
              <Star className="size-4 fill-amber-400 text-amber-400" />
              <span className="text-foreground font-semibold">{rating}</span>
              <span>·</span>
              <span className="underline">{reviews} reviews</span>
            </div>
          ) : null}

          <ListingPlaceMeta
            development={
              development
                ? { name: development.name, href: developmentDetailPath(development.slug) }
                : null
            }
            placementLabels={placementLabels}
            geoLocation={locationString || null}
            motionDelay={0}
          />
        </motion.div>
      </div>

      <ListingFactPanel facts={facts} motionDelay={0.15} />

      {listingHost ? (
        <ListingHostCard
          host={listingHost}
          subtitle={hostSubtitle}
          motionDelay={0.2}
          onContactHost={onContactHost}
        />
      ) : null}

      {/* Description */}
      {description && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
          className="space-y-4"
        >
          <h2 className="text-foreground @xl:text-xl text-lg font-semibold">About this place</h2>
          <ListingExpandableText text={description} maxLines={8} />
        </motion.div>
      )}
    </div>
  );
}
