/**
 * platform-payment-settings — Super-admin GET/PUT PayMongo rails + dunning config, the PayMongo
 * switch and the manual payment accounts (issue #857).
 *
 * POST multipart { action: 'upload_qr', accountId, file } stores a payee QR image and returns
 * its path; the PUT that follows saves the path on the account. A PUT that saves the accounts
 * also removes QR images older than a day that no saved account uses (#908).
 */

import { createServiceClient } from '../_shared/orgAuth.ts';
import {
  internalError,
  jsonError,
  jsonSuccess,
  readJsonBody,
  requireHttpMethod,
} from '../_shared/httpResponse.ts';
import { QR_URL_TTL_SEC, signManualPaymentAccounts } from '../_shared/manualPaymentDetails.ts';
import {
  listQrFiles,
  missingQrPaths,
  rawQrPaths,
  sweepUnusedQrFiles,
} from '../_shared/manualPaymentQrSweep.ts';
import { serveSuperAdmin } from '../_shared/serveEdge.ts';
import {
  ACCOUNT_ID_RE,
  fileTooLargeMessage,
  MANUAL_PAYMENTS_BUCKET,
  ManualPaymentInputError,
  MAX_INSTRUCTIONS_LENGTH,
  MAX_QR_BYTES,
  parseManualPaymentAccountsStrict,
  readManualPaymentAccounts,
  receiptExtension,
  type ReceiptMime,
  uploadExceeds,
  validateReceiptBytes,
} from '../_shared/manualPaymentReceipt.ts';
import { logEvent, resolveRequestId } from '../_shared/requestLog.ts';
import { logSuperAdminAction } from '../_shared/superAdminAudit.ts';
import { requireSuperAdminStepUp } from '../_shared/superAdminVerification.ts';

async function serialize(row: Record<string, unknown>) {
  const accounts = await signManualPaymentAccounts(
    readManualPaymentAccounts(row.manual_payment_accounts)
  );
  return {
    paymongoEnabled: row.paymongo_enabled === true,
    paymongoConfigured: Boolean(Deno.env.get('PAYMONGO_SECRET_KEY')?.trim()),
    manualPaymentAccounts: accounts,
    manualPaymentInstructions: (row.manual_payment_instructions as string | null) ?? '',
    enabledPaymentMethods: Array.isArray(row.enabled_payment_methods)
      ? row.enabled_payment_methods
      : [],
    enabledBanks: Array.isArray(row.enabled_banks) ? row.enabled_banks : [],
    renewalLinkLeadDays: Number(row.renewal_link_lead_days ?? 5),
    gracePeriodDays: Number(row.grace_period_days ?? 5),
    suspensionCancelDays: Number(row.suspension_cancel_days ?? 30),
    pendingCheckoutTtlHours: Number(row.pending_checkout_ttl_hours ?? 24),
    updatedAt: row.updated_at as string,
  };
}

