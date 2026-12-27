/**
 * Manual payments while PayMongo is off (issue #857).
 *
 * The payer sends money to a Kame Space account, then uploads the receipt and its reference.
 * The ledger row (`parking_payment_transactions` / `org_payment_transactions`) stays `pending`
 * with `provider = 'manual'` while the receipt is under review; the payment clock is paused.
 * A super admin approves (runs the same fulfillment PayMongo uses) or rejects (restarts the
 * clock so the payer can upload again).
 *
 * Plan: docs/workflow/in-progress/manual-payments-paymongo-fallback.md
 */

import { buildActorContext, logActivity, type ActorContext } from './activityLog.ts';
import { createServiceClient } from './orgAuth.ts';
import {
  amountCoversExpected,
  MANUAL_PAYMENTS_BUCKET,
  ManualPaymentInputError,
  type ManualPaymentKind,
  receiptExtension,
  sha256Hex,
  validateAmountClaimed,
  validatePaidOn,
  validateReceiptBytes,
  validateReference,
} from './manualPaymentReceipt.ts';
import { notifyOrgBillingSafe } from './orgBillingNotify.ts';
import { fulfillOrgSubscriptionPayment } from './orgPaymentFulfillment.ts';
import { parkingBroadcastTtlMs } from './parkingBroadcast.ts';
import { sendParkingManualPaymentRejectedEmail } from './parkingBroadcastEmail.ts';
import { fulfillParkingPayment } from './parkingPaymentOrchestrator.ts';
import {
  hasOpenManualReceipt,
  type ManualReceiptStatus,
  type ManualReceiptSummary,
  RECEIPT_SUMMARY_SELECT,
  toManualReceiptSummary,
} from './manualPaymentDetails.ts';
import { getPlatformPaymentSettings } from './platformPaymentSettings.ts';
import { raiseOpsAlertAfterResponse, resolveOpsAlert } from './ops/opsAlert.ts';
import { resolvePublicGuestAppOrigin } from './publicAppOrigin.ts';

export type ManualReceiptOutcome = 'confirmed' | 'needs_refund' | 'kept_as_credit';

export class ManualPaymentError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 400, code = 'manual_payment_error') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const RECEIPT_URL_TTL_SEC = 10 * 60;

// ─── Target (the ledger row a receipt pays for) ────────────────────────────────

export type ManualPaymentTarget = {
  kind: ManualPaymentKind;
  transactionId: string;
  organizationId: string;
  bookingId: string | null;
  parkingId: string | null;
  amountExpected: number;
  status: string;
  provider: string;
};

export async function loadManualPaymentTarget(
  kind: ManualPaymentKind,
  transactionId: string
): Promise<ManualPaymentTarget | null> {
  const sb = createServiceClient();
  if (kind === 'parking_booking') {
    const { data } = await sb
      .from('parking_payment_transactions')
      .select('id, booking_id, parking_id, organization_id, guest_charge_total, status, provider')
      .eq('id', transactionId)
      .maybeSingle();
    if (!data) return null;
    return {
      kind,
      transactionId,
      organizationId: String(data.organization_id),
      bookingId: String(data.booking_id),
      parkingId: (data.parking_id as string | null) ?? null,
      amountExpected: Number(data.guest_charge_total),
      status: String(data.status),
      provider: String(data.provider),
    };
  }
  const { data } = await sb
    .from('org_payment_transactions')
    .select('id, organization_id, amount, status, provider')
    .eq('id', transactionId)
    .maybeSingle();
  if (!data) return null;
  return {
    kind,
    transactionId,
    organizationId: String(data.organization_id),
    bookingId: null,
    parkingId: null,
    amountExpected: Number(data.amount),
    status: String(data.status),
    provider: String(data.provider),
  };
}

function cleanNote(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, 500) : null;
}

// ─── Clock helpers ─────────────────────────────────────────────────────────────

function mmDdYyyyToIso(value: string): string {
  const [mm, dd, yyyy] = value.split('-');
  return mm && dd && yyyy ? `${yyyy}-${mm}-${dd}` : '';
}

