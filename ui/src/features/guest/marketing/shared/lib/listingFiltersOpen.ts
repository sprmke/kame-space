import { useState } from 'react';

import {
  LISTING_FILTERS_OPEN_KEY,
  readListingFiltersOpen,
  writeListingFiltersOpen,
} from '@/lib/storage/listingFiltersOpen';

export { LISTING_FILTERS_OPEN_KEY, readListingFiltersOpen, writeListingFiltersOpen };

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
