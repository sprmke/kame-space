import { supabase } from '@/lib/supabase/client';

export type ManualPaymentKind = 'parking_booking' | 'org_subscription';
export type ManualReceiptStatus = 'submitted' | 'approved' | 'rejected';

export const MANUAL_PAYMENT_ACCOUNT_TYPES = ['gcash', 'maya', 'bank'] as const;
export type ManualPaymentAccountType = (typeof MANUAL_PAYMENT_ACCOUNT_TYPES)[number];

export const MANUAL_ACCOUNT_TYPE_LABELS: Record<ManualPaymentAccountType, string> = {
  gcash: 'GCash',
  maya: 'Maya',
  bank: 'Bank',
};

export type ManualPaymentAccount = {
  id: string;
  type: ManualPaymentAccountType;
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
  status: ManualReceiptStatus;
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

const MAX_RECEIPT_BYTES = 10 * 1024 * 1024;
export const RECEIPT_UPLOAD_FAILED = 'Could not upload your receipt. Try again.';
const RECEIPT_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
];

export const RECEIPT_ACCEPT = [...RECEIPT_MIME_TYPES, '.heic', '.heif'].join(',');

const RECEIPT_TYPES = new Set(RECEIPT_MIME_TYPES);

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

export type SubmitManualPaymentInput = {
  kind: ManualPaymentKind;
  transactionId: string;
  reference: string;
  paidOn: string;
  amount: number;
  note?: string;
  file: File;
};

export async function submitManualPayment(
  input: SubmitManualPaymentInput
): Promise<{ receipt: ManualReceiptSummary }> {
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Sign in again to upload your receipt.');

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
  };
  if (!res.ok || !json.success || !json.data) {
    throw new Error(json.error ?? RECEIPT_UPLOAD_FAILED);
  }
  return json.data;
}
