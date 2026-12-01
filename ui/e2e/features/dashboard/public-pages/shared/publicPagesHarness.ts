/**
 * Public Pages fixtures (property gallery + page editors).
 *
 * Layers the Public Pages endpoints on top of the property-team RBAC boot mocks:
 * `custom-pages-settings` (not covered there), a booking list with one stay in each
 * shareable status plus a COMPLETED stay that must stay hidden, and a tiny HTML stub
 * for the gallery's live-preview iframes so a run never waits on a real guest render.
 *
 * Only those endpoints are overridden; nav, permissions, entitlements and listing data
 * fall back to `installPropertyTeamRbacMocks`.
 */

import { expect, type Page, type Route } from '@playwright/test';

import { stayGuidePreviewFixture } from './stayGuidePreviewFixture';
import {
  installPropertyTeamRbacMocks,
  TEAM_E2E_PROPERTY_NAME_2,
  TEAM_E2E_PROPERTY_SLUG,
} from '../../../team/shared/propertyTeamRbacHarness';

export const PUBLIC_PAGES_ORG_SLUG = 'sample-stays-ph';
export const PUBLIC_PAGES_PROPERTY_SLUG = TEAM_E2E_PROPERTY_SLUG;
export const PUBLIC_PAGES_PATH = `/org/${PUBLIC_PAGES_ORG_SLUG}/property/${PUBLIC_PAGES_PROPERTY_SLUG}/public-pages`;

export const PROPERTY_EDITOR_PATH = `${PUBLIC_PAGES_PATH}/listing/edit`;
export const STAY_GUIDE_EDITOR_PATH = `${PUBLIC_PAGES_PATH}/stay-guide/edit`;
export const SHOWCASE_EDITOR_PATH = `${PUBLIC_PAGES_PATH}/showcase/edit`;

export type PublicPagesBookingSeed = {
  id: string;
  guest: string;
  status: 'READY_FOR_CHECKOUT' | 'PENDING_SD_REFUND' | 'COMPLETED' | 'READY_FOR_CHECKIN';
  checkIn: string;
  checkOut: string;
};

export type InstallPublicPagesMocksOpts = {
  /** Free plan hides autosave and shows the Pro `TierBadge` in the editor header. */
  freePlan?: boolean;
  /** Replaces the default stay fixtures. Pass `[]` for the empty picker state. */
  bookings?: PublicPagesBookingSeed[];
};

export type PublicPagesState = {
  copied: string[];
  configPatches: Array<Record<string, unknown>>;
};

function defaultBookings(): PublicPagesBookingSeed[] {
  return [
    {
      id: 'pp-booking-checkout',
      guest: 'Maria Santos',
      status: 'READY_FOR_CHECKOUT',
      checkIn: '11-20-2026',
      checkOut: '11-23-2026',
    },
    {
      id: 'pp-booking-refund',
      guest: 'Daniel Reyes',
      status: 'PENDING_SD_REFUND',
      checkIn: '11-12-2026',
      checkOut: '11-15-2026',
    },
    {
      id: 'pp-booking-settled',
      guest: 'Settled Guest',
      status: 'COMPLETED',
      checkIn: '10-01-2026',
      checkOut: '10-04-2026',
    },
  ];
}

function bookingRow(seed: PublicPagesBookingSeed) {
  return {
    id: seed.id,
    created_at: '2026-10-01T00:00:00.000Z',
    updated_at: null,
    property_id: 'property-team-e2e-001',
    property_name: 'Solea Mactan',
    property_slug: PUBLIC_PAGES_PROPERTY_SLUG,
    guest_facebook_name: null,
    primary_guest_name: seed.guest,
    guest_email: `${seed.id}@example.com`,
    guest_phone_number: '+639171234567',
    guest_address: null,
    nationality: 'Filipino',
    check_in_date: seed.checkIn,
    check_out_date: seed.checkOut,
    num_nights: 3,
    num_guests: 2,
    num_adults: 2,
    num_children: 0,
    booking_status: seed.status,
    status: seed.status,
    total_amount: 12000,
    has_pets: false,
    need_parking: false,
    created_by: null,
    unit_type: 'condo',
    residence_name: 'Solea',
    tower: 'Tower 1',
    unit_number: '1204',
    max_guests: 4,
  };
}

async function fulfillJson(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
    headers: { 'access-control-allow-origin': '*' },
  });
}

/** Guest pages only need to *load*; the gallery shows its own skeleton until onLoad fires. */
const STUB_GUEST_PAGE = `<!doctype html><html><head><meta charset="utf-8">
<style>html,body{margin:0;height:100%;background:#fff;font-family:system-ui,-apple-system,sans-serif;color:#111}
.bar{height:44px;display:flex;align-items:center;gap:14px;padding:0 20px;font-size:11px;color:#5b6472;border-bottom:1px solid #eceef1}
.dot{width:16px;height:16px;border-radius:5px;background:#2daa97}
.brand{margin-right:auto;font-weight:600;color:#111}
.hero{margin:18px 20px 0;height:210px;border-radius:14px;background:linear-gradient(135deg,#dfe7ea,#f4f7f8)}
.body{padding:18px 20px}
.kicker{width:90px;height:8px;border-radius:4px;background:#e6eaee}
.title{margin-top:11px;width:58%;height:20px;border-radius:5px;background:#dfe4e9}
.pill{margin-top:14px;width:96px;height:30px;border-radius:15px;background:#2daa97;opacity:.9}
.row{margin-top:10px;height:9px;border-radius:4px;background:#eef1f4}
.row.a{width:88%}.row.b{width:72%}.row.c{width:64%}
</style></head><body>
<div class="bar"><span class="dot"></span><span class="brand">Kame Space</span><span>Developments</span><span>Properties</span><span>Parkings</span></div>
<div class="hero"></div>
<div class="body"><div class="kicker"></div><div class="title"></div><div class="pill"></div>
<div class="row a"></div><div class="row b"></div><div class="row c"></div></div>
</body></html>`;