serveSuperAdmin('platform-payment-settings', async (req, user) => {
  const stepUp = await requireSuperAdminStepUp(req, user, 'platform_payment_settings');
  if (stepUp) return stepUp;

  const supabase = createServiceClient();

  if (req.method === 'GET') {
    const { data, error } = await supabase
      .from('platform_payment_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();
    if (error) return jsonError(req, error.message, 500);
    if (!data) return jsonError(req, 'Payment settings not initialized', 500);
    return jsonSuccess(req, { settings: await serialize(data as Record<string, unknown>) });
  }

  if (req.method === 'POST') {
    if (uploadExceeds(req, MAX_QR_BYTES)) {
      return jsonError(req, fileTooLargeMessage(MAX_QR_BYTES), 413);
    }
    const form = await req.formData().catch(() => null);
    if (!form || form.get('action') !== 'upload_qr') return jsonError(req, 'Unknown action');
    const accountId = String(form.get('accountId') ?? '')
      .trim()
      .toLowerCase();
    const file = form.get('file');
    if (!ACCOUNT_ID_RE.test(accountId)) return jsonError(req, 'Account id is invalid');
    if (!(file instanceof File) || file.size === 0) return jsonError(req, 'Attach the QR image');
    if (file.size > MAX_QR_BYTES) return jsonError(req, fileTooLargeMessage(MAX_QR_BYTES), 413);
    const bytes = new Uint8Array(await file.arrayBuffer());
    let mime: ReceiptMime;
    try {
      mime = validateReceiptBytes(bytes, MAX_QR_BYTES);
    } catch (err) {
      if (err instanceof ManualPaymentInputError) return jsonError(req, err.message);
      throw err;
    }
    if (mime !== 'image/png' && mime !== 'image/jpeg' && mime !== 'image/webp') {
      return jsonError(req, 'Upload the QR as a PNG, JPG or WebP image');
    }
    const suffix = crypto.randomUUID().slice(0, 8);
    const qrPath = `qr/${accountId}-${suffix}.${receiptExtension(mime)}`;
    const { error: uploadError } = await supabase.storage
      .from(MANUAL_PAYMENTS_BUCKET)
      .upload(qrPath, bytes, { contentType: mime, upsert: false, cacheControl: '31536000' });
    if (uploadError) throw internalError('Could not save the QR image', 'qr_upload_failed');
    const { data: signed } = await supabase.storage
      .from(MANUAL_PAYMENTS_BUCKET)
      .createSignedUrl(qrPath, QR_URL_TTL_SEC);
    return jsonSuccess(req, { qrPath, qrUrl: signed?.signedUrl ?? null });
  }

  if (req.method === 'PUT' || req.method === 'PATCH') {
    requireHttpMethod(req, req.method);
    const body = await readJsonBody(req);

    const patch: Record<string, unknown> = { updated_by: user.id };
    if (typeof body.paymongoEnabled === 'boolean') {
      if (body.paymongoEnabled && !Deno.env.get('PAYMONGO_SECRET_KEY')?.trim()) {
        return jsonError(req, 'PayMongo keys are not set on the server yet');
      }
      patch.paymongo_enabled = body.paymongoEnabled;
    }
    if (body.manualPaymentAccounts !== undefined) {
      try {
        patch.manual_payment_accounts = parseManualPaymentAccountsStrict(
          body.manualPaymentAccounts
        );
      } catch (err) {
        if (err instanceof ManualPaymentInputError) return jsonError(req, err.message);
        throw err;
      }
      if (rawQrPaths(patch.manual_payment_accounts).length > 0) {
        const files = await listQrFiles(supabase.storage.from(MANUAL_PAYMENTS_BUCKET));
        if (missingQrPaths(patch.manual_payment_accounts, files).length > 0) {
          return jsonError(req, 'A QR image is no longer stored. Upload it again, then save.');
        }
      }
    }
    if (body.manualPaymentInstructions !== undefined) {
      const text =
        typeof body.manualPaymentInstructions === 'string'
          ? body.manualPaymentInstructions.trim()
          : '';
      if (text.length > MAX_INSTRUCTIONS_LENGTH) {
        return jsonError(req, `Instructions must be ${MAX_INSTRUCTIONS_LENGTH} characters or less`);
      }
      patch.manual_payment_instructions = text || null;
    }
    if (Array.isArray(body.enabledPaymentMethods)) {
      patch.enabled_payment_methods = body.enabledPaymentMethods.filter(
        (m: unknown) => typeof m === 'string'
      );
    }
    if (Array.isArray(body.enabledBanks)) {
      patch.enabled_banks = body.enabledBanks.filter((b: unknown) => typeof b === 'string');
    }
    if (body.renewalLinkLeadDays != null) {
      const days = Number(body.renewalLinkLeadDays);
      if (!Number.isFinite(days) || days < 0 || days > 30) {
        return jsonError(req, 'renewalLinkLeadDays must be 0–30');
      }
      patch.renewal_link_lead_days = days;
    }
    if (body.gracePeriodDays != null) {
      const days = Number(body.gracePeriodDays);
      if (!Number.isFinite(days) || days < 0 || days > 30) {
        return jsonError(req, 'gracePeriodDays must be 0–30');
      }
      patch.grace_period_days = days;
    }
    if (body.suspensionCancelDays != null) {
      const days = Number(body.suspensionCancelDays);
      if (!Number.isInteger(days) || days < 1 || days > 365) {
        return jsonError(req, 'suspensionCancelDays must be 1–365');
      }
      patch.suspension_cancel_days = days;
    }
    if (body.pendingCheckoutTtlHours != null) {
      const hours = Number(body.pendingCheckoutTtlHours);
      if (!Number.isInteger(hours) || hours < 1 || hours > 168) {
        return jsonError(req, 'pendingCheckoutTtlHours must be 1–168');
      }
      patch.pending_checkout_ttl_hours = hours;
    }

    const { data, error } = await supabase
      .from('platform_payment_settings')
      .update(patch)
      .eq('id', 1)
      .select('*')
      .single();
    if (error) return jsonError(req, error.message, 500);

    if (patch.manual_payment_accounts !== undefined) {
      const loadSavedQrPaths = async () => {
        const { data: latest, error: readError } = await supabase
          .from('platform_payment_settings')
          .select('manual_payment_accounts')
          .eq('id', 1)
          .single();
        if (readError) throw new Error(readError.message);
        return rawQrPaths(latest?.manual_payment_accounts);
      };
      try {
        await sweepUnusedQrFiles(supabase.storage.from(MANUAL_PAYMENTS_BUCKET), loadSavedQrPaths);
      } catch (err) {
        logEvent('warn', {
          fn: 'platform-payment-settings',
          requestId: resolveRequestId(req),
          event: 'qr_sweep_failed',
          meta: {
            message: (err as { message?: unknown } | null)?.message ?? String(err),
          },
        });
      }
    }

    await logSuperAdminAction(user, {
      action: 'platform.payment_settings_update',
      targetType: 'platform',
      targetId: 'platform_payment_settings',
      summary: 'Updated platform payment settings',
      metadata: {
        changed: Object.keys(patch).filter((k) => k !== 'updated_by'),
        ...(typeof patch.paymongo_enabled === 'boolean'
          ? { paymongo_enabled: patch.paymongo_enabled }
          : {}),
      },
    });

    return jsonSuccess(req, { settings: await serialize(data as Record<string, unknown>) });
  }

  return jsonError(req, 'Method not allowed', 405);
});
