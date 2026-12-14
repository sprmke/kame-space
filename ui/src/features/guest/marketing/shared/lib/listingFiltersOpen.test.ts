import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  LISTING_FILTERS_OPEN_KEY,
  readListingFiltersOpen,
  writeListingFiltersOpen,
} from '@/features/guest/marketing/shared/lib/listingFiltersOpen';

/** Node unit runs do not define sessionStorage on every CI image. */
class MemoryStorage {
  private map = new Map<string, string>();
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  clear() {
    this.map.clear();
  }
}

describe('listingFiltersOpen', () => {
  beforeEach(() => {
    vi.stubGlobal('sessionStorage', new MemoryStorage());
  });

  afterEach(() => {
    sessionStorage.removeItem(LISTING_FILTERS_OPEN_KEY);
    vi.unstubAllGlobals();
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
