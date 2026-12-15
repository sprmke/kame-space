-- Ops alert notification claim lease.
--
-- Claiming notification ownership used to write `last_notified_at` before sending. A failed
-- rollback or a crashed worker then suppressed retries for the tier interval. Separate the
-- expiring claim from delivery completion: `last_notified_at` is written only after a channel
-- succeeds, and `notify_claim_id` / `notify_claim_expires_at` let a later run take over an
-- abandoned claim while releasing only the claim it owns.

ALTER TABLE public.ops_alerts
  ADD COLUMN IF NOT EXISTS notify_claim_id text,
  ADD COLUMN IF NOT EXISTS notify_claim_expires_at timestamptz;

COMMENT ON COLUMN public.ops_alerts.notify_claim_id IS
  'Claim token for an in-flight notification send; cleared on completion or failure.';
COMMENT ON COLUMN public.ops_alerts.notify_claim_expires_at IS
  'When an in-flight notification claim becomes available for another invocation.';
COMMENT ON COLUMN public.ops_alerts.last_notified_at IS
  'Last time any channel successfully delivered. Re-notify is throttled per tier.';
