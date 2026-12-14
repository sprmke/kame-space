import { afterEach, describe, expect, it } from 'vitest';

import {
  LISTING_FILTERS_OPEN_KEY,
  readListingFiltersOpen,
  writeListingFiltersOpen,
} from '@/features/guest/marketing/shared/lib/listingFiltersOpen';

describe('listingFiltersOpen', () => {
  afterEach(() => {
    sessionStorage.removeItem(LISTING_FILTERS_OPEN_KEY);
  });

  it('defaults closed when nothing is stored', () => {
    expect(readListingFiltersOpen()).toBe(false);
  });

  it('round-trips the last desktop sidebar choice', () => {
    writeListingFiltersOpen(true);
    expect(readListingFiltersOpen()).toBe(true);
    writeListingFiltersOpen(false);
    expect(readListingFiltersOpen()).toBe(false);
  });
});
