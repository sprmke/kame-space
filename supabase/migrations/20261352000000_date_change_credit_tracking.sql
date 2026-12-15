-- Track reschedule payment credit without overwriting received payments.
-- Received cash stays in down_payment / guest_balance_paid_amount; a guest
-- approval records how much old credit applies to the new charges and how much
-- excess is retained (not refunded) so balance math can cap stay credit.

ALTER TABLE public.guest_submissions
  ADD COLUMN IF NOT EXISTS date_change_applied_credit_php NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS date_change_retained_excess_php NUMERIC(12, 2);

ALTER TABLE public.guest_submissions
  DROP CONSTRAINT IF EXISTS guest_submissions_date_change_applied_credit_nonnegative;
ALTER TABLE public.guest_submissions
  ADD CONSTRAINT guest_submissions_date_change_applied_credit_nonnegative
  CHECK (date_change_applied_credit_php IS NULL OR date_change_applied_credit_php >= 0);

ALTER TABLE public.guest_submissions
  DROP CONSTRAINT IF EXISTS guest_submissions_date_change_retained_excess_nonnegative;
ALTER TABLE public.guest_submissions
  ADD CONSTRAINT guest_submissions_date_change_retained_excess_nonnegative
  CHECK (date_change_retained_excess_php IS NULL OR date_change_retained_excess_php >= 0);

COMMENT ON COLUMN public.guest_submissions.date_change_applied_credit_php IS
  'Old received payments applied to the new charges after a guest date change approval. Received payment fields stay unchanged.';
COMMENT ON COLUMN public.guest_submissions.date_change_retained_excess_php IS
  'Old payment credit above the voucher-adjusted new stay total on a date change approval. Not refunded and not credited.';
