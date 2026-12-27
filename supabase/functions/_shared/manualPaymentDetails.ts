/**
 * Read side of manual payments (issue #857): payment mode, payee details and receipt state.
 * Kept apart from `manualPayments.ts` so checkout code can import it without a cycle through
 * the fulfillment modules.
 */

import { createServiceClient } from './orgAuth.ts';
import {
  MANUAL_PAYMENTS_BUCKET,
  type ManualPaymentAccount,
  type ManualPaymentKind,
} from './manualPaymentReceipt.ts';
import {
  getPlatformPaymentSettings,
  type PlatformPaymentSettings,
} from './platformPaymentSettings.ts';

export type PaymentMode = 'online' | 'manual';

export type ManualReceiptStatus = 'submitted' | 'approved' | 'rejected';
/** Manual only once a payee account exists, so turning PayMongo off can never leave payers
 * on an empty payment page. */
export function paymentModeFromSettings(
  settings: Pick<PlatformPaymentSettings, 'paymongoEnabled' | 'manualPaymentAccounts'>
): PaymentMode {
  return !settings.paymongoEnabled && settings.manualPaymentAccounts.length > 0
    ? 'manual'
    : 'online';
}

// ─── Payee details shown to payers ─────────────────────────────────────────────

export type PublicManualPaymentAccount = {
  id: string;
  type: 'gcash' | 'maya' | 'bank';
  label: string;
  accountName: string;
  accountNumber: string;
  qrUrl: string | null;
};

export type ManualPaymentDetails = {
  accounts: PublicManualPaymentAccount[];
  instructions: string | null;
};

export const QR_URL_TTL_SEC = 60 * 60;

/** Payee accounts with a 1-hour signed link to each QR image. */
export async function signManualPaymentAccounts(
  accounts: ManualPaymentAccount[]
): Promise<(ManualPaymentAccount & { qrUrl: string | null })[]> {
  const sb = createServiceClient();
  return await Promise.all(
    accounts.map(async (account) => {
      if (!account.qrPath) return { ...account, qrUrl: null };
      const { data } = await sb.storage
        .from(MANUAL_PAYMENTS_BUCKET)
        .createSignedUrl(account.qrPath, QR_URL_TTL_SEC);
      return { ...account, qrUrl: data?.signedUrl ?? null };
    })
  );
}

export async function loadManualPaymentDetails(
  settings?: PlatformPaymentSettings
): Promise<ManualPaymentDetails> {
  const resolved = settings ?? (await getPlatformPaymentSettings());
  const signed = await signManualPaymentAccounts(resolved.manualPaymentAccounts);
  const accounts = signed.map(({ qrPath: _qrPath, ...account }) => account);
  return { accounts, instructions: resolved.manualPaymentInstructions };
}

// ─── Receipt reads ─────────────────────────────────────────────────────────────

export type ManualReceiptSummary = {
  id: string;
  status: ManualReceiptStatus;
  referenceNumber: string;
  amountClaimed: number;
  paidOn: string;
  submittedAt: string;
  reviewedAt: string | null;
  /** Only for rejected receipts: why, so the payer can fix it. */
  rejectionReason: string | null;
};

export const RECEIPT_SUMMARY_SELECT =
  'id, status, outcome, reference_number, amount_claimed, paid_on, created_at, reviewed_at, review_note';

/** An approval still being applied is money in flight, so payers keep seeing it as being checked. */
export function toManualReceiptSummary(row: Record<string, unknown>): ManualReceiptSummary {
  const stored = row.status as ManualReceiptStatus;
  const status = stored === 'approved' && row.outcome == null ? 'submitted' : stored;
  return {
    id: row.id as string,
    status,
    referenceNumber: row.reference_number as string,
    amountClaimed: Number(row.amount_claimed),
    paidOn: row.paid_on as string,
    submittedAt: row.created_at as string,
    reviewedAt: (row.reviewed_at as string | null) ?? null,
    rejectionReason: status === 'rejected' ? ((row.review_note as string | null) ?? null) : null,
  };
}

