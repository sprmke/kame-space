-- A parking receipt always needs its booking (manual_payment_receipts_parking_booking_check), so
-- ON DELETE SET NULL could only fail with a CHECK error. NO ACTION keeps the money record, gives a
-- clear foreign key error, and still lets an organization delete cascade (checked at statement end).
ALTER TABLE public.manual_payment_receipts
  DROP CONSTRAINT IF EXISTS manual_payment_receipts_booking_id_fkey,
  ADD CONSTRAINT manual_payment_receipts_booking_id_fkey
    FOREIGN KEY (booking_id) REFERENCES public.guest_submissions (id);
