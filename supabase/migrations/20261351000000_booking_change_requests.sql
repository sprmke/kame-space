-- Date change requests (Reschedulable cancellation policy).
-- Plan: docs/workflow/for-testing/reschedulable-cancellation-policy.md §4.2-4.4
--
-- A Date change policy is non-refundable, but the guest may move the stay once
-- before a deadline. The host approves every change. This migration adds the
-- booking counters and a generic request table so STAY-01 can reuse it later.

-- Booking counters -----------------------------------------------------------

ALTER TABLE public.guest_submissions
  ADD COLUMN IF NOT EXISTS guest_date_change_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS date_change_fee_php NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS date_change_requested_at TIMESTAMPTZ;

ALTER TABLE public.guest_submissions
  DROP CONSTRAINT IF EXISTS guest_submissions_date_change_count_nonnegative;
ALTER TABLE public.guest_submissions
  ADD CONSTRAINT guest_submissions_date_change_count_nonnegative
  CHECK (guest_date_change_count >= 0);

ALTER TABLE public.guest_submissions
  DROP CONSTRAINT IF EXISTS guest_submissions_date_change_fee_nonnegative;
ALTER TABLE public.guest_submissions
  ADD CONSTRAINT guest_submissions_date_change_fee_nonnegative
  CHECK (date_change_fee_php >= 0);

CREATE INDEX IF NOT EXISTS idx_guest_submissions_date_change_requested
  ON public.guest_submissions (property_id, date_change_requested_at DESC)
  WHERE date_change_requested_at IS NOT NULL;

COMMENT ON COLUMN public.guest_submissions.guest_date_change_count IS
  'Approved guest-initiated date changes. Capped at 1 in the request service.';
COMMENT ON COLUMN public.guest_submissions.date_change_fee_php IS
  'Change fee from a partial Date change tier, added to the guest balance.';
COMMENT ON COLUMN public.guest_submissions.date_change_requested_at IS
  'Denormalized for the bookings list badge and filter, like cancellation_requested_at.';

-- Request table --------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.booking_change_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.guest_submissions (id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES public.properties (id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'date_change' CHECK (kind IN ('date_change')),
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'approved', 'declined', 'withdrawn', 'expired', 'superseded')),
  from_check_in TEXT NOT NULL,
  from_check_out TEXT NOT NULL,
  to_check_in TEXT NOT NULL,
  to_check_out TEXT NOT NULL,
  quote JSONB NOT NULL DEFAULT '{}'::jsonb,
  approved_total_php NUMERIC(12, 2),
  approved_fee_php NUMERIC(12, 2),
  guest_note TEXT,
  host_message TEXT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ,
  resolved_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT booking_change_requests_guest_note_length CHECK (
    guest_note IS NULL OR char_length(guest_note) <= 500
  ),
  CONSTRAINT booking_change_requests_host_message_length CHECK (
    host_message IS NULL OR char_length(host_message) <= 500
  ),
  CONSTRAINT booking_change_requests_approved_total_nonnegative CHECK (
    approved_total_php IS NULL OR approved_total_php >= 0
  ),
  CONSTRAINT booking_change_requests_approved_fee_nonnegative CHECK (
    approved_fee_php IS NULL OR approved_fee_php >= 0
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS booking_change_requests_one_open_per_booking
  ON public.booking_change_requests (booking_id)
  WHERE status = 'open';

CREATE INDEX IF NOT EXISTS idx_booking_change_requests_property
  ON public.booking_change_requests (property_id, requested_at DESC);

COMMENT ON TABLE public.booking_change_requests IS
  'Guest date change requests under a Date change policy. One open request per booking. Writes go through edge functions only.';

ALTER TABLE public.booking_change_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Scoped property members can read change requests"
  ON public.booking_change_requests;
CREATE POLICY "Scoped property members can read change requests"
  ON public.booking_change_requests
  FOR SELECT
  TO authenticated
  USING (private.user_can_access_guest_submission_property(property_id));

CREATE OR REPLACE FUNCTION public.set_booking_change_requests_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  new.updated_at = now();
  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS trg_booking_change_requests_updated_at
  ON public.booking_change_requests;
CREATE TRIGGER trg_booking_change_requests_updated_at
  BEFORE UPDATE ON public.booking_change_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.set_booking_change_requests_updated_at();

-- Notification types ---------------------------------------------------------

ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check CHECK (
  type IN (
    'booking_pending_review',
    'booking_ready_for_checkin',
    'booking_ready_for_checkout',
    'booking_sd_refund_due',
    'booking_gaf_auto_approved',
    'booking_pet_auto_approved',
    'booking_parking_matched',
    'parking_cancelled_by_host',
    'parking_request_cancelled',
    'parking_payment_expired',
    'parking_endorsement_failed',
    'inbox_new_message',
    'calendar_sync_failing',
    'calendar_conflict',
    'booking_external_imported',
    'booking_guest_form_completed',
    'booking_cancellation_requested',
    'booking_cancellation_request_resolved',
    'booking_cancelled_by_guest',
    'booking_refund_due',
    'booking_date_change_requested',
    'booking_date_change_resolved',
    'smart_pricing_updated',
    'property_settings_copied',
    'analytics_review_updated',
    'review_received',
    'review_due',
    'review_response_received',
    'maintenance_guest_reported',
    'guest_request_submitted',
    'booking_help_requested',
    'booking_receipt_uploaded',
    'booking_trip_viewed',
    'marketing_plan_ready',
    'marketing_item_due',
    'marketing_opportunity_urgent',
    'marketing_publish_held',
    'marketing_publish_failed',
    'billing_notice'
  )
);
