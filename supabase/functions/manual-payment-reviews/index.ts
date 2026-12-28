/**
 * manual-payment-reviews — super-admin queue for bank transfer / e-wallet receipts (issue #857).
 *
 * GET  ?status=submitted|approved|rejected|all&kind=parking_booking|org_subscription&cursor=
 *      Paginated list (waiting receipts oldest first, the rest newest first), plus the number
 *      waiting for review.
 * GET  ?id=<receiptId>  One receipt with a 10-minute signed link to the file.
 * POST { action: 'approve', receiptId, amountReceived, note? }   (step-up)
 * POST { action: 'reject', receiptId, reason }                   (step-up)
 *
 * Approve runs the same fulfillment PayMongo uses; reject restarts the payer's payment window
 * and tells them why. Both are written to the super-admin audit and the org activity log.
 */

import { jsonResponse, jsonSuccess, readJsonBody } from '../_shared/httpResponse.ts';
import {
  approveManualPayment,
  ManualPaymentError,
  rejectManualPayment,
  signedReceiptUrl,
} from '../_shared/manualPayments.ts';
import {
  encodeReviewCursor,
  isManualPaymentKind,
  reviewCursorFilter,
} from '../_shared/manualPaymentReceipt.ts';
import { createServiceClient } from '../_shared/orgAuth.ts';
import { serveSuperAdmin } from '../_shared/serveEdge.ts';
import { logSuperAdminAction } from '../_shared/superAdminAudit.ts';
import { requireSuperAdminStepUp } from '../_shared/superAdminVerification.ts';

const PAGE_SIZE = 25;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES = new Set(['submitted', 'approved', 'rejected']);

const RECEIPT_SELECT = `id, kind, transaction_id, organization_id, booking_id, submitted_by, storage_path,
  mime_type, file_size_bytes, reference_number, amount_expected, amount_claimed, paid_on,
  payer_note, status, amount_received, outcome, reviewed_by, reviewed_at, review_note, created_at`;

type Row = Record<string, unknown>;

function errorBody(req: Request, message: string, status: number, code: string): Response {
  return jsonResponse(req, { success: false, error: message, code }, status);
}

async function hydrate(rows: Row[]) {
  const sb = createServiceClient();
  const orgIds = [...new Set(rows.map((r) => String(r.organization_id)))];
  const bookingIds = [
    ...new Set(
      rows
        .map((r) => r.booking_id)
        .filter(Boolean)
        .map(String)
    ),
  ];
  const userIds = [
    ...new Set(
      rows
        .flatMap((r) => [r.submitted_by, r.reviewed_by])
        .filter(Boolean)
        .map(String)
    ),
  ];

  const [orgs, bookings, users] = await Promise.all([
    orgIds.length
      ? sb.from('organizations').select('id, name, slug').in('id', orgIds).limit(orgIds.length)
      : Promise.resolve({ data: [] as Row[] }),
    bookingIds.length
      ? sb
          .from('guest_submissions')
          .select(
            'id, status, primary_guest_name, guest_email, parking_id, parking_check_in_date, parking_check_out_date'
          )
          .in('id', bookingIds)
          .limit(bookingIds.length)
      : Promise.resolve({ data: [] as Row[] }),
    Promise.all(
      userIds.map(async (id) => {
        const { data } = await sb.auth.admin.getUserById(id);
        return [id, data?.user?.email ?? null] as const;
      })
    ),
  ]);

  const parkingIds = [
    ...new Set(
      (bookings.data ?? [])
        .map((b) => b.parking_id)
        .filter(Boolean)
        .map(String)
    ),
  ];
  const { data: parkings } = parkingIds.length
    ? await sb
        .from('parkings')
        .select('id, name, slug, slot_label, tower')
        .in('id', parkingIds)
        .limit(parkingIds.length)
    : { data: [] as Row[] };

  const orgById = new Map((orgs.data ?? []).map((o) => [String(o.id), o]));
  const bookingById = new Map((bookings.data ?? []).map((b) => [String(b.id), b]));
  const parkingById = new Map((parkings ?? []).map((p) => [String(p.id), p]));
  const emailById = new Map(users);

  return rows.map((r) => {
    const org = orgById.get(String(r.organization_id));
    const booking = r.booking_id ? bookingById.get(String(r.booking_id)) : undefined;
    const parking = booking?.parking_id ? parkingById.get(String(booking.parking_id)) : undefined;
    return {
      id: r.id as string,
      kind: r.kind as string,
      transactionId: r.transaction_id as string,
      status: r.status as string,
      outcome: (r.outcome as string | null) ?? null,
      amountExpected: Number(r.amount_expected),
      amountClaimed: Number(r.amount_claimed),
      amountReceived: r.amount_received == null ? null : Number(r.amount_received),
      referenceNumber: r.reference_number as string,
      paidOn: r.paid_on as string,
      payerNote: (r.payer_note as string | null) ?? null,
      reviewNote: (r.review_note as string | null) ?? null,
      mimeType: r.mime_type as string,
      fileSizeBytes: Number(r.file_size_bytes),
      createdAt: r.created_at as string,
      reviewedAt: (r.reviewed_at as string | null) ?? null,
      payerEmail: r.submitted_by ? (emailById.get(String(r.submitted_by)) ?? null) : null,
      reviewerEmail: r.reviewed_by ? (emailById.get(String(r.reviewed_by)) ?? null) : null,
      organization: org
        ? { id: String(org.id), name: String(org.name ?? ''), slug: String(org.slug ?? '') }
        : null,
      booking: booking
        ? {
            id: String(booking.id),
            status: String(booking.status ?? ''),
            guestName: (booking.primary_guest_name as string | null) ?? null,
            checkInDate: (booking.parking_check_in_date as string | null) ?? null,
            checkOutDate: (booking.parking_check_out_date as string | null) ?? null,
            parkingLabel: parking
              ? [parking.slot_label, parking.tower].filter(Boolean).join(' · ') ||
                String(parking.name ?? '')
              : null,
          }
        : null,
    };
  });
}

