import { useState } from 'react';

export const LISTING_FILTERS_OPEN_KEY = 'kame.listingFiltersOpen.v1';

export function readListingFiltersOpen(): boolean {
  try {
    return sessionStorage.getItem(LISTING_FILTERS_OPEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeListingFiltersOpen(open: boolean): void {
  try {
    sessionStorage.setItem(LISTING_FILTERS_OPEN_KEY, open ? '1' : '0');
  } catch {
    // Private mode or blocked storage: keep the in-memory toggle only.
  }
}

/** Desktop listing sidebar. Closed until the guest opens it, then kept across listing pages. */
export function useListingFiltersOpen() {
  const [filtersOpen, setFiltersOpenState] = useState(() => readListingFiltersOpen());

  const setFiltersOpen = (next: boolean | ((open: boolean) => boolean)) => {
    setFiltersOpenState((prev) => {
      const value = typeof next === 'function' ? next(prev) : next;
      writeListingFiltersOpen(value);
      return value;
    });
  };

  return [filtersOpen, setFiltersOpen] as const;
}
