/**
 * submit-manual-payment — the payer uploads a bank transfer / e-wallet receipt while PayMongo is
 * off (issue #857).
 *
 * POST multipart/form-data:
 *   kind: 'parking_booking' | 'org_subscription'
 *   transactionId: the pending manual ledger row from create-parking-payment-checkout /
 *     create-org-subscription-checkout
 *   reference, paidOn (YYYY-MM-DD), amount, note?, file (JPG, PNG, WebP, HEIC or PDF, max 10 MB)
 *
 * Auth: parking, the guest who owns the booking (same rule as pay/cancel); plan billing, the
 * organization owner (same rule as checkout). Amounts are never taken from the body: the receipt
 * is checked against the amount snapshotted on the ledger row.
 */

import { type ActorContext, buildActorContext } from '../_shared/activityLog.ts';
import { jsonResponse, jsonSuccess, requireHttpMethod } from '../_shared/httpResponse.ts';
import {
  fileTooLargeMessage,
  isManualPaymentKind,
  MAX_RECEIPT_BYTES,
  uploadExceeds,
} from '../_shared/manualPaymentReceipt.ts';
import {
  loadManualPaymentTarget,
  ManualPaymentError,
  submitManualPayment,
} from '../_shared/manualPayments.ts';
import { createServiceClient, verifyOrgOwner } from '../_shared/orgAuth.ts';
import {
  assertParkingGuestOwnership,
  ParkingGuestOwnershipError,
} from '../_shared/parkingGuestOwnership.ts';
import { rateLimitGate } from '../_shared/rateLimit.ts';
import { serveAuthenticated } from '../_shared/serveEdge.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function errorBody(req: Request, message: string, status: number, code: string): Response {
  return jsonResponse(req, { success: false, error: message, code }, status);
}

serveAuthenticated('submit-manual-payment', async (req, user) => {
  requireHttpMethod(req, 'POST');

  // An upload is expensive to accept: a small per-user budget is plenty for honest retries.
  const limited = await rateLimitGate(req, {
    scope: 'submit-manual-payment',
    identity: `user:${user.id}`,
    limit: 10,
    windowSec: 3600,
  });
  if (limited) return limited;

  if (uploadExceeds(req, MAX_RECEIPT_BYTES)) {
    return errorBody(req, fileTooLargeMessage(MAX_RECEIPT_BYTES), 413, 'file_too_large');
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return errorBody(req, 'Send the receipt as a file upload', 400, 'invalid_body');
  }

  const kind = String(form.get('kind') ?? '').trim();
  const transactionId = String(form.get('transactionId') ?? '').trim();
  if (!isManualPaymentKind(kind) || !UUID_RE.test(transactionId)) {
    return errorBody(req, 'Payment not found', 404, 'not_found');
  }

  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return errorBody(req, 'Attach a photo or PDF of your receipt', 400, 'missing_file');
  }
  if (file.size > MAX_RECEIPT_BYTES) {
    return errorBody(req, fileTooLargeMessage(MAX_RECEIPT_BYTES), 413, 'file_too_large');
  }

  const target = await loadManualPaymentTarget(kind, transactionId);
  if (!target) return errorBody(req, 'Payment not found', 404, 'not_found');

  let actor: ActorContext;
  if (kind === 'parking_booking') {
    const supabase = createServiceClient();
    const { data: booking } = await supabase
      .from('guest_submissions')
      .select('id, guest_auth_user_id, guest_email')
      .eq('id', target.bookingId)
      .maybeSingle();
    if (!booking) return errorBody(req, 'Payment not found', 404, 'not_found');
    try {
      await assertParkingGuestOwnership(supabase, booking, { id: user.id, email: user.email });
    } catch (err) {
      if (err instanceof ParkingGuestOwnershipError) {
        // Same body as a missing payment: no existence leak.
        return errorBody(req, 'Payment not found', 404, 'not_found');
      }
      throw err;
    }
    actor = buildActorContext('public_form', { guest: { email: user.email ?? null } }, req);
  } else {
    await verifyOrgOwner(req, target.organizationId);
    actor = buildActorContext(
      'dashboard',
      { authUser: user, actorType: 'org_owner', role: 'owner' },
      req
    );
  }

  try {
    const receipt = await submitManualPayment({
      target,
      submittedBy: { id: user.id, email: user.email },
      file: { bytes: new Uint8Array(await file.arrayBuffer()) },
      reference: form.get('reference'),
      paidOn: form.get('paidOn'),
      amountClaimed: form.get('amount'),
      note: form.get('note'),
      actor,
    });
    return jsonSuccess(req, { receipt });
  } catch (err) {
    if (err instanceof ManualPaymentError) {
      return errorBody(req, err.message, err.status, err.code);
    }
    throw err;
  }
});
