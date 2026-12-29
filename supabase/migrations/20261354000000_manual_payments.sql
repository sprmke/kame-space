-- Manual payments while PayMongo is off (issue #857).
-- Plan: docs/workflow/in-progress/manual-payments-paymongo-fallback.md
--
-- 1. A platform switch for PayMongo (off by default) plus the Kame Space accounts payers send
--    money to when it is off.
-- 2. One receipts table for every manual payment (parking reservations, org plan billing), so the
--    super admin has one review queue. The ledger rows themselves stay `pending` while a receipt
--    is under review; approval runs the same fulfillment code PayMongo uses.
-- 3. A private bucket for receipts and payee QR codes (service role only, signed URLs to read).

ALTER TABLE public.platform_payment_settings
  ADD COLUMN IF NOT EXISTS paymongo_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS manual_payment_accounts JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS manual_payment_instructions TEXT;

ALTER TABLE public.platform_payment_settings
  DROP CONSTRAINT IF EXISTS platform_payment_settings_manual_accounts_array;
ALTER TABLE public.platform_payment_settings
  ADD CONSTRAINT platform_payment_settings_manual_accounts_array
  CHECK (jsonb_typeof(manual_payment_accounts) = 'array');

COMMENT ON COLUMN public.platform_payment_settings.paymongo_enabled IS
  'When false, new parking and plan payments are manual (bank transfer or e-wallet receipt reviewed by a super admin). PayMongo webhooks for older checkouts still apply.';
COMMENT ON COLUMN public.platform_payment_settings.manual_payment_accounts IS
  'Kame Space payee accounts shown to payers: [{ id, type: gcash|maya|bank, label, accountName, accountNumber, qrPath? }].';

CREATE TABLE IF NOT EXISTS public.manual_payment_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind TEXT NOT NULL,
  transaction_id UUID NOT NULL,
  organization_id UUID NOT NULL REFERENCES public.organizations (id) ON DELETE CASCADE,
  booking_id UUID REFERENCES public.guest_submissions (id) ON DELETE SET NULL,
  submitted_by UUID REFERENCES auth.users (id) ON DELETE SET NULL,
  storage_path TEXT NOT NULL,
  file_sha256 TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL,
  reference_number TEXT NOT NULL,
  reference_normalized TEXT NOT NULL,
  amount_expected NUMERIC NOT NULL,
  amount_claimed NUMERIC NOT NULL,
  paid_on DATE NOT NULL,
  payer_note TEXT,
  status TEXT NOT NULL DEFAULT 'submitted',
  amount_received NUMERIC,
  outcome TEXT,
  reviewed_by UUID REFERENCES auth.users (id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  review_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT manual_payment_receipts_kind_check
    CHECK (kind IN ('parking_booking', 'org_subscription')),
  CONSTRAINT manual_payment_receipts_status_check
    CHECK (status IN ('submitted', 'approved', 'rejected')),
  CONSTRAINT manual_payment_receipts_outcome_check
    CHECK (outcome IS NULL OR outcome IN ('confirmed', 'needs_refund', 'kept_as_credit')),
  CONSTRAINT manual_payment_receipts_parking_booking_check
    CHECK (kind <> 'parking_booking' OR booking_id IS NOT NULL),
  CONSTRAINT manual_payment_receipts_amounts_check
    CHECK (amount_expected >= 0 AND amount_claimed > 0 AND (amount_received IS NULL OR amount_received > 0)),
  CONSTRAINT manual_payment_receipts_reference_length
    CHECK (char_length(reference_number) BETWEEN 4 AND 64),
  CONSTRAINT manual_payment_receipts_note_length
    CHECK (payer_note IS NULL OR char_length(payer_note) <= 500),
  CONSTRAINT manual_payment_receipts_review_note_length
    CHECK (review_note IS NULL OR char_length(review_note) <= 500)
);

COMMENT ON TABLE public.manual_payment_receipts IS
  'Bank transfer / e-wallet receipts for parking reservations and org plan billing while PayMongo is off. One submitted receipt per ledger row; a rejected receipt frees its reference and file hash.';

-- One open receipt per ledger row (double submit, two tabs). An approval still being applied
-- (approved, no outcome yet) counts as open, so its rollback to submitted can never collide.
CREATE UNIQUE INDEX IF NOT EXISTS manual_payment_receipts_one_open_per_txn_idx
  ON public.manual_payment_receipts (kind, transaction_id)
  WHERE status = 'submitted' OR (status = 'approved' AND outcome IS NULL);

-- The same transfer can't pay for two things.
CREATE UNIQUE INDEX IF NOT EXISTS manual_payment_receipts_reference_idx
  ON public.manual_payment_receipts (reference_normalized)
  WHERE status <> 'rejected';
CREATE UNIQUE INDEX IF NOT EXISTS manual_payment_receipts_file_idx
  ON public.manual_payment_receipts (file_sha256)
  WHERE status <> 'rejected';

CREATE INDEX IF NOT EXISTS idx_manual_payment_receipts_queue
  ON public.manual_payment_receipts (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_manual_payment_receipts_txn
  ON public.manual_payment_receipts (transaction_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_manual_payment_receipts_org
  ON public.manual_payment_receipts (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_manual_payment_receipts_booking
  ON public.manual_payment_receipts (booking_id)
  WHERE booking_id IS NOT NULL;

ALTER TABLE public.manual_payment_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.manual_payment_receipts FROM anon, authenticated;
GRANT ALL ON public.manual_payment_receipts TO service_role;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'manual-payments',
  'manual-payments',
  FALSE,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Service role full access to manual-payments" ON storage.objects;

CREATE POLICY "Service role full access to manual-payments"
  ON storage.objects FOR ALL TO service_role
  USING (bucket_id = 'manual-payments')
  WITH CHECK (bucket_id = 'manual-payments');
