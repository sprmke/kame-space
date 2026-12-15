import { expect, test } from '@playwright/test';

import {
  createParkingFlowState,
  e2ePropertyAccessPayload,
} from '../parking/shared/parkingFlowHarness';
import {
  PROPERTY_ID,
  createPropertyBookingParkingState,
  installPropertyBookingParkingMocks,
  propertyBookingParkingPaths,
} from '../parking/shared/propertyBookingParkingHarness';

test.describe('@ci cancellation policy modes', () => {
  test('a host picks Reschedulable, sets the window, and saves remedy + window', async ({
    page,
  }) => {
    const parkingState = createParkingFlowState();
    const propertyState = createPropertyBookingParkingState({ linked: false });
    await installPropertyBookingParkingMocks(page, parkingState, propertyState);

    // The base fixture grants `settings:view` only. Grant the section leaf so the
    // sheet is editable, which is what this test is about.
    await page.route('**/functions/v1/property-access**', async (route) => {
      const base = e2ePropertyAccessPayload();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            ...base,
            permissions: [
              ...base.permissions,
              'settings.cancellationPolicy:edit',
              'settings.basicInfo:edit',
            ],
          },
        }),
      });
    });

    await page.route('**/functions/v1/list-properties**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            properties: [
              {
                id: PROPERTY_ID,
                name: 'Solea Mactan',
                slug: 'solea-mactan',
                type: 'condo',
                status: 'active',
                organizationId: 'org-e2e-001',
              },
            ],
          },
        }),
      });
    });

    let savedBody: Record<string, unknown> | null = null;
    await page.route('**/functions/v1/update-property**', async (route) => {
      savedBody = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { property: {} } }),
      });
    });

    await page.goto(propertyBookingParkingPaths.propertySettings);
    await expect(page.getByText('Cancellation policy').first()).toBeVisible({ timeout: 20_000 });

    await page.locator('#section-cancellation').scrollIntoViewIfNeeded();
    await page.locator('#section-cancellation').getByRole('button', { name: 'Manage' }).click();

    await expect(page.getByText("If a guest can't make it, the booking is")).toBeVisible();
    // Screen readers announce each group by its prompt.
    await expect(
      page.getByRole('radiogroup', { name: "If a guest can't make it, the booking is" })
    ).toBeVisible();
    await page.getByText('Reschedulable', { exact: true }).click();
    await expect(page.getByRole('radiogroup', { name: 'Reschedule deadline' })).toBeVisible();

    await expect(page.getByText('New check-in can be up to')).toBeVisible();
    await expect(
      page.getByText(/Guests can reschedule once and you approve every\s+request\./)
    ).toBeVisible();

    await page.getByLabel('New check-in can be up to').click();
    await expect(page.getByRole('option', { name: '30 days later' })).toBeVisible();
    await expect(page.getByRole('option', { name: '150 days later' })).toBeVisible();
    await expect(page.getByRole('option', { name: '365 days later' })).toBeVisible();
    await page.getByRole('option', { name: 'Any date, no limit' }).click();
    const feeInput = page.getByLabel('Flat reschedule fee (optional)');
    await feeInput.fill('150000');
    await expect(feeInput).toHaveValue('100000');
    await feeInput.fill('500');
    await expect(page.getByText('They pay again, if they reschedule by')).toBeVisible();
    await expect(page.getByText('Total to pay again')).toBeVisible();

    await page.getByRole('button', { name: 'Save', exact: true }).last().click();
    await page
      .getByRole('button', { name: /Save changes/i })
      .first()
      .click();

    await expect.poll(() => savedBody).not.toBeNull();
    const settings = (savedBody as unknown as { settings?: Record<string, unknown> }).settings;
    expect(settings).toBeTruthy();
    const policy = settings!.cancellationPolicy as Record<string, unknown>;
    expect(policy.remedy).toBe('reschedule');
    expect(policy.rescheduleWindowDays).toBe(0);
    expect(policy.rescheduleFeePhp).toBe(500);
  });
});
