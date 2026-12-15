-- Explicitly lock down the SECURITY DEFINER listing slug trigger functions after their
-- PL/pgSQL variable-clash fix. CREATE OR REPLACE keeps existing grants; these revokes
-- make the intent explicit and keep migration validation independent of history detection.

REVOKE ALL ON FUNCTION public.record_listing_slug_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.assert_listing_slug_not_redirect_reserved() FROM PUBLIC, anon, authenticated;
