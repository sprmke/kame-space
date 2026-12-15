import { describe, expect, it } from 'vitest';

import type { AppSettingsFormValues } from '@/features/dashboard/bookings/hooks/useAppSettings';
import { buildCancellationPreset } from '@/features/dashboard/org/lib/cancellationPolicy';
import { DEFAULT_PROPERTY_AUTOMATION_TOGGLES } from '@/features/dashboard/org/lib/propertyEmailAutomation';
import type { PropertySettingsCompletionResult } from '@/features/dashboard/org/lib/propertySettingsCompletion';
import type { PropertyProfileDraft } from '@/features/dashboard/org/lib/propertySettingsForm';
import {
  propertySettingsSectionDirty,
  planPropertySettingsSave,
  buildProfilePatchForSections,
  buildAppSettingsPatchForSections,
  applySavedProfileSections,
  applySavedOperationalSections,
} from '@/features/dashboard/org/lib/propertySettingsSave';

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

function emptyCompletion(): PropertySettingsCompletionResult {
  return {
    fieldErrors: {},
    sectionMessages: {},
    issueSectionIds: [],
    firstIssueSectionId: null,
    firstErrorMessage: null,
    isComplete: true,
  };
}

function baseOperational(): AppSettingsFormValues {
  return {
    emailTo: '',
    emailReplyTo: '',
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
  };
}

describe('propertySettingsSectionDirty', () => {
  it('marks basic dirty when only description changes', () => {
    const baseline = baseProfile();
    const draft = baseProfile({ description: 'Updated listing copy' });
    expect(propertySettingsSectionDirty('basic', draft, baseline, null, null, '')).toBe(true);
  });

  it('marks search dirty when only seoTitle changes', () => {
    const baseline = baseProfile();
    const draft = baseProfile({ seoTitle: 'Custom listing title' });
    expect(propertySettingsSectionDirty('search', draft, baseline, null, null, '')).toBe(true);
    expect(propertySettingsSectionDirty('basic', draft, baseline, null, null, '')).toBe(false);
  });
});

describe('planPropertySettingsSave', () => {
  it('enables save when only description is dirty', () => {
    const baseline = baseProfile();
    const draft = baseProfile({ description: 'Updated listing copy' });
    const operational = baseOperational();

    const plan = planPropertySettingsSave({
      profileDraft: draft,
      profileBaseline: baseline,
      operationalDraft: operational,
      operationalBaseline: operational,
      completion: emptyCompletion(),
      inheritedBrandColor: '',
    });

    expect(plan.hasSavableWork).toBe(true);
    expect(plan.profileSections).toContain('basic');
    expect(plan.blockedSections).toEqual([]);
  });

  it('enables save when only search preview is dirty', () => {
    const baseline = baseProfile();
    const draft = baseProfile({ seoDescription: 'Custom meta description for search.' });
    const operational = baseOperational();

    const plan = planPropertySettingsSave({
      profileDraft: draft,
      profileBaseline: baseline,
      operationalDraft: operational,
      operationalBaseline: operational,
      completion: emptyCompletion(),
      inheritedBrandColor: '',
    });

    expect(plan.hasSavableWork).toBe(true);
    expect(plan.profileSections).toContain('search');
    expect(plan.profileSections).not.toContain('basic');
    expect(plan.blockedSections).toEqual([]);
  });

  it('enables save when only self-check-in is dirty', () => {
    const baseline = baseProfile();
    const draft = baseProfile({ selfCheckIn: true });
    const operational = baseOperational();

    const plan = planPropertySettingsSave({
      profileDraft: draft,
      profileBaseline: baseline,
      operationalDraft: operational,
      operationalBaseline: operational,
      completion: emptyCompletion(),
      inheritedBrandColor: '',
    });

    expect(plan.hasSavableWork).toBe(true);
    expect(plan.profileSections).toContain('details');
  });

  it('enables save when only zip code is dirty', () => {
    const baseline = baseProfile();
    const draft = baseProfile({ zipCode: '1780' });
    const operational = baseOperational();

    const plan = planPropertySettingsSave({
      profileDraft: draft,
      profileBaseline: baseline,
      operationalDraft: operational,
      operationalBaseline: operational,
      completion: emptyCompletion(),
      inheritedBrandColor: '',
    });

    expect(plan.hasSavableWork).toBe(true);
    expect(plan.profileSections).toContain('location');
  });

  it('enables save when only guest-form allowPets is dirty', () => {
    const baseline = baseProfile();
    const draft = baseProfile({ allowPets: true });
    const operational = baseOperational();

    const plan = planPropertySettingsSave({
      profileDraft: draft,
      profileBaseline: baseline,
      operationalDraft: operational,
      operationalBaseline: operational,
      completion: emptyCompletion(),
      inheritedBrandColor: '',
    });

    expect(plan.hasSavableWork).toBe(true);
    expect(plan.profileSections).toContain('guest-form');
  });
});

