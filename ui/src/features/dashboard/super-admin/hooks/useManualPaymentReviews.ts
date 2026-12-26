import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { callEdgeFunction } from '@/features/dashboard/org/lib/edgeClient';

export type ManualReceiptStatus = 'submitted' | 'approved' | 'rejected';
export type ManualReceiptStatusFilter = ManualReceiptStatus | 'all';
export type ManualReceiptKind = 'parking_booking' | 'org_subscription';
export type ManualReceiptKindFilter = ManualReceiptKind | 'all';
export type ManualReceiptOutcome = 'confirmed' | 'needs_refund' | 'kept_as_credit';

export type ManualPaymentReceipt = {
  id: string;
  kind: ManualReceiptKind;
  transactionId: string;
  status: ManualReceiptStatus;
  outcome: ManualReceiptOutcome | null;
  amountExpected: number;
  amountClaimed: number;
  amountReceived: number | null;
  referenceNumber: string;
  paidOn: string;
  payerNote: string | null;
  reviewNote: string | null;
  mimeType: string;
  fileSizeBytes: number;
  createdAt: string;
  reviewedAt: string | null;
  payerEmail: string | null;
  reviewerEmail: string | null;
  organization: { id: string; name: string; slug: string } | null;
  booking: {
    id: string;
    status: string;
    guestName: string | null;
    checkInDate: string | null;
    checkOutDate: string | null;
    parkingLabel: string | null;
  } | null;
};

type ListPage = {
  receipts: ManualPaymentReceipt[];
  nextCursor: string | null;
  pendingCount: number;
};

const REVIEWS_KEY = ['super-admin', 'manual-payment-reviews'] as const;

export function useManualPaymentReviews(
  status: ManualReceiptStatusFilter,
  kind: ManualReceiptKindFilter
) {
  return useInfiniteQuery({
    queryKey: [...REVIEWS_KEY, 'list', status, kind],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ status, kind });
      if (pageParam) params.set('cursor', pageParam);
      return callEdgeFunction<ListPage>(`manual-payment-reviews?${params.toString()}`);
    },
    getNextPageParam: (last) => last.nextCursor,
  });
}

export function useManualPaymentReceipt(id: string | null) {
  return useQuery({
    queryKey: [...REVIEWS_KEY, 'detail', id],
    enabled: Boolean(id),
    // The file link is signed for 10 minutes.
    staleTime: 5 * 60_000,
    queryFn: () =>
      callEdgeFunction<{ receipt: ManualPaymentReceipt & { fileUrl: string | null } }>(
        `manual-payment-reviews?id=${encodeURIComponent(id ?? '')}`
      ).then((data) => data.receipt),
  });
}

export type ReviewManualPaymentInput =
  | { action: 'approve'; receiptId: string; amountReceived: number; note?: string }
  | { action: 'reject'; receiptId: string; reason: string };

export function useReviewManualPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ReviewManualPaymentInput) =>
      callEdgeFunction<{ outcome?: ManualReceiptOutcome }>('manual-payment-reviews', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: async (result, input) => {
      await qc.invalidateQueries({ queryKey: REVIEWS_KEY });
      await qc.invalidateQueries({ queryKey: ['super-admin', 'overview'] });
      if (input.action === 'reject') {
        toast.success('Receipt rejected. The payer was told why.');
      } else if (result.outcome === 'needs_refund') {
        toast.warning('Payment recorded, but the parking slot was already released. Refund it.');
      } else if (result.outcome === 'kept_as_credit') {
        toast.success('Payment recorded as account credit.');
      } else {
        toast.success('Payment approved.');
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Could not save the review');
    },
  });
}
