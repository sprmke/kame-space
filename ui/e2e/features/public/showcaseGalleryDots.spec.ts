import { expect, test, type Page } from '@playwright/test';

import { mockEdgeFunctions } from '../../shared/interceptEdge';
import { mockPublicPropertyBody } from '../../shared/mockFixtures';

async function openGallery(page: Page, photoCount: number) {
  const images = Array.from({ length: photoCount }, (_, i) => `/e2e-photo/${i}.svg`);
  await page.route('**/e2e-photo/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"/>',
    })
  );
  await mockEdgeFunctions(page, [
    {
      name: 'get-public-showcase',
      body: {
        success: true,
        data: {
          published: true,
          templateKey: 'showcase-monolith',
          config: { published: true },
          property: { ...mockPublicPropertyBody.data, images },
        },
      },
    },
  ]);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/properties/solea-mactan/showcase');

  const gallery = page.getByRole('region', { name: 'Solea Mactan photos' });
  const dots = gallery.getByRole('button', { name: /^Go to photo/ });
  await expect(dots).toHaveCount(photoCount, { timeout: 20_000 });
  const frame = (await gallery.boundingBox())!;
  const boxes = await dots.evaluateAll((nodes) =>
    nodes.map((node) => {
      const { left, right, top } = node.getBoundingClientRect();
      return { left, right, top: Math.round(top) };
    })
  );
  return { frame, boxes, rows: new Set(boxes.map((box) => box.top)).size };
}

test.describe('@ci showcase gallery dots on a phone', () => {
  test('use the photo width before they wrap', async ({ page }) => {
    expect((await openGallery(page, 7)).rows).toBe(1);
  });

  test('stay inside the photo when there are too many for one row', async ({ page }) => {
    const { frame, boxes, rows } = await openGallery(page, 12);
    expect(rows).toBe(2);
    for (const box of boxes) {
      expect(box.left).toBeGreaterThanOrEqual(frame.x);
      expect(box.right).toBeLessThanOrEqual(frame.x + frame.width);
    }
  });
});