/** Fresh parking payment deadline: the same length a claim gets. */
async function restartParkingPaymentWindow(bookingId: string): Promise<string | null> {
  const sb = createServiceClient();
  const { data: booking } = await sb
    .from('guest_submissions')
    .select('parking_check_in_date, check_in_date')
    .eq('id', bookingId)
    .maybeSingle();
  const checkIn = String(booking?.parking_check_in_date ?? booking?.check_in_date ?? '');
  const ttlMs = checkIn ? parkingBroadcastTtlMs(mmDdYyyyToIso(checkIn)) : 60 * 60_000;
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();
  const { data } = await sb
    .from('guest_submissions')
    .update({ parking_payment_expires_at: expiresAt, updated_at: new Date().toISOString() })
    .eq('id', bookingId)
    .eq('status', 'PENDING_PAYMENT')
    .select('id')
    .maybeSingle();
  return data ? expiresAt : null;
}

async function restartOrgCheckoutWindow(transactionId: string): Promise<void> {
  const settings = await getPlatformPaymentSettings();
  const expiresAt = new Date(
    Date.now() + Math.max(1, settings.pendingCheckoutTtlHours) * 60 * 60 * 1000
  ).toISOString();
  await createServiceClient()
    .from('org_payment_transactions')
    .update({ expires_at: expiresAt })
    .eq('id', transactionId)
    .eq('status', 'pending');
}

function reviewQueueUrl(): string {
  return `${resolvePublicGuestAppOrigin(null)}/admin/pricing/payment-reviews`;
}

function opsAlertKey(receiptId: string): string {
  return `manual_payment_review:${receiptId}`;
}

function uniqueViolation(error: { code?: string; message?: string } | null): string | null {
  if (!error || error.code !== '23505') return null;
  const message = error.message ?? '';
  if (message.includes('reference_idx')) return 'duplicate_reference';
  if (message.includes('file_idx')) return 'duplicate_file';
  if (message.includes('one_open_per_txn')) return 'already_submitted';
  return 'duplicate';
}

// ─── Submit ────────────────────────────────────────────────────────────────────

export type SubmitManualPaymentInput = {
  target: ManualPaymentTarget;
  submittedBy: { id: string; email?: string | null };
  file: { bytes: Uint8Array<ArrayBuffer> };
  reference: unknown;
  paidOn: unknown;
  amountClaimed: unknown;
  note?: unknown;
  actor: ActorContext;
};

/**
 * Stores the receipt and pauses the payment clock. The caller has already checked that the
 * submitter owns the booking / organization.
 */
