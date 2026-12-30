import type { ParkingBroadcastResponse } from '@/features/dashboard/parking/hooks/useParkingBroadcastStatus';

/** Whether this parking can still accept or decline. */
export function isMyOfferOpen(offer: {
  isPendingAcceptance: boolean;
  /** From the booking read; wins over a broadcast status fetched before the offer closed. */
  offerClosed: boolean;
  response: ParkingBroadcastResponse | undefined;
  expired: boolean;
}): boolean {
  return (
    offer.isPendingAcceptance &&
    !offer.offerClosed &&
    offer.response === 'pending' &&
    !offer.expired
  );
}
