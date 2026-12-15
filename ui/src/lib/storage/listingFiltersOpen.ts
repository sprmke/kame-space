/** Listing filters drawer choice, shared by the pages and the route skeleton. */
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
