import { seedSupabaseAuthSession } from '../../../shared/authSeam';

import type { Page, Route } from '@playwright/test';

async function fulfillJson(route: Route, body: unknown, status = 200) {
  await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
}

const ONE_PIXEL_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

export const mockWaitingReceipt = {
  id: '6f1c2b8e-0d4a-4c1e-9a55-3f2d1e0b7a10',
  kind: 'parking_booking',
  transactionId: '1a2b3c4d-0000-4000-8000-000000000001',
  status: 'submitted',
  outcome: null,
  amountExpected: 650,
  amountClaimed: 600,
  amountReceived: null,
  referenceNumber: 'GC 5012 3344',
  paidOn: '2026-12-26',
  payerNote: null,
  reviewNote: null,
  mimeType: 'image/png',
  fileSizeBytes: 68,
  createdAt: '2026-12-26T02:15:00.000Z',
  reviewedAt: null,
  payerEmail: 'guest@example.com',
  reviewerEmail: null,
  organization: { id: 'org-1', name: 'Seaside Parking Co', slug: 'seaside-parking' },
  booking: {
    id: 'booking-1',
    status: 'PENDING_PAYMENT',
    guestName: 'Test Guest',
    checkInDate: '12-28-2026',
    checkOutDate: '12-30-2026',
    parkingLabel: 'Slot B12 · Tower 2',
  },
};

export const mockPlanReceipt = {
  ...mockWaitingReceipt,
  id: '7a2d3c9f-1e5b-4d2f-8b66-4a3e2f1c8b21',
  kind: 'org_subscription',
  amountExpected: 1499,
  amountClaimed: 1499,
  referenceNumber: 'BPI-778812',
  organization: { id: 'org-2', name: 'Harbor Homes', slug: 'harbor-homes' },
  booking: null,
};

const mockPaymentSettings = {
  paymongoEnabled: false,
  paymongoConfigured: false,
  manualPaymentAccounts: [
    {
      id: 'acct-gcash01',
      type: 'gcash',
      label: 'GCash',
      accountName: 'Kame Space Inc',
      accountNumber: '0917 000 0000',
      qrPath: null,
      qrUrl: null,
    },
  ],
  manualPaymentInstructions: 'Use your booking reference as the note.',
  enabledPaymentMethods: ['qrph'],
  enabledBanks: [],
  renewalLinkLeadDays: 5,
  gracePeriodDays: 5,
  suspensionCancelDays: 30,
  pendingCheckoutTtlHours: 24,
  updatedAt: '2026-12-20T00:00:00.000Z',
};

type ReviewRequest = Record<string, unknown>;

/** Super-admin session with mocked receipts queue, receipt detail, review POST and settings. */
export async function installManualPaymentsMocks(
  page: Page,
  options: {
    reviewedElsewhere?: boolean;
    failDetailRequests?: number;
    failNextPage?: boolean;
    failReceiptImage?: boolean;
    failRefreshAfterReview?: boolean;
    paymongoConfigured?: boolean;
  } = {}
) {
  const reviewRequests: ReviewRequest[] = [];
  let detailFailuresLeft = options.failDetailRequests ?? 0;
  let reviewedElsewhere = false;
  let settings = {
    ...structuredClone(mockPaymentSettings),
    paymongoConfigured: options.paymongoConfigured ?? false,
  };
  await seedSupabaseAuthSession(page, 'host');

  let signedUrls = 0;
  await page.route('**/receipt-file.png?token=*', (route) =>
    options.failReceiptImage && new URL(route.request().url()).searchParams.get('token') === '1'
      ? route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found' })
      : route.fulfill({
          status: 200,
          contentType: 'image/png',
          body: Buffer.from(ONE_PIXEL_PNG_BASE64, 'base64'),
        })
  );

  await page.route('**/functions/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const endpoint = url.pathname.split('/').pop();

    if (endpoint === 'list-organizations') {
      await fulfillJson(route, { success: true, data: { organizations: [], isSuperAdmin: true } });
      return;
    }

    if (endpoint === 'manual-payment-reviews') {
      if (request.method() === 'POST') {
        const body = request.postDataJSON() as ReviewRequest;
        reviewRequests.push(body);
        if (options.reviewedElsewhere) {
          reviewedElsewhere = true;
          await fulfillJson(
            route,
            {
              success: false,
              error: 'This receipt was already reviewed.',
              code: 'already_reviewed',
            },
            409
          );
          return;
        }
        await fulfillJson(route, {
          success: true,
          data: body.action === 'approve' ? { outcome: 'confirmed' } : { status: 'rejected' },
        });
        return;
      }
      const id = url.searchParams.get('id');
      if (id) {
        if (detailFailuresLeft > 0 || (reviewedElsewhere && options.failRefreshAfterReview)) {
          detailFailuresLeft = Math.max(0, detailFailuresLeft - 1);
          await fulfillJson(route, { success: false, error: 'Server error' }, 500);
          return;
        }
        const receipt = [mockWaitingReceipt, mockPlanReceipt].find((row) => row.id === id);
        await fulfillJson(route, {
          success: true,
          data: {
            receipt: {
              ...receipt,
              ...(reviewedElsewhere
                ? {
                    status: 'approved',
                    outcome: 'confirmed',
                    amountReceived: 650,
                    reviewedAt: '2026-12-26T03:00:00.000Z',
                    reviewerEmail: 'admin@example.com',
                  }
                : {}),
              fileUrl: `${url.origin}/storage/v1/receipt-file.png?token=${++signedUrls}`,
            },
          },
        });
        return;
      }
      if (url.searchParams.get('cursor')) {
        await fulfillJson(route, { success: false, error: 'Server error' }, 500);
        return;
      }
      const kind = url.searchParams.get('kind');
      const receipts = [mockWaitingReceipt, mockPlanReceipt].filter(
        (row) => !kind || kind === 'all' || row.kind === kind
      );
      await fulfillJson(route, {
        success: true,
        data: { receipts, nextCursor: options.failNextPage ? 'next-page' : null, pendingCount: 2 },
      });
      return;
    }

    if (endpoint === 'platform-payment-settings') {
      if (request.method() === 'PUT') {
        const body = request.postDataJSON() as {
          manualPaymentAccounts?: Array<Record<string, unknown>>;
          manualPaymentInstructions?: string;
        };
        const clean = (value: unknown) =>
          String(value ?? '')
            .replace(/\s+/g, ' ')
            .trim();
        settings = {
          ...settings,
          manualPaymentAccounts: (body.manualPaymentAccounts ?? settings.manualPaymentAccounts).map(
            (account) => ({
              id: clean(account.id),
              type: clean(account.type),
              label: clean(account.label),
              accountName: clean(account.accountName),
              accountNumber: clean(account.accountNumber),
              qrPath: (account.qrPath as string | null) ?? null,
              qrUrl: null,
            })
          ),
          manualPaymentInstructions: (
            body.manualPaymentInstructions ?? settings.manualPaymentInstructions
          ).trim(),
        };
      }
      await fulfillJson(route, { success: true, data: { settings } });
      return;
    }

    await route.continue();
  });

  return { reviewRequests };
}