export async function submitManualPayment(
  input: SubmitManualPaymentInput
): Promise<ManualReceiptSummary> {
  const { target } = input;
  if (target.provider !== 'manual') {
    throw new ManualPaymentError('This payment is not a bank transfer payment', 409, 'not_manual');
  }
  if (target.status !== 'pending') {
    throw new ManualPaymentError(
      'This payment is no longer open. If you already sent the money, contact support with your reference number.',
      409,
      'not_pending'
    );
  }

  let reference: { reference: string; normalized: string };
  let paidOn: string;
  let amountClaimed: number;
  let mime: ReturnType<typeof validateReceiptBytes>;
  try {
    reference = validateReference(input.reference);
    paidOn = validatePaidOn(input.paidOn);
    amountClaimed = validateAmountClaimed(input.amountClaimed);
    mime = validateReceiptBytes(input.file.bytes);
  } catch (err) {
    if (err instanceof ManualPaymentInputError) {
      throw new ManualPaymentError(err.message, 400, err.code);
    }
    throw err;
  }
  const note = cleanNote(input.note);

  const sb = createServiceClient();

  if (target.kind === 'parking_booking') {
    const { data: booking } = await sb
      .from('guest_submissions')
      .select('status, parking_id')
      .eq('id', target.bookingId)
      .maybeSingle();
    if (!booking || booking.status !== 'PENDING_PAYMENT') {
      throw new ManualPaymentError(
        'This request is no longer waiting for payment. If you already paid, contact support.',
        409,
        'not_awaiting_payment'
      );
    }
    if (String(booking.parking_id ?? '') !== String(target.parkingId ?? '')) {
      throw new ManualPaymentError(
        'This payment is no longer open. Refresh the page.',
        409,
        'stale'
      );
    }
  }

  if (await hasOpenManualReceipt(target.kind, target.transactionId)) {
    throw new ManualPaymentError(
      'Your receipt is already being checked.',
      409,
      'already_submitted'
    );
  }

  const fileSha256 = await sha256Hex(input.file.bytes);
  const receiptId = crypto.randomUUID();
  const storagePath = `receipts/${target.kind}/${target.transactionId}/${receiptId}.${receiptExtension(mime)}`;

  const { error: uploadError } = await sb.storage
    .from(MANUAL_PAYMENTS_BUCKET)
    .upload(storagePath, input.file.bytes, {
      contentType: mime,
      upsert: false,
      cacheControl: '31536000',
    });
  if (uploadError) {
    console.error('[manualPayments] receipt upload failed:', uploadError.message);
    throw new ManualPaymentError('Could not save your receipt. Try again.', 500, 'upload_failed');
  }

  const { data: inserted, error: insertError } = await sb
    .from('manual_payment_receipts')
    .insert({
      id: receiptId,
      kind: target.kind,
      transaction_id: target.transactionId,
      organization_id: target.organizationId,
      booking_id: target.bookingId,
      submitted_by: input.submittedBy.id,
      storage_path: storagePath,
      file_sha256: fileSha256,
      mime_type: mime,
      file_size_bytes: input.file.bytes.length,
      reference_number: reference.reference,
      reference_normalized: reference.normalized,
      amount_expected: target.amountExpected,
      amount_claimed: amountClaimed,
      paid_on: paidOn,
      payer_note: note,
      status: 'submitted',
    })
    .select(RECEIPT_SUMMARY_SELECT)
    .single();

  if (insertError || !inserted) {
    await sb.storage.from(MANUAL_PAYMENTS_BUCKET).remove([storagePath]);
    const dup = uniqueViolation(insertError);
    if (dup === 'duplicate_reference') {
      throw new ManualPaymentError(
        'This reference number was already used for another payment.',
        409,
        dup
      );
    }
    if (dup === 'duplicate_file') {
      throw new ManualPaymentError(
        'This receipt was already uploaded for another payment.',
        409,
        dup
      );
    }
    if (dup) {
      throw new ManualPaymentError(
        'Your receipt is already being checked.',
        409,
        'already_submitted'
      );
    }
    console.error('[manualPayments] receipt insert failed:', insertError?.message);
    throw new ManualPaymentError('Could not save your receipt. Try again.', 500, 'insert_failed');
  }

  // Pause the clock: no release, expiry or suspension while a person checks the money.
  if (target.kind === 'parking_booking') {
    await sb
      .from('guest_submissions')
      .update({ parking_payment_expires_at: null, updated_at: new Date().toISOString() })
      .eq('id', target.bookingId)
      .eq('status', 'PENDING_PAYMENT');
  } else {
    await sb
      .from('org_payment_transactions')
      .update({ expires_at: null })
      .eq('id', target.transactionId)
      .eq('status', 'pending');
  }

  await logActivity({
    action:
      target.kind === 'parking_booking'
        ? 'parking.manual_payment_submitted'
        : 'billing.manual_payment_submitted',
    organizationId: target.organizationId,
    parkingId: target.parkingId ?? undefined,
    scope: target.kind === 'parking_booking' ? 'parking' : 'org',
    actor: input.actor,
    targetType: target.kind === 'parking_booking' ? 'parking_booking' : 'subscription',
    targetId: target.bookingId ?? target.organizationId,
    targetLabel: target.kind === 'parking_booking' ? 'a parking booking' : 'the organization',
    metadata: { amount: Math.round(amountClaimed), receipt_id: receiptId },
  });

  await raiseOpsAlertAfterResponse({
    key: opsAlertKey(receiptId),
    tier: 'p2',
    source: 'edge',
    title: 'Payment receipt to review',
    summary: `${target.kind === 'parking_booking' ? 'Parking reservation' : 'Plan billing'}: PHP ${Math.round(target.amountExpected).toLocaleString('en-PH')} expected`,
    links: { review: reviewQueueUrl() },
  });

  return toManualReceiptSummary(inserted as Record<string, unknown>);
}

// ─── Review (super admin) ──────────────────────────────────────────────────────

type ReceiptRow = {
  id: string;
  kind: ManualPaymentKind;
  transaction_id: string;
  organization_id: string;
  booking_id: string | null;
  status: ManualReceiptStatus;
  amount_expected: number | string;
  amount_claimed: number | string;
  reference_number: string;
  submitted_by: string | null;
};