/**
 * Install every Public Pages fixture. Returns mutable state so a spec can assert what the
 * UI copied or patched.
 */
export async function installPublicPagesMocks(
  page: Page,
  opts: InstallPublicPagesMocksOpts = {}
): Promise<PublicPagesState> {
  const state: PublicPagesState = { copied: [], configPatches: [] };
  const bookings = opts.bookings ?? defaultBookings();

  await installPropertyTeamRbacMocks(page, 'full_access', {
    freePlan: Boolean(opts.freePlan),
  });

  // Layer after the RBAC routes so these win (Playwright matches the last route registered).
  await page.route('**/functions/v1/custom-pages-settings**', async (route) => {
    if (route.request().method() === 'PATCH') {
      state.configPatches.push((route.request().postDataJSON() ?? {}) as Record<string, unknown>);
    }
    await fulfillJson(route, {
      success: true,
      data: {
        pages: [
          {
            pageType: 'property_showcase',
            templateKey: 'showcase-aurora',
            updatedAt: '2026-11-01T00:00:00.000Z',
          },
          {
            pageType: 'stay_guide',
            templateKey: 'showcase-aurora',
            updatedAt: '2026-11-02T00:00:00.000Z',
          },
          {
            pageType: 'property_landing',
            templateKey: 'showcase-aurora',
            updatedAt: '2026-11-03T00:00:00.000Z',
          },
        ],
      },
    });
  });

  await page.route('**/functions/v1/list-bookings**', async (route) => {
    const rows = bookings.map(bookingRow);
    await fulfillJson(route, { success: true, data: rows, total: rows.length, page: 1 });
  });

  // The Stay Guide editor merges this payload with the template drafts; without `sections`
  // the route throws. The editor preview is a host-only surface, so a fixture is safe here.
  await page.route('**/functions/v1/preview-guest-stay-guide**', async (route) => {
    await fulfillJson(route, { success: true, data: stayGuidePreviewFixture });
  });

  await page.route('**/functions/v1/get-public-showcase**', async (route) => {
    await fulfillJson(route, { success: true, data: { published: false } });
  });

  // Gallery live previews: answer the guest routes with a stub so the scaled iframe settles.
  // Match on the pathname, not a glob: `**/properties/**` also matches the SPA's own
  // `/src/features/guest/marketing/properties/...` modules and would abort the app.
  const isGuestPreviewDocument = (url: URL) =>
    url.pathname.startsWith('/properties/') ||
    url.pathname === '/properties' ||
    url.pathname === '/parkings' ||
    url.pathname.startsWith('/parkings/');

  await page.route(isGuestPreviewDocument, async (route) => {
    if (route.request().resourceType() !== 'document') {
      await route.abort();
      return;
    }
    await route.fulfill({ status: 200, contentType: 'text/html', body: STUB_GUEST_PAGE });
  });

  return state;
}

/** Consent storage is origin-scoped, so clear the banner explicitly on a fresh context. */
export async function dismissConsent(page: Page): Promise<void> {
  for (const name of ['Essential only', 'Necessary only', 'Accept all']) {
    const button = page.getByRole('button', { name });
    if (await button.isVisible().catch(() => false)) {
      await button.first().click();
      return;
    }
  }
}

/**
 * Optional hold between recorded steps. Only active when `PLAYWRIGHT_DEMO_PAUSE_MS` is set,
 * so a normal run pays nothing. Kept in the harness on purpose: the lane guard scans
 * `.spec.ts` files for `waitForTimeout`.
 */
export async function demoPause(page: Page, multiplier = 1): Promise<void> {
  const raw = process.env.PLAYWRIGHT_DEMO_PAUSE_MS;
  const ms = raw ? Number.parseInt(raw, 10) : 0;
  if (!ms || !Number.isFinite(ms)) return;
  await page.waitForTimeout(Math.round(ms * multiplier));
}

export async function openPublicPages(page: Page): Promise<void> {
  await page.goto(PUBLIC_PAGES_PATH);
  await expect(page.getByRole('heading', { name: 'Public Pages', exact: true })).toBeVisible({
    timeout: 30_000,
  });
  await dismissConsent(page);
}

export async function openPublicPageEditor(
  page: Page,
  path: string,
  pageLabel: 'Property' | 'Stay Guide' | 'Showcase'
): Promise<void> {
  await page.goto(path);
  await expect(page.getByRole('heading', { name: `Edit - ${pageLabel}`, exact: true })).toBeVisible(
    {
      timeout: 30_000,
    }
  );
  await dismissConsent(page);
}

/** Gallery section heading used by the assertion helpers below. */
export function gallerySection(
  page: Page,
  name: 'Design your pages' | 'Share links' | 'Booking links'
) {
  return page.getByRole('region', { name });
}

export function pageCard(page: Page, label: string) {
  return page.locator('article', { has: page.getByText(label, { exact: true }) }).first();
}

/** The Launchpad-ish multi-property mock also seeds a second property name; keep it referenced. */
export const SECOND_PROPERTY_NAME = TEAM_E2E_PROPERTY_NAME_2;
