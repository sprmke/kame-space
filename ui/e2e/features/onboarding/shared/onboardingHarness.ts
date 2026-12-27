import { seedSupabaseAuthSession } from '../../../shared/authSeam';

import type { Page, Route } from '@playwright/test';

async function fulfillJson(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

const AZURE_UNIT_TYPES = [
  { id: 'studio', label: 'Studio', bedrooms: 1, bathrooms: 1, maxAdults: 4, maxChildren: 1 },
  { id: '1br', label: '1 bedroom', bedrooms: 1, bathrooms: 1, maxAdults: 6, maxChildren: 2 },
  { id: '2br', label: '2 bedroom', bedrooms: 2, bathrooms: 1, maxAdults: 8, maxChildren: 3 },
];

const nameAvailable = { success: true, data: { available: true, message: null } };

const towerUnitAvailable = {
  success: true,
  data: {
    available: true,
    hasActiveListing: false,
    message: null,
    conflict: null,
  },
};

/** Host session + empty org list + availability checks for onboarding wizard. */
export async function installOnboardingMocks(page: Page) {
  await seedSupabaseAuthSession(page, 'host');

  await page.route('**/functions/v1/**', async (route) => {
    const url = new URL(route.request().url());
    const endpoint = url.pathname.split('/').pop();

    switch (endpoint) {
      case 'list-organizations':
        await fulfillJson(route, { success: true, data: { organizations: [] } });
        return;
      case 'check-organization-name':
        await fulfillJson(route, nameAvailable);
        return;
      case 'check-property-name':
        await fulfillJson(route, nameAvailable);
        return;
      case 'check-tower-unit':
        await fulfillJson(route, towerUnitAvailable);
        return;
      case 'get-residence-unit-types':
        await fulfillJson(route, { success: true, data: { unitTypes: AZURE_UNIT_TYPES } });
        return;
      default:
        await route.continue();
    }
  });
}
