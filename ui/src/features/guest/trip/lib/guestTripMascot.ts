import type { KameMascotPose } from '@/components/branding/kameMascotAssets';
import type { GuestTripPhase } from '@/features/guest/trip/lib/guestTripPhase';

/**
 * Compact Now-card pose for the loaded trip hub.
 * `requested` returns null: the welcome banner owns `delighted` on first view, and the
 * card already says "Request sent" without implying host approval.
 */
export function guestTripMascotPose(phase: GuestTripPhase): KameMascotPose | null {
  switch (phase) {
    case 'confirmed':
    case 'arriving':
      return 'booking-confirmed';
    case 'arrival_day':
      return 'room-key';
    case 'staying':
      return 'arrival';
    case 'checkout_day':
    case 'checked_out':
      return 'travel-dates';
    case 'refund_pending':
      return 'voucher';
    case 'completed':
      return 'action-success';
    case 'requested':
    case 'cancelled':
      return null;
  }
}
