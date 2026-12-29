import { useMutation } from '@tanstack/react-query';

import { guestEdgeAuthHeaders } from '@/features/guest/auth/lib/guestEdgeAuthHeaders';

import type { ManualCheckout } from '@/lib/payments/manualPayment';

const FUNCTIONS_URL = import.meta.env.VITE_SUPABASE_URL as string;

export type ParkingCheckoutResult =
  | { mode: 'online'; checkoutUrl: string }
  | ({ mode: 'manual'; checkoutUrl: null } & ManualCheckout);

async function createParkingPaymentCheckout(bookingId: string): Promise<ParkingCheckoutResult> {
  const authHeaders = await guestEdgeAuthHeaders();
  const res = await fetch(`${FUNCTIONS_URL}/create-parking-payment-checkout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify({ bookingId }),
  });
  const json = (await res.json()) as {
    success?: boolean;
    data?: ParkingCheckoutResult;
    error?: string;
  };
  if (!res.ok || !json.success || !json.data) {
    throw new Error(json.error ?? 'Could not start payment');
  }
  return json.data;
}

/** Guest "Pay now": a PayMongo link to redirect to, or bank transfer details while PayMongo is off. */
export function useCreateParkingPaymentCheckout() {
  return useMutation({ mutationFn: createParkingPaymentCheckout });
}