describe('cleaning buffer section move', () => {
  it('marks details dirty, not guest-form, when only Cleaning Time changes', () => {
    const baseline = baseProfile({ cleaningBufferMinutes: 60 });
    const draft = baseProfile({ cleaningBufferMinutes: 120 });
    const operational = baseOperational();

    expect(
      propertySettingsSectionDirty('details', draft, baseline, operational, operational, '')
    ).toBe(true);
    expect(
      propertySettingsSectionDirty('guest-form', draft, baseline, operational, operational, '')
    ).toBe(false);
  });

  it('saves Cleaning Time with the details section', () => {
    const draft = baseProfile({ cleaningBufferMinutes: 120 });
    const patch = buildProfilePatchForSections(draft, 'prop-1', ['details']);
    expect(patch?.settings?.cleaningBufferMinutes).toBe(120);
  });
});

describe('email automation patch', () => {
  it('no longer sends the retired Parking owners field', () => {
    const draft = baseOperational();
    const patch = buildAppSettingsPatchForSections(draft, ['email-automations']);
    expect(patch).not.toBeNull();
    expect(patch).not.toHaveProperty('parkingOwnerEmails');
    expect(patch?.emailReplyTo).toBe(draft.emailReplyTo);
    expect(patch?.automationToggles).toEqual(draft.automationToggles);
  });
});

describe('buildProfilePatchForSections', () => {
  it('buildProfilePatchForSections is exported', () => {
    expect(typeof buildProfilePatchForSections).toBe('function');
  });

  it('omits the derived total capacity when the details section is not saved', () => {
    // Residence/unit type changed (basic) and the derived split (details) is not editable.
    const draft = baseProfile({
      residenceName: 'Azure North',
      unitTypeId: 'studio',
      maxAdults: 4,
      maxChildren: 1,
      maxGuests: 5,
    });
    const basicOnly = buildProfilePatchForSections(draft, 'prop-1', ['basic']);
    expect(basicOnly?.residenceName).toBe('Azure North');
    expect(basicOnly?.maxGuests).toBeUndefined();

    const withDetails = buildProfilePatchForSections(draft, 'prop-1', ['basic', 'details']);
    expect(withDetails?.maxGuests).toBe(5);
    expect(withDetails?.settings?.maxAdults).toBe(4);
  });

  it('omits unchanged identity fields from a Basic Information save', () => {
    const baseline = baseProfile();
    const draft = baseProfile({ description: 'Updated listing copy' });
    const patch = buildProfilePatchForSections(draft, 'prop-1', ['basic'], baseline);
    expect(patch?.settings?.description).toBe('Updated listing copy');
    expect(patch).not.toHaveProperty('name');
    expect(patch).not.toHaveProperty('tower');
    expect(patch).not.toHaveProperty('unitNumber');
    expect(patch).not.toHaveProperty('residenceName');

    const condoBaseline = baseProfile({ type: 'condo' });
    const unitOnly = buildProfilePatchForSections(
      baseProfile({ type: 'condo', unitNumber: '2605', description: 'Updated listing copy' }),
      'prop-1',
      ['basic'],
      condoBaseline
    );
    expect(unitOnly?.unitNumber).toBe('2605');
    expect(unitOnly?.tower).toBe('Monaco');

    const towerOnly = buildProfilePatchForSections(
      baseProfile({ type: 'condo', tower: 'Bali' }),
      'prop-1',
      ['basic'],
      condoBaseline
    );
    expect(towerOnly?.tower).toBe('Bali');
    expect(towerOnly?.unitNumber).toBe('2604');
  });

  it('blocks a residence change when the unit type does not belong to the new catalog', () => {
    const baseline = baseProfile({
      type: 'condo',
      unitTypeId: 'standard',
      residenceName: 'Azure North Residences',
    });
    const draft = baseProfile({
      type: 'condo',
      unitTypeId: '',
      residenceName: 'Other Residence',
    });
    const operational = baseOperational();
    const completion: PropertySettingsCompletionResult = {
      ...emptyCompletion(),
      fieldErrors: { 'property-unit-type': 'Select a unit type for this residence' },
      issueSectionIds: ['details'],
      isComplete: false,
    };
    const plan = planPropertySettingsSave({
      profileDraft: draft,
      profileBaseline: baseline,
      operationalDraft: operational,
      operationalBaseline: operational,
      completion,
      inheritedBrandColor: '',
    });
    expect(plan.hasSavableWork).toBe(false);
    expect(plan.profileSections).not.toContain('basic');
    expect(plan.blockedSections).toContain('details');
    expect(plan.blockedSections).toContain('basic');
    expect(plan.firstBlockedSectionId).toBe('details');
  });
});

describe('buildAppSettingsPatchForSections', () => {
  it('buildAppSettingsPatchForSections is exported', () => {
    expect(typeof buildAppSettingsPatchForSections).toBe('function');
  });
});

describe('applySavedProfileSections', () => {
  it('applySavedProfileSections is exported', () => {
    expect(typeof applySavedProfileSections).toBe('function');
  });
});

describe('applySavedOperationalSections', () => {
  it('applySavedOperationalSections is exported', () => {
    expect(typeof applySavedOperationalSections).toBe('function');
  });
});
