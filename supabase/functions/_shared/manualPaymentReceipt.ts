/**
 * Pure helpers for manual payments (issue #857): payee account parsing, receipt file checks and
 * reference normalization. No DB, no env, so they are unit tested directly.
 */

export type ManualPaymentKind = 'parking_booking' | 'org_subscription';

export const MANUAL_PAYMENT_KINDS: readonly ManualPaymentKind[] = [
  'parking_booking',
  'org_subscription',
];

export function isManualPaymentKind(value: string): value is ManualPaymentKind {
  return (MANUAL_PAYMENT_KINDS as readonly string[]).includes(value);
}

export type ManualPaymentAccountType = 'gcash' | 'maya' | 'bank';

export type ManualPaymentAccount = {
  id: string;
  type: ManualPaymentAccountType;
  /** Bank or wallet name shown to the payer, e.g. "GCash" or "BPI". */
  label: string;
  accountName: string;
  accountNumber: string;
  /** Object path in the private `manual-payments` bucket. */
  qrPath: string | null;
};

export const MANUAL_PAYMENTS_BUCKET = 'manual-payments';
export const MAX_MANUAL_ACCOUNTS = 6;
export const MAX_RECEIPT_BYTES = 10 * 1024 * 1024;
export const MAX_QR_BYTES = 2 * 1024 * 1024;
export const MAX_INSTRUCTIONS_LENGTH = 600;

const ACCOUNT_TYPES = new Set<ManualPaymentAccountType>(['gcash', 'maya', 'bank']);
export const ACCOUNT_ID_RE = /^[a-z0-9-]{4,40}$/;
const QR_PATH_RE = /^qr\/[a-z0-9-]{4,40}-[a-f0-9]{8}\.(?:png|jpg|webp)$/;

export class ManualPaymentInputError extends Error {
  code: string;
  constructor(message: string, code = 'invalid_input') {
    super(message);
    this.code = code;
  }
}

function collapseSpaces(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function cleanText(value: unknown, max: number): string {
  return collapseSpaces(value).slice(0, max);
}

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_RECEIPT_AGE_DAYS = 60;

function manilaDay(at: number): string {
  return new Date(at + MANILA_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Lenient read for display: drops malformed entries instead of failing the whole payment page.
 */
export function readManualPaymentAccounts(raw: unknown): ManualPaymentAccount[] {
  if (!Array.isArray(raw)) return [];
  const out: ManualPaymentAccount[] = [];
  for (const entry of raw) {
    try {
      out.push(parseManualPaymentAccount(entry));
    } catch {
      // Skip: a bad row must not hide the good ones.
    }
    if (out.length >= MAX_MANUAL_ACCOUNTS) break;
  }
  return out;
}

/** Strict parse for the super-admin save. Throws ManualPaymentInputError with a usable message. */
export function parseManualPaymentAccount(entry: unknown): ManualPaymentAccount {
  if (!entry || typeof entry !== 'object') {
    throw new ManualPaymentInputError('Each account needs a type, name and number');
  }
  const row = entry as Record<string, unknown>;
  const id = cleanText(row.id, 40).toLowerCase();
  const type = cleanText(row.type, 10).toLowerCase() as ManualPaymentAccountType;
  const label = cleanText(row.label, 40);
  const accountName = collapseSpaces(row.accountName);
  const accountNumber = collapseSpaces(row.accountNumber);
  const qrPathRaw = row.qrPath == null ? '' : cleanText(row.qrPath, 120);

  if (!ACCOUNT_ID_RE.test(id)) throw new ManualPaymentInputError('Account id is invalid');
  if (!ACCOUNT_TYPES.has(type)) {
    throw new ManualPaymentInputError('Account type must be GCash, Maya or bank');
  }
  if (!label) throw new ManualPaymentInputError('Add the bank or wallet name');
  if (!accountName) throw new ManualPaymentInputError('Add the account name');
  if (accountName.length > 80) {
    throw new ManualPaymentInputError('Account name can be at most 80 characters');
  }
  if (!/^[0-9A-Za-z -]{4,40}$/.test(accountNumber)) {
    throw new ManualPaymentInputError('Account number can only use letters, digits and spaces');
  }
  if (qrPathRaw && !QR_PATH_RE.test(qrPathRaw)) {
    throw new ManualPaymentInputError('QR image path is invalid');
  }
  return { id, type, label, accountName, accountNumber, qrPath: qrPathRaw || null };
}

export function parseManualPaymentAccountsStrict(raw: unknown): ManualPaymentAccount[] {
  if (!Array.isArray(raw)) throw new ManualPaymentInputError('Accounts must be a list');
  if (raw.length > MAX_MANUAL_ACCOUNTS) {
    throw new ManualPaymentInputError(`Add at most ${MAX_MANUAL_ACCOUNTS} accounts`);
  }
  const accounts = raw.map(parseManualPaymentAccount);
  const ids = new Set(accounts.map((a) => a.id));
  if (ids.size !== accounts.length) throw new ManualPaymentInputError('Account ids must be unique');
  return accounts;
}

/**
 * Reference numbers are compared without case, spaces, dashes or dots, so "1234 5678" and
 * "1234-5678" are the same transfer.
 */
export function normalizeReference(value: string): string {
  return value.toUpperCase().replace(/[\s\-._/]/g, '');
}

export function validateReference(value: unknown): { reference: string; normalized: string } {
  const reference = collapseSpaces(value);
  const normalized = normalizeReference(reference);
  if (normalized.length < 4 || reference.length > 64 || !/^[0-9A-Z]+$/.test(normalized)) {
    throw new ManualPaymentInputError(
      'Enter the reference number from your receipt (letters and digits)',
      'invalid_reference'
    );
  }
  return { reference, normalized };
}

/** `YYYY-MM-DD`, not in the future and at most `MAX_RECEIPT_AGE_DAYS` calendar days back (Manila),
 * so an old receipt cannot be passed off as a new payment. */
export function validatePaidOn(value: unknown, now: Date = new Date()): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    throw new ManualPaymentInputError('Enter the date you paid', 'invalid_paid_on');
  }
  const [year, month, day] = raw.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    throw new ManualPaymentInputError('Enter the date you paid', 'invalid_paid_on');
  }
  if (raw > manilaDay(now.getTime())) {
    throw new ManualPaymentInputError(
      'The payment date cannot be in the future',
      'invalid_paid_on'
    );
  }
  if (raw < manilaDay(now.getTime() - MAX_RECEIPT_AGE_DAYS * DAY_MS)) {
    throw new ManualPaymentInputError('The payment date is too old', 'invalid_paid_on');
  }
  return raw;
}

