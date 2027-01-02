import type { ParkingBroadcastResponse } from '@/features/dashboard/parking/hooks/useParkingBroadcastStatus';

/** Any one signal closes the offer: the three refresh at different times. */
export function isOfferClosed(offer: {
  closedByBooking: boolean;
  isPendingAcceptance: boolean;
  response: ParkingBroadcastResponse | undefined;
  expired: boolean;
}): boolean {
  if (offer.closedByBooking) return true;
  return (
    offer.isPendingAcceptance &&
    (offer.expired || offer.response === 'declined' || offer.response === 'expired')
  );
}
