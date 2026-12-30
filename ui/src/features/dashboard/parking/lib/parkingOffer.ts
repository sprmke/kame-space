import type { ParkingBroadcastResponse } from '@/features/dashboard/parking/hooks/useParkingBroadcastStatus';

/**
 * Whether this parking's offer is over, so its page shows no guest details and no actions.
 * The booking read, the broadcast status and the deadline refresh at different times: any one closes it.
 */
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
