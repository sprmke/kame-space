import { supabase } from '@/lib/supabase/client';

export type PaymentMode = 'online' | 'manual';
export type ManualPaymentKind = 'parking_booking' | 'org_subscription';

export type ManualPaymentAccount = {
  id: string;
  type: 'gcash' | 'maya' | 'bank';
  label: string;
  accountName: string;
  accountNumber: string;
  qrUrl: string | null;
};

export type ManualPaymentDetails = {
  accounts: ManualPaymentAccount[];
  instructions: string | null;
};

export type ManualReceiptSummary = {
  id: string;
  status: 'submitted' | 'approved' | 'rejected';
  referenceNumber: string;
  amountClaimed: number;
  paidOn: string;
  submittedAt: string;
  reviewedAt: string | null;
  rejectionReason: string | null;
};

/** What the checkout endpoints return while PayMongo is off. */
export type ManualCheckout = {
  transactionId: string;
  amountPhp: number;
  payment: ManualPaymentDetails;
  receipt: ManualReceiptSummary | null;
};

export const MAX_RECEIPT_BYTES = 10 * 1024 * 1024;
export const RECEIPT_ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf';

const RECEIPT_TYPES = new Set(RECEIPT_ACCEPT.split(','));

/** Client-side pre-check only; the server checks the file bytes again. */
export function receiptFileError(file: File): string | null {
  if (file.size === 0) return 'This file is empty.';
  if (file.size > MAX_RECEIPT_BYTES) return 'The file is too large (max 10 MB).';
  const heicByName = /\.(heic|heif)$/i.test(file.name);
  if (!RECEIPT_TYPES.has(file.type) && !heicByName) {
    return 'Upload a JPG, PNG, WebP, HEIC or PDF file.';
  }
  return null;
}

/** Today in Manila as YYYY-MM-DD. */
export function manilaToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(now);
}

export type SubmitManualPaymentInput = {
  kind: ManualPaymentKind;
  transactionId: string;
  reference: string;
  paidOn: string;
  amount: number;
  note?: string;
  file: File;
};

export class ManualPaymentSubmitError extends Error {
  readonly code: string | null;
  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'ManualPaymentSubmitError';
    this.code = code;
  }
}

export async function submitManualPayment(
  input: SubmitManualPaymentInput
): Promise<{ receipt: ManualReceiptSummary }> {
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ManualPaymentSubmitError('Sign in again to upload your receipt.', null);

  const body = new FormData();
  body.append('kind', input.kind);
  body.append('transactionId', input.transactionId);
  body.append('reference', input.reference);
  body.append('paidOn', input.paidOn);
  body.append('amount', String(input.amount));
  if (input.note) body.append('note', input.note);
  body.append('file', input.file);

  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL as string}/submit-manual-payment`, {
    method: 'POST',
    headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
    body,
  });
  const json = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    data?: { receipt: ManualReceiptSummary };
    error?: string;
    code?: string;
  };
  if (!res.ok || !json.success || !json.data) {
    throw new ManualPaymentSubmitError(
      json.error ?? 'Could not upload your receipt. Try again.',
      json.code ?? null
    );
  }
  return json.data;
}