serveSuperAdmin('manual-payment-reviews', async (req, user) => {
  const sb = createServiceClient();

  if (req.method === 'GET') {
    const url = new URL(req.url);
    const id = url.searchParams.get('id')?.trim() ?? '';
    if (id) {
      if (!UUID_RE.test(id)) return errorBody(req, 'Receipt not found', 404, 'not_found');
      const { data, error } = await sb
        .from('manual_payment_receipts')
        .select(RECEIPT_SELECT)
        .eq('id', id)
        .maybeSingle();
      if (error) return errorBody(req, error.message, 500, 'db_error');
      if (!data) return errorBody(req, 'Receipt not found', 404, 'not_found');
      const [receipt] = await hydrate([data as Row]);
      const fileUrl = await signedReceiptUrl(String((data as Row).storage_path));
      return jsonSuccess(req, { receipt: { ...receipt, fileUrl } });
    }

    const status = url.searchParams.get('status')?.trim() || 'submitted';
    const kind = url.searchParams.get('kind')?.trim() || 'all';
    const cursor = url.searchParams.get('cursor')?.trim() || null;

    const ascending = status === 'submitted';
    let query = sb
      .from('manual_payment_receipts')
      .select(RECEIPT_SELECT)
      .order('created_at', { ascending })
      .order('id', { ascending })
      .limit(PAGE_SIZE + 1);
    if (STATUSES.has(status)) query = query.eq('status', status);
    if (isManualPaymentKind(kind)) query = query.eq('kind', kind);
    if (cursor) {
      const after = reviewCursorFilter(cursor, ascending);
      if (!after) return errorBody(req, 'Invalid cursor', 400, 'invalid_cursor');
      query = query.or(after);
    }
    const { data, error } = await query;
    if (error) return errorBody(req, error.message, 500, 'db_error');

    let pendingQuery = sb
      .from('manual_payment_receipts')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'submitted');
    if (isManualPaymentKind(kind)) pendingQuery = pendingQuery.eq('kind', kind);
    const { count: pendingCount } = await pendingQuery;

    const rows = (data ?? []) as Row[];
    const page = rows.slice(0, PAGE_SIZE);
    return jsonSuccess(req, {
      receipts: await hydrate(page),
      nextCursor:
        rows.length > PAGE_SIZE && page.length > 0
          ? encodeReviewCursor({
              created_at: String(page[page.length - 1].created_at),
              id: String(page[page.length - 1].id),
            })
          : null,
      pendingCount: pendingCount ?? 0,
    });
  }

  if (req.method !== 'POST') return errorBody(req, 'Method not allowed', 405, 'method');

  const stepUp = await requireSuperAdminStepUp(req, user, 'manual_payment_review');
  if (stepUp) return stepUp;

  const body = await readJsonBody(req);
  const action = String(body.action ?? '');
  const receiptId = String(body.receiptId ?? '').trim();
  if (!UUID_RE.test(receiptId)) return errorBody(req, 'Receipt not found', 404, 'not_found');
  const reviewer = { id: user.id, email: user.email ?? '' };

  try {
    if (action === 'approve') {
      const result = await approveManualPayment({
        receiptId,
        amountReceived: body.amountReceived,
        note: body.note,
        reviewer,
        req,
      });
      await logSuperAdminAction(user, {
        action: 'platform.manual_payment_approved',
        targetType: 'manual_payment_receipt',
        targetId: receiptId,
        summary: `Approved a payment receipt (${result.outcome})`,
        metadata: { outcome: result.outcome },
      });
      return jsonSuccess(req, result);
    }
    if (action === 'reject') {
      const result = await rejectManualPayment({ receiptId, reason: body.reason, reviewer, req });
      await logSuperAdminAction(user, {
        action: 'platform.manual_payment_rejected',
        targetType: 'manual_payment_receipt',
        targetId: receiptId,
        summary: 'Rejected a payment receipt',
      });
      return jsonSuccess(req, result);
    }
    return errorBody(req, 'Unknown action', 400, 'unknown_action');
  } catch (err) {
    if (err instanceof ManualPaymentError) {
      return errorBody(req, err.message, err.status, err.code);
    }
    throw err;
  }
});
