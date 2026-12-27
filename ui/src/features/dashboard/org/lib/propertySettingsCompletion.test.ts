import { describe, expect, it } from 'vitest';

import type { AppSettingsFormValues } from '@/features/dashboard/bookings/hooks/useAppSettings';
import { buildCancellationPreset } from '@/features/dashboard/org/lib/cancellationPolicy';
import { DEFAULT_PROPERTY_AUTOMATION_TOGGLES } from '@/features/dashboard/org/lib/propertyEmailAutomation';
import {
  computePropertySettingsCompletion,
  MIN_PROPERTY_AMENITIES,
  MIN_PROPERTY_PHOTOS,
} from '@/features/dashboard/org/lib/propertySettingsCompletion';
import type { PropertyProfileDraft } from '@/features/dashboard/org/lib/propertySettingsForm';

function baseProfile(overrides: Partial<PropertyProfileDraft> = {}): PropertyProfileDraft {
  return {
    name: 'Sunset Unit',
    type: 'Condominium',
    status: 'ACTIVE',
    description: '',
    contactName: 'Ada Lovelace',
    contactRole: 'unit_owner',
    contactPhone: '+639171234567',
    contactEmail: 'ada@example.com',
    tower: 'Monaco',
    unitNumber: '2604',
    residenceName: 'Azure North Residences',
    address: '123 Example St',
    city: 'Muntinlupa',
    province: 'Metro Manila',
    country: 'Philippines',
    zipCode: '1781',
    latitude: 14.4,
    longitude: 121.0,
    mapsUrl: '',
    placeId: '',
    bedrooms: 1,
    bathrooms: 1,
    maxAdults: 2,
    maxChildren: 0,
    maxGuests: 2,
    unitTypeId: 'studio',
    floors: 26,
    checkInTime: '15:00',
    checkOutTime: '11:00',
    cleaningBufferMinutes: 60,
    selfCheckIn: false,
    media: [],
    enabledAmenities: [],
    customAmenities: [],
    enabledHouseRules: [],
    customHouseRules: [],
    cancellationPolicy: buildCancellationPreset('moderate'),
    allowPets: false,
    allowParking: true,
    allowSurpriseDecor: false,
    preferredOwnerParkingId: '',
    complimentaryOwnerParking: false,
    seoTitle: '',
    seoDescription: '',
    ...overrides,
  };
}

function baseOperational(overrides: Partial<AppSettingsFormValues> = {}): AppSettingsFormValues {
  return {
    emailTo: '',
    emailReplyTo: 'team@example.com',
    sdRefundCronEmailLeadHours: 2,
    sdRefundCronMaxCheckoutAgeDays: 30,
    defaultParkingRateGuest: 0,
    automationToggles: { ...DEFAULT_PROPERTY_AUTOMATION_TOGGLES },
    paymentMethods: [],
    paymentProvider: '',
    gcashName: '',
    gcashNumber: '',
    gafUnitOwner: '',
    gafTowerAndUnitNumber: '',
    gafGuestsOnsiteContactPerson: '',
    gafOwnerContactNumber: '',
    brandColor: '',
    facebookPageUrl: '',
    airbnbUrl: '',
    instagramUrl: '',
    tiktokUrl: '',
    externalReviews: [],
    vouchersEnabled: false,
    voucherPrizes: [],
    voucherRevealStyle: 'reel',
    documentRequirementsOverride: null,
    ...overrides,
  };
}

function completionFor(operational: AppSettingsFormValues) {
  return computePropertySettingsCompletion({
    profile: baseProfile(),
    operational,
    appSettings: null,
    orgSocialLinks: null,
  });
}

describe('computePropertySettingsCompletion', () => {
  it('is a function', () => {
    expect(typeof computePropertySettingsCompletion).toBe('function');
  });
});

describe('email automations validation', () => {
  it('requires a Team email', () => {
    const result = completionFor(baseOperational({ emailReplyTo: '' }));
    expect(result.fieldErrors['email-reply-to']).toBe('Enter team email');
  });

  it('does not validate a Building admin email', () => {
    const result = completionFor(baseOperational({ emailTo: '' }));
    expect(result.fieldErrors).not.toHaveProperty('building-admin-email');
    expect(result.fieldErrors).not.toHaveProperty('parking-owner-emails');
    expect(result.fieldErrors).not.toHaveProperty('email-reply-to');
  });

  it('never reports the retired Parking owners field', () => {
    const result = completionFor(baseOperational({ emailReplyTo: '' }));
    expect(result.fieldErrors).not.toHaveProperty('parking-owner-emails');
  });
});

describe('location validation', () => {
  function locationCompletion(overrides: Partial<PropertyProfileDraft>) {
    return computePropertySettingsCompletion({
      profile: baseProfile(overrides),
      operational: baseOperational(),
      appSettings: null,
      orgSocialLinks: null,
    });
  }

  it('does not require a map pin when the address is set', () => {
    const result = locationCompletion({ latitude: null, longitude: null, mapsUrl: '' });
    expect(result.fieldErrors).not.toHaveProperty('property-location-map');
    expect(result.issueSectionIds).not.toContain('location');
  });

  it('still requires a street address', () => {
    const result = locationCompletion({ address: '' });
    expect(result.fieldErrors['property-address']).toBe('Enter the street address');
    expect(result.issueSectionIds).toContain('location');
  });
});

describe('unit type catalog validation', () => {
  const azureCatalog = [
    { id: 'studio', label: 'Studio', bedrooms: 1, bathrooms: 1, maxAdults: 4, maxChildren: 1 },
    { id: '1br', label: '1 bedroom', bedrooms: 1, bathrooms: 1, maxAdults: 6, maxChildren: 2 },
  ];

  function unitTypeCompletion(overrides: Partial<PropertyProfileDraft>) {
    return computePropertySettingsCompletion({
      profile: baseProfile(overrides),
      operational: baseOperational(),
      appSettings: null,
      orgSocialLinks: null,
      unitTypes: azureCatalog,
    });
  }

  it('accepts a unit type from the residence catalog', () => {
    const result = unitTypeCompletion({ unitTypeId: 'studio' });
    expect(result.fieldErrors).not.toHaveProperty('property-unit-type');
    expect(result.issueSectionIds).not.toContain('details');
  });

  it('rejects a stale non-empty unit type outside the residence catalog', () => {
    const result = unitTypeCompletion({ unitTypeId: 'standard' });
    expect(result.fieldErrors['property-unit-type']).toBe('Select a unit type for this residence');
    expect(result.issueSectionIds).toContain('details');
  });

  it('still requires a non-empty unit type', () => {
    const result = unitTypeCompletion({ unitTypeId: '' });
    expect(result.fieldErrors['property-unit-type']).toBe('Select a unit type');
  });
});

describe('MIN_PROPERTY_PHOTOS', () => {
  it('is defined', () => {
    expect(MIN_PROPERTY_PHOTOS).toBeDefined();
  });
});

describe('MIN_PROPERTY_AMENITIES', () => {
  it('is defined', () => {
    expect(MIN_PROPERTY_AMENITIES).toBeDefined();
  });
});
