/**
 * Settings, address and capacity for a brand new property. Shared by create-property and the
 * first property in create-organization so both create paths store the same shape.
 */

import type { createServiceClient } from './orgAuth.ts';
import { normalizeListedOn, type ListingChannelId } from './propertyListingDetails.ts';
import { azureNorthLocationSeed, isAzureNorthResidence } from './propertyLocationDefaults.ts';
import {
  DEFAULT_RESIDENCE_NAME,
  defaultPropertySettingsForResidence,
  getResidencePropertyDefaults,
} from './propertyResidenceDefaults.ts';
import { mergeUnitTypes, type DevelopmentUnitType } from './unitTypes.ts';

export type NewPropertySeedInput = {
  residenceName: string | null;
  unitTypes: DevelopmentUnitType[];
  unitTypeId?: string | null;
  listedOn?: ListingChannelId[] | null;
  maxGuests?: number | null;
  address?: string | null;
};

export type NewPropertySeed = {
  settings: Record<string, unknown>;
  address: string | null;
  maxGuests: number;
  unitTypeId: string | null;
};

export function buildNewPropertySeed(input: NewPropertySeedInput): NewPropertySeed {
  const residence = input.residenceName?.trim() || DEFAULT_RESIDENCE_NAME;
  const azureLocation = isAzureNorthResidence(residence) ? azureNorthLocationSeed() : null;
  const settings: Record<string, unknown> = {
    ...defaultPropertySettingsForResidence(residence),
    ...(azureLocation?.settings ?? {}),
  };

  const requestedId = input.unitTypeId?.trim() ?? '';
  const unitType = requestedId
    ? (input.unitTypes.find((entry) => entry.id === requestedId) ?? null)
    : null;
  if (unitType) {
    settings.unitTypeId = unitType.id;
    settings.bedrooms = unitType.bedrooms;
    settings.bathrooms = unitType.bathrooms;
    settings.maxAdults = unitType.maxAdults;
    settings.maxChildren = unitType.maxChildren;
    settings.maxGuests = unitType.maxAdults + unitType.maxChildren;
  }

  const listedOn = normalizeListedOn(input.listedOn);
  if (listedOn) settings.listedOn = listedOn;

  const defaults = getResidencePropertyDefaults(residence);
  const maxGuests = unitType
    ? unitType.maxAdults + unitType.maxChildren
    : (input.maxGuests ?? defaults.maxAdults.default + defaults.maxChildren.default);

  return {
    settings,
    address: input.address ?? azureLocation?.address ?? null,
    maxGuests,
    unitTypeId: unitType?.id ?? null,
  };
}

/** Unit type catalog for a residence, same source as `get-residence-unit-types`. */
export async function loadResidenceUnitTypes(
  supabase: ReturnType<typeof createServiceClient>,
  residenceName: string | null
): Promise<DevelopmentUnitType[]> {
  const residence = residenceName?.trim() || DEFAULT_RESIDENCE_NAME;
  const { data, error } = await supabase
    .from('developments')
    .select('settings')
    .eq('name', residence)
    .maybeSingle();
  if (error) {
    console.error('[propertyCreateSeed] unit types:', error.message);
  }
  const settings =
    data?.settings && typeof data.settings === 'object' && !Array.isArray(data.settings)
      ? (data.settings as Record<string, unknown>)
      : {};
  return mergeUnitTypes(settings.unitTypes, residence);
}