export async function latestManualReceipt(
  kind: ManualPaymentKind,
  transactionId: string
): Promise<ManualReceiptSummary | null> {
  const { data } = await createServiceClient()
    .from('manual_payment_receipts')
    .select(RECEIPT_SUMMARY_SELECT)
    .eq('kind', kind)
    .eq('transaction_id', transactionId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ? toManualReceiptSummary(data as Record<string, unknown>) : null;
}

/** Under review, or approved and still being applied: money in flight either way. */
const OPEN_RECEIPT_FILTER = 'status.eq.submitted,and(status.eq.approved,outcome.is.null)';

export async function hasOpenManualReceipt(
  kind: ManualPaymentKind,
  transactionId: string
): Promise<boolean> {
  const { data, error } = await createServiceClient()
    .from('manual_payment_receipts')
    .select('id')
    .eq('kind', kind)
    .eq('transaction_id', transactionId)
    .or(OPEN_RECEIPT_FILTER)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return Boolean(data);
}

/** One receipt waiting on the pending payment, plus one approval still being applied. */
const MAX_OPEN_RECEIPTS_PER_BOOKING = 2;

/** Booking ids (of the given ones) with a parking receipt under review. */
export async function bookingsWithManualReceiptUnderReview(
  bookingIds: string[]
): Promise<Set<string>> {
  if (bookingIds.length === 0) return new Set();
  const { data, error } = await createServiceClient()
    .from('manual_payment_receipts')
    .select('booking_id')
    .eq('kind', 'parking_booking')
    .or(OPEN_RECEIPT_FILTER)
    .in('booking_id', bookingIds)
    .limit(bookingIds.length * MAX_OPEN_RECEIPTS_PER_BOOKING);
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((row) => String(row.booking_id)));
}

type BookingListRow = { id: unknown; status?: unknown };

export function awaitingPaymentBookingIds(rows: BookingListRow[]): string[] {
  return rows.filter((row) => row.status === 'PENDING_PAYMENT').map((row) => String(row.id));
}

/** Adds `parking_payment_under_review: true` to rows whose guest sent a receipt being checked. */
export async function markParkingPaymentsUnderReview<T extends BookingListRow>(
  rows: T[],
  lookup: (bookingIds: string[]) => Promise<Set<string>> = bookingsWithManualReceiptUnderReview
): Promise<Array<T & { parking_payment_under_review?: true }>> {
  // A label only: a failed lookup must not break the bookings list or detail page.
  const underReview = await lookup(awaitingPaymentBookingIds(rows)).catch((error) => {
    console.error('[manualPaymentDetails] receipt review flag lookup failed', error);
    return new Set<string>();
  });
  return rows.map((row) =>
    underReview.has(String(row.id)) ? { ...row, parking_payment_under_review: true as const } : row
  );
}

export async function orgHasManualReceiptUnderReview(organizationId: string): Promise<boolean> {
  const { data, error } = await createServiceClient()
    .from('manual_payment_receipts')
    .select('id')
    .eq('kind', 'org_subscription')
    .eq('organization_id', organizationId)
    .or(OPEN_RECEIPT_FILTER)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return Boolean(data);
}

/** Org payment rows with a receipt under review (the sweep must not expire them). */
export async function orgTransactionsUnderReview(transactionIds: string[]): Promise<Set<string>> {
  if (transactionIds.length === 0) return new Set();
  const { data, error } = await createServiceClient()
    .from('manual_payment_receipts')
    .select('transaction_id')
    .eq('kind', 'org_subscription')
    .or(OPEN_RECEIPT_FILTER)
    .in('transaction_id', transactionIds)
    .limit(transactionIds.length);
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((row) => String(row.transaction_id)));
}

/**
 * Billing cron: an approved plan receipt whose payment was applied later (retry cron) or whose
 * outcome write failed would stay open forever and hold the org's billing. Settle it from the
 * ledger row once that row is applied or kept as credit.
 */
export async function settleStrandedOrgReceipts(): Promise<number> {
  const db = createServiceClient();
  const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { data: receipts, error } = await db
    .from('manual_payment_receipts')
    .select('id, transaction_id')
    .eq('kind', 'org_subscription')
    .eq('status', 'approved')
    .is('outcome', null)
    .lte('reviewed_at', tenMinutesAgo)
    .limit(50);
  if (error) throw new Error(error.message);
  if (!receipts?.length) return 0;

  const { data: txns, error: txnError } = await db
    .from('org_payment_transactions')
    .select('id, applied, review_reason')
    .in(
      'id',
      receipts.map((row) => String(row.transaction_id))
    )
    .eq('status', 'paid')
    .limit(receipts.length);
  if (txnError) throw new Error(txnError.message);
  const outcomeByTxn = new Map<string, 'confirmed' | 'kept_as_credit'>();
  for (const txn of txns ?? []) {
    if (txn.applied === true) outcomeByTxn.set(String(txn.id), 'confirmed');
    else if (
      txn.applied === false &&
      !String(txn.review_reason ?? '').startsWith('fulfillment_error')
    ) {
      outcomeByTxn.set(String(txn.id), 'kept_as_credit');
    }
  }

  let settled = 0;
  for (const receipt of receipts) {
    const outcome = outcomeByTxn.get(String(receipt.transaction_id));
    if (!outcome) continue;
    const { error: updateError } = await db
      .from('manual_payment_receipts')
      .update({ outcome })
      .eq('id', receipt.id)
      .eq('status', 'approved')
      .is('outcome', null);
    if (updateError) throw new Error(updateError.message);
    settled += 1;
  }
  return settled;
}