export function validateAmountClaimed(value: unknown): number {
  const amount = typeof value === 'number' ? value : Number(String(value ?? '').trim());
  const rounded = Math.round(amount * 100) / 100;
  if (!Number.isFinite(rounded) || rounded <= 0 || rounded > 10_000_000) {
    throw new ManualPaymentInputError('Enter the amount you sent', 'invalid_amount');
  }
  return rounded;
}

export type ReceiptMime =
  'image/jpeg' | 'image/png' | 'image/webp' | 'image/heic' | 'application/pdf';

const EXTENSION_BY_MIME: Record<ReceiptMime, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'application/pdf': 'pdf',
};

export function receiptExtension(mime: ReceiptMime): string {
  return EXTENSION_BY_MIME[mime];
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(start, start + length));
}

/**
 * Detects the real file type from its first bytes. The browser-sent mime type is never trusted.
 */
export function sniffReceiptMime(bytes: Uint8Array): ReceiptMime | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && ascii(bytes, 1, 3) === 'PNG' && bytes[4] === 0x0d && bytes[5] === 0x0a) {
    return 'image/png';
  }
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') return 'image/webp';
  if (ascii(bytes, 0, 5) === '%PDF-') return 'application/pdf';
  if (ascii(bytes, 4, 4) === 'ftyp') {
    const brand = ascii(bytes, 8, 4);
    if (['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1'].includes(brand)) {
      return 'image/heic';
    }
  }
  return null;
}

const FORM_OVERHEAD_BYTES = 64 * 1024;

export function fileTooLargeMessage(maxBytes: number): string {
  return `The file is too large (max ${Math.round(maxBytes / (1024 * 1024))} MB)`;
}

/** True when the declared body is bigger than the file limit, checked before the body is read. */
export function uploadExceeds(req: Request, maxBytes: number): boolean {
  const declared = Number(req.headers.get('content-length') ?? '');
  return Number.isFinite(declared) && declared > maxBytes + FORM_OVERHEAD_BYTES;
}

export function validateReceiptBytes(bytes: Uint8Array, maxBytes = MAX_RECEIPT_BYTES): ReceiptMime {
  if (bytes.length === 0) {
    throw new ManualPaymentInputError('Attach a photo or PDF of your receipt', 'missing_file');
  }
  if (bytes.length > maxBytes) {
    throw new ManualPaymentInputError(fileTooLargeMessage(maxBytes), 'file_too_large');
  }
  const mime = sniffReceiptMime(bytes);
  if (!mime) {
    throw new ManualPaymentInputError('Upload a JPG, PNG, WebP, HEIC or PDF file', 'invalid_file');
  }
  return mime;
}

export async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Amount check on approve: the platform never confirms less than it charged. */
export function amountCoversExpected(received: number, expected: number): boolean {
  return Math.round(received * 100) >= Math.round(expected * 100);
}

// ─── Review queue paging ───────────────────────────────────────────────────────

const CURSOR_TS_RE = /^\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:\d{2})$/;
const CURSOR_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function encodeReviewCursor(row: { created_at: string; id: string }): string {
  return `${row.created_at}|${row.id}`;
}

/** PostgREST `or` filter for the rows after the cursor, ordered by (created_at, id). Null when
 * the cursor is malformed, so a tampered value never reaches the filter string. */
export function reviewCursorFilter(cursor: string, ascending: boolean): string | null {
  const [createdAt, id] = cursor.split('|');
  if (!createdAt || !id || !CURSOR_TS_RE.test(createdAt) || !CURSOR_ID_RE.test(id)) return null;
  const op = ascending ? 'gt' : 'lt';
  return `created_at.${op}."${createdAt}",and(created_at.eq."${createdAt}",id.${op}.${id})`;
}
