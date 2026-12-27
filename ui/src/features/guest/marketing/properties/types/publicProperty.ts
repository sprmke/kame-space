import type { ResolvedPublicDevelopment } from '@/features/guest/marketing/developments/lib/resolvePublicDevelopment';

import type { ResolvedCancellationPolicyDisplay } from '@/features/dashboard/org/lib/cancellationPolicy';
import type { PropertyBed } from '@/features/dashboard/org/lib/propertyListingDetails';

export type PublicPropertyMedia = {
  id: string;
  url: string;
  type: 'image' | 'video';
  caption?: string;
  /** Host-written alt text; falls back to a generated description. */
  alt?: string;
  isPrimary?: boolean;
  order: number;
};

export type PublicPropertyPricing = {
  weekdayNightlyRate: number;
  weekendNightlyRate: number;
  securityDeposit: number | null;
  petFee: number | null;
  parkingRateGuest: number | null;
  currency: 'PHP';
};

export type PublicPropertyHost = {
  unitName: string;
  organizationName: string;
  organizationSlug: string;
  organizationLogoUrl: string | null;
  ownerName: string;
  ownerAvatarUrl: string | null;
  brandColor: string;
};

export type PublicPropertyDetailDto = {
  id: string;
  slug: string;
  name: string;
  type: string;
  status: 'ACTIVE';
  /** Host-facing lifecycle state. `paused` keeps the page but takes no bookings. */
  listingState?: 'pending_verification' | 'live' | 'paused' | 'suspended' | 'archived';
  acceptingBookings?: boolean;
  description: string | null;
  /** Host-written search-result title, or null to use the generated one. */
  seoTitle?: string | null;
  /** Host-written meta description, or null to use the generated one. */
  seoDescription?: string | null;
  locationLabel: string;
  address: string;
  city: string;
  province: string | null;
  country: string;
  zipCode: string | null;
  latitude: number | null;
  longitude: number | null;
  mapsUrl: string | null;
  placeId: string | null;
  residenceName: string | null;
  development?: ResolvedPublicDevelopment | null;
  towerAndUnit: string | null;
  tower: string | null;
  unitNumber: string | null;
  bedrooms: number;
  bathrooms: number;
  floors: number;
  /** Missing on responses from before beds existed. */
  beds?: PropertyBed[] | null;
  maxGuests: number;
  maxAdults: number;
  maxChildren: number;
  checkInTime: string;
  checkOutTime: string;
  selfCheckIn: boolean;
  amenities: string[];
  media: PublicPropertyMedia[];
  images: string[];
  pricing: PublicPropertyPricing;
  houseRules: Array<{
    id: string;
    text: string;
    type: 'info' | 'prohibited' | 'allowed';
  }>;
  cancellationPolicy: ResolvedCancellationPolicyDisplay;
  cancellationPolicyVersionId?: string | null;
  cancellationPolicyHash?: string;
  host: PublicPropertyHost;
  rating: number | null;
  reviewCount: number;
  guestReviews: PublicGuestReview[];
  reviewSummary?: PublicReviewSummary | null;
  isSuperhost?: boolean;
  /** Host-wide Recommended badge (org Tier 2). */
  verifiedBadge?: boolean;
  /** This listing's Recommended badge (listing Tier 2). */
  recommendedBadge?: boolean;
  updatedAt: string;
  /** Present once public-page-configs ships; optional for older responses. */
  sectionConfig?: PropertyLandingSectionConfig;
};

export type PropertyLandingSectionId =
  'gallery' | 'overview' | 'amenities' | 'location' | 'rules' | 'reviews';

export type PropertyLandingSectionConfig = {
  version: 1;
  sections: Array<{
    id: PropertyLandingSectionId;
    visible: boolean;
    order: number;
  }>;
};

export type PublicGuestReview = {
  id: string;
  author: string;
  date: string;
  rating: number;
  comment: string;
  feedbackTags: string[];
  media: Array<{ url: string; type: 'image' | 'video' }>;
  source?: 'kame' | 'facebook' | 'airbnb';
  createdAt?: string | null;
  responseText?: string | null;
};

export type PublicReviewSummary = {
  count: number;
  avgOverall: number | null;
  distribution: Record<'1' | '2' | '3' | '4' | '5', number>;
  categoryAvgs: Record<string, number | null>;
  categorySample: number;
};

export type PublicHouseRule = PublicPropertyDetailDto['houseRules'][number];

export type PublicPropertySource = 'api' | 'mock';

export type ResolvedPropertyHost = {
  unitName: string;
  organizationName: string;
  organizationSlug: string;
  ownerName: string;
  ownerAvatarUrl: string | null;
  organizationLogoUrl: string | null;
};

export type ResolvedPropertyDetail = {
  source: PublicPropertySource;
  brandColor?: string;
  slug: string;
  id: string;
  name: string;
  type: string;
  description: string | null;
  /** Host-written search-result title; empty means the generated title is used. */
  seoTitle?: string | null;
  /** Host-written meta description; empty means the generated description is used. */
  seoDescription?: string | null;
  /** False when the listing is paused or otherwise closed to new bookings. */
  acceptingBookings?: boolean;
  location: string;
  address: string;
  city: string;
  state: string | null;
  country: string;
  zipCode: string | null;
  latitude: number | null;
  longitude: number | null;
  placeId: string | null;
  mapsUrl: string | null;
  residenceName: string | null;
  tower: string | null;
  unitNumber: string | null;
  towerAndUnit: string | null;
  developmentSlug?: string | null;
  development?: ResolvedPublicDevelopment | null;
  floors: number;
  houseRules: PublicHouseRule[];
  cancellationPolicy: ResolvedCancellationPolicyDisplay;
  cancellationPolicyVersionId?: string | null;
  cancellationPolicyHash?: string;
  checkInTime: string;
  checkOutTime: string;
  selfCheckIn: boolean;
  bedrooms: number;
  bathrooms: number;
  /** "1 queen bed · 1 sofa bed", or '' when not set. */
  bedSummary: string;
  guests: number;
  maxAdults: number;
  maxChildren: number;
  amenities: string[];
  images: string[];
  media: PublicPropertyMedia[];
  rating?: number | null;
  reviews?: number | null;
  guestReviews?: PublicGuestReview[];
  reviewSummary?: PublicReviewSummary | null;
  isSuperhost?: boolean;
  /** Host-wide Recommended badge (org Tier 2). */
  verifiedBadge?: boolean;
  /** This listing's Recommended badge (listing Tier 2). */
  recommendedBadge?: boolean;
  host?: ResolvedPropertyHost;
  /** @deprecated Use host.organizationName — kept for mock marketing copy */
  hostName?: string;
  /** @deprecated Use host.ownerAvatarUrl */
  hostImage?: string | null;
  pricing: {
    baseRate: number;
    currency: string;
    cleaningFee: number | null;
    securityDeposit: number | null;
    parkingRate: number | null;
    petFee: number | null;
  };
  sectionConfig?: PropertyLandingSectionConfig;
};