async function loadReceipt(receiptId: string): Promise<ReceiptRow> {
  const { data, error } = await createServiceClient()
    .from('manual_payment_receipts')
    .select(
      'id, kind, transaction_id, organization_id, booking_id, status, amount_expected, amount_claimed, reference_number, submitted_by'
    )
    .eq('id', receiptId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new ManualPaymentError('Receipt not found', 404, 'not_found');
  return data as ReceiptRow;
}

async function claimReceipt(
  receiptId: string,
  from: ManualReceiptStatus,
  patch: Record<string, unknown>
): Promise<boolean> {
  const { data, error } = await createServiceClient()
    .from('manual_payment_receipts')
    .update(patch)
    .eq('id', receiptId)
    .eq('status', from)
    .select('id')
    .maybeSingle();
  if (error) throw new Error(error.message);
  return Boolean(data);
}

async function receiptParkingId(receipt: ReceiptRow): Promise<string | undefined> {
  if (receipt.kind !== 'parking_booking') return undefined;
  const target = await loadManualPaymentTarget(receipt.kind, receipt.transaction_id);
  return target?.parkingId ?? undefined;
}

export type ReviewActor = { id: string; email: string };

export async function approveManualPayment(input: {
  receiptId: string;
  amountReceived: unknown;
  note?: unknown;
  reviewer: ReviewActor;
  req?: Request | null;
}): Promise<{ outcome: ManualReceiptOutcome }> {
  const receipt = await loadReceipt(input.receiptId);
  if (receipt.status !== 'submitted') {
    throw new ManualPaymentError('This receipt was already reviewed.', 409, 'already_reviewed');
  }
  const amountReceived = Number(input.amountReceived);
  const expected = Number(receipt.amount_expected);
  if (!Number.isFinite(amountReceived) || amountReceived <= 0) {
    throw new ManualPaymentError('Enter the amount you received', 400, 'invalid_amount');
  }
  if (!amountCoversExpected(amountReceived, expected)) {
    throw new ManualPaymentError(
      'The amount received is less than what is due. Reject it, refund what arrived, and ask the payer to send the full amount.',
      400,
      'amount_short'
    );
  }
  const note = cleanNote(input.note);
  const reviewedAt = new Date().toISOString();

  const claimed = await claimReceipt(receipt.id, 'submitted', {
    status: 'approved',
    amount_received: Math.round(amountReceived * 100) / 100,
    reviewed_by: input.reviewer.id,
    reviewed_at: reviewedAt,
    review_note: note,
  });
  if (!claimed) {
    throw new ManualPaymentError('This receipt was already reviewed.', 409, 'already_reviewed');
  }

  let outcome: ManualReceiptOutcome;
  try {
    outcome =
      receipt.kind === 'parking_booking'
        ? await applyParkingApproval(receipt, reviewedAt)
        : await applyOrgApproval(receipt, reviewedAt, input.reviewer.id);
  } catch (err) {
    console.error('[manualPayments] approve fulfillment failed:', err);
    // Only undo when nothing moved yet; a half-applied approval must not be retried blindly.
    const untouched = await ledgerStillAwaitingPayment(receipt).catch(() => false);
    const reopened =
      untouched &&
      (await claimReceipt(receipt.id, 'approved', {
        status: 'submitted',
        amount_received: null,
        reviewed_by: null,
        reviewed_at: null,
        review_note: null,
      }).catch(() => false));
    if (!reopened) {
      await raiseOpsAlertAfterResponse({
        key: `${opsAlertKey(receipt.id)}:apply-failed`,
        tier: 'p1',
        source: 'edge',
        title: 'Payment approval stopped part way',
        summary: `Receipt ${receipt.id} is marked approved but applying it failed. Check the booking or plan by hand.`,
        links: { review: reviewQueueUrl() },
      });
      throw new ManualPaymentError(
        'Approval stopped part way. The team was alerted; do not approve it again.',
        500,
        'apply_partial'
      );
    }
    throw new ManualPaymentError(
      'Approval could not be applied. Nothing changed, try again.',
      500,
      'apply_failed'
    );
  }

  await saveApprovalOutcome(receipt.id, outcome);

  await logActivity({
    action:
      receipt.kind === 'parking_booking'
        ? 'parking.manual_payment_approved'
        : 'billing.manual_payment_approved',
    organizationId: receipt.organization_id,
    parkingId: await receiptParkingId(receipt),
    scope: receipt.kind === 'parking_booking' ? 'parking' : 'org',
    actor: buildActorContext('dashboard', { superAdmin: input.reviewer }, input.req ?? null),
    targetType: receipt.kind === 'parking_booking' ? 'parking_booking' : 'subscription',
    targetId: receipt.booking_id ?? receipt.organization_id,
    targetLabel: receipt.kind === 'parking_booking' ? 'a parking booking' : 'the organization',
    metadata: { amount: Math.round(amountReceived), outcome, receipt_id: receipt.id },
  });
  if (outcome === 'needs_refund') {
    await raiseOpsAlertAfterResponse({
      key: `${opsAlertKey(receipt.id)}:refund`,
      tier: 'p1',
      source: 'edge',
      title: 'Parking payment approved after the slot was released',
      summary: `Receipt ${receipt.id} was approved but the reservation could not be confirmed. Refund the guest from Parking payouts.`,
      links: { review: reviewQueueUrl() },
    });
  }
  await resolveOpsAlert(opsAlertKey(receipt.id), 'Approved');

  return { outcome };
}

/** True while the ledger row (and for parking, the booking) is still waiting for this money. */
async function ledgerStillAwaitingPayment(receipt: ReceiptRow): Promise<boolean> {
  const sb = createServiceClient();
  const table =
    receipt.kind === 'parking_booking'
      ? 'parking_payment_transactions'
      : 'org_payment_transactions';
  const { data: txn, error } = await sb
    .from(table)
    .select('status')
    .eq('id', receipt.transaction_id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (txn?.status !== 'pending') return false;
  if (receipt.kind !== 'parking_booking') return true;
  const { data: booking, error: bookingError } = await sb
    .from('guest_submissions')
    .select('status')
    .eq('id', receipt.booking_id)
    .maybeSingle();
  if (bookingError) throw new Error(bookingError.message);
  return booking?.status === 'PENDING_PAYMENT';
}

/** The outcome closes the receipt; until it is written the receipt still counts as open. */
async function saveApprovalOutcome(receiptId: string, outcome: ManualReceiptOutcome) {
  const write = () =>
    createServiceClient().from('manual_payment_receipts').update({ outcome }).eq('id', receiptId);
  let { error } = await write();
  if (error) ({ error } = await write());
  if (!error) return;
  console.error('[manualPayments] approval outcome not saved:', error.message);
  await raiseOpsAlertAfterResponse({
    key: `${opsAlertKey(receiptId)}:outcome`,
    tier: 'p1',
    source: 'edge',
    title: 'Payment approved but its outcome was not saved',
    summary: `Receipt ${receiptId}: set outcome to ${outcome} by hand so billing and cancel work again.`,
    links: { review: reviewQueueUrl() },
  });
}

async function applyParkingApproval(
  receipt: ReceiptRow,
  paidAt: string
): Promise<ManualReceiptOutcome> {
  await fulfillParkingPayment({
    transactionId: receipt.transaction_id,
    providerReference: `manual:${receipt.id}`,
    paymentMethodType: 'manual',
    paidAt,
    rawPayload: { source: 'manual_receipt', receipt_id: receipt.id },
  });
  const sb = createServiceClient();
  const { data: txn, error: txnError } = await sb
    .from('parking_payment_transactions')
    .select('status, failure_reason')
    .eq('id', receipt.transaction_id)
    .maybeSingle();
  if (txnError) throw new Error(txnError.message);
  const { data: booking, error: bookingError } = await sb
    .from('guest_submissions')
    .select('status')
    .eq('id', receipt.booking_id)
    .maybeSingle();
  if (bookingError) throw new Error(bookingError.message);
  const confirmed =
    txn?.status === 'paid' &&
    !txn.failure_reason &&
    booking != null &&
    booking.status !== 'PENDING_PAYMENT' &&
    booking.status !== 'CANCELLED' &&
    booking.status !== 'PENDING_HOST_ACCEPTANCE';
  return confirmed ? 'confirmed' : 'needs_refund';
}

async function applyOrgApproval(
  receipt: ReceiptRow,
  paidAt: string,
  reviewerId: string
): Promise<ManualReceiptOutcome> {
  const result = await fulfillOrgSubscriptionPayment({
    transactionId: receipt.transaction_id,
    providerReference: `manual:${receipt.id}`,
    paymentMethodType: 'manual',
    paidAt,
    rawPayload: { source: 'manual_receipt', receipt_id: receipt.id },
    assignedByUserId: reviewerId,
    allowReopen: true,
  });
  if (result.applied) return 'confirmed';
  const { data: txn, error } = await createServiceClient()
    .from('org_payment_transactions')
    .select('status')
    .eq('id', receipt.transaction_id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (txn?.status === 'paid') return 'kept_as_credit';
  throw new Error(`org payment not applied: ${result.reason ?? 'unknown'}`);
}

export async function rejectManualPayment(input: {
  receiptId: string;
  reason: unknown;
  reviewer: ReviewActor;
  req?: Request | null;
}): Promise<{ rejected: true }> {
  const reason = typeof input.reason === 'string' ? input.reason.replace(/\s+/g, ' ').trim() : '';
  if (reason.length < 4 || reason.length > 500) {
    throw new ManualPaymentError(
      'Tell the payer what is wrong (4 to 500 characters)',
      400,
      'reason_required'
    );
  }
  const receipt = await loadReceipt(input.receiptId);
  if (receipt.status !== 'submitted') {
    throw new ManualPaymentError('This receipt was already reviewed.', 409, 'already_reviewed');
  }
  const claimed = await claimReceipt(receipt.id, 'submitted', {
    status: 'rejected',
    reviewed_by: input.reviewer.id,
    reviewed_at: new Date().toISOString(),
    review_note: reason,
  });
  if (!claimed) {
    throw new ManualPaymentError('This receipt was already reviewed.', 409, 'already_reviewed');
  }

  if (receipt.kind === 'parking_booking' && receipt.booking_id) {
    const expiresAt = await restartParkingPaymentWindow(receipt.booking_id);
    await notifyParkingGuestOfRejection(receipt.booking_id, reason, expiresAt);
  } else {
    await restartOrgCheckoutWindow(receipt.transaction_id);
    await notifyOrgBillingSafe({
      organizationId: receipt.organization_id,
      kind: 'manual_payment_rejected',
      params: { amountPhp: Number(receipt.amount_expected), reason },
      periodKey: receipt.id,
    });
  }

  await logActivity({
    action:
      receipt.kind === 'parking_booking'
        ? 'parking.manual_payment_rejected'
        : 'billing.manual_payment_rejected',
    organizationId: receipt.organization_id,
    parkingId: await receiptParkingId(receipt),
    scope: receipt.kind === 'parking_booking' ? 'parking' : 'org',
    actor: buildActorContext('dashboard', { superAdmin: input.reviewer }, input.req ?? null),
    targetType: receipt.kind === 'parking_booking' ? 'parking_booking' : 'subscription',
    targetId: receipt.booking_id ?? receipt.organization_id,
    targetLabel: receipt.kind === 'parking_booking' ? 'a parking booking' : 'the organization',
    metadata: { receipt_id: receipt.id },
  });
  await resolveOpsAlert(opsAlertKey(receipt.id), 'Rejected');

  return { rejected: true };
}

async function notifyParkingGuestOfRejection(
  bookingId: string,
  reason: string,
  expiresAt: string | null
): Promise<void> {
  try {
    const sb = createServiceClient();
    const { data: booking } = await sb
      .from('guest_submissions')
      .select(
        'guest_email, parking_id, parking_check_in_date, parking_check_out_date, check_in_date, check_out_date'
      )
      .eq('id', bookingId)
      .maybeSingle();
    const to = String(booking?.guest_email ?? '').trim();
    if (!booking?.parking_id || !to) return;
    const { data: parking } = await sb
      .from('parkings')
      .select('name, organization_id, residence_name, tower, level, slot_label')
      .eq('id', booking.parking_id)
      .maybeSingle();
    if (!parking) return;
    await sendParkingManualPaymentRejectedEmail({
      to,
      parking,
      checkInDate: String(booking.parking_check_in_date ?? booking.check_in_date ?? ''),
      checkOutDate: String(booking.parking_check_out_date ?? booking.check_out_date ?? ''),
      bookingId,
      reason,
      expiresAtIso: expiresAt,
    });
  } catch (err) {
    console.error(
      '[manualPayments] rejection email failed:',
      err instanceof Error ? err.message : err
    );
  }
}

/** Short-lived link for the reviewer. Never returned to payers or hosts. */
export async function signedReceiptUrl(storagePath: string): Promise<string | null> {
  const { data } = await createServiceClient()
    .storage.from(MANUAL_PAYMENTS_BUCKET)
    .createSignedUrl(storagePath, RECEIPT_URL_TTL_SEC);
  return data?.signedUrl ?? null;
}
