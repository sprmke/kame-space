import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { MarketingImage } from '@/features/guest/marketing/shared/components/MarketingImage';

/**
 * A broken marketing image used to leave the browser's alt-text glyph and a white void
 * inside the card, which read as a broken page on `/parkings` and the listing gallery
 * (Public Pages UX review, F-04).
 */
describe('MarketingImage', () => {
  it('renders the image with its alt text while it loads', () => {
    render(<MarketingImage src="https://cdn.example/broken.jpg" alt="Azure North, parking slot" />);

    const image = screen.getByAltText('Azure North, parking slot');
    expect(image.tagName).toBe('IMG');
  });

  it('replaces a broken image with a labelled placeholder instead of the alt glyph', () => {
    render(<MarketingImage src="https://cdn.example/broken.jpg" alt="Azure North, parking slot" />);

    fireEvent.error(screen.getByAltText('Azure North, parking slot'));

    // The description survives for assistive tech, but the broken <img> is gone.
    expect(screen.queryByAltText('Azure North, parking slot')?.tagName).not.toBe('IMG');
    expect(screen.getByRole('img', { name: 'Azure North, parking slot' })).toBeTruthy();
  });
});
