


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE EXTENSION IF NOT EXISTS "pg_cron" WITH SCHEMA "pg_catalog";






CREATE EXTENSION IF NOT EXISTS "pg_net" WITH SCHEMA "extensions";






CREATE SCHEMA IF NOT EXISTS "private";


ALTER SCHEMA "private" OWNER TO "postgres";


COMMENT ON SCHEMA "private" IS 'Non-exposed helpers used by RLS policies. Not part of the PostgREST API surface.';



COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pg_trgm" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE OR REPLACE FUNCTION "private"."user_can_access_ai_dashboard_assistant_org"("p_org_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organizations o
    WHERE o.id = p_org_id AND o.owner_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.organization_members om
    WHERE om.organization_id = p_org_id
      AND om.user_id = auth.uid()
      AND om.status = 'active'
  )
  OR EXISTS (
    SELECT 1 FROM public.property_members pm
    JOIN public.properties p ON p.id = pm.property_id
    WHERE p.organization_id = p_org_id
      AND pm.user_id = auth.uid()
      AND pm.status = 'active'
  );
$$;


ALTER FUNCTION "private"."user_can_access_ai_dashboard_assistant_org"("p_org_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."user_can_access_guest_submission"("p_property_id" "uuid", "p_parking_id" "uuid", "p_broadcast_org_id" "uuid" DEFAULT NULL::"uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'private', 'public', 'pg_temp'
    AS $$
  SELECT
    (p_property_id IS NOT NULL AND private.user_can_access_guest_submission_property(p_property_id))
    OR
    (p_parking_id IS NOT NULL AND private.user_can_access_guest_submission_parking(p_parking_id))
    OR
    (p_broadcast_org_id IS NOT NULL AND private.user_can_access_guest_submission_broadcast_org(p_broadcast_org_id));
$$;


ALTER FUNCTION "private"."user_can_access_guest_submission"("p_property_id" "uuid", "p_parking_id" "uuid", "p_broadcast_org_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."user_can_access_guest_submission_broadcast_org"("p_org_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organizations o
    WHERE o.id = p_org_id AND o.owner_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.organization_members om
    WHERE om.organization_id = p_org_id
      AND om.user_id = auth.uid()
      AND om.status = 'active'
  )
  OR EXISTS (
    SELECT 1 FROM public.parking_members pkm
    JOIN public.parkings pk ON pk.id = pkm.parking_id
    WHERE pk.organization_id = p_org_id
      AND pkm.user_id = auth.uid()
      AND pkm.status = 'active'
  );
$$;


ALTER FUNCTION "private"."user_can_access_guest_submission_broadcast_org"("p_org_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."user_can_access_guest_submission_parking"("p_parking_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.parkings pk
    JOIN public.organizations o ON o.id = pk.organization_id
    WHERE pk.id = p_parking_id AND o.owner_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.parkings pk
    JOIN public.organization_members om ON om.organization_id = pk.organization_id
    WHERE pk.id = p_parking_id
      AND om.user_id = auth.uid()
      AND om.status = 'active'
  )
  OR EXISTS (
    SELECT 1 FROM public.parking_members pkm
    WHERE pkm.parking_id = p_parking_id
      AND pkm.user_id = auth.uid()
      AND pkm.status = 'active'
  );
$$;


ALTER FUNCTION "private"."user_can_access_guest_submission_parking"("p_parking_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."user_can_access_guest_submission_property"("p_property_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.properties p
    JOIN public.organizations o ON o.id = p.organization_id
    WHERE p.id = p_property_id AND o.owner_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.properties p
    JOIN public.organization_members om ON om.organization_id = p.organization_id
    WHERE p.id = p_property_id
      AND om.user_id = auth.uid()
      AND om.status = 'active'
      AND (
        om.role_id IN ('ADMIN', 'OWNER', 'MANAGER')
        OR om.permissions @> '["bookings:view"]'::jsonb
      )
  )
  OR EXISTS (
    SELECT 1 FROM public.property_members pm
    WHERE pm.property_id = p_property_id
      AND pm.user_id = auth.uid()
      AND pm.status = 'active'
      AND (
        pm.role_id IN ('ADMIN', 'OWNER', 'MANAGER')
        OR pm.permissions @> '["bookings:view"]'::jsonb
      )
  );
$$;


ALTER FUNCTION "private"."user_can_access_guest_submission_property"("p_property_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."user_can_access_guest_web_conversation"("p_conversation_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.social_conversations sc
    WHERE sc.id = p_conversation_id
      AND sc.platform = 'web'
      AND sc.guest_user_id = auth.uid()
  );
$$;


ALTER FUNCTION "private"."user_can_access_guest_web_conversation"("p_conversation_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "private"."user_can_access_guest_web_conversation"("p_conversation_id" "uuid") IS 'Guest Realtime read access for their own web chat thread.';



CREATE OR REPLACE FUNCTION "private"."user_can_access_org_inbox"("p_org_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organizations o
    WHERE o.id = p_org_id AND o.owner_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.organization_members om
    WHERE om.organization_id = p_org_id
      AND om.user_id = auth.uid()
      AND om.status = 'active'
      AND om.role_id = 'ADMIN'
  );
$$;


ALTER FUNCTION "private"."user_can_access_org_inbox"("p_org_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "private"."user_can_access_org_inbox"("p_org_id" "uuid") IS 'Org inbox Realtime read access — owner or org ADMIN (org:inbox:view). Property-only members excluded.';



CREATE OR REPLACE FUNCTION "private"."user_can_access_org_notifications"("p_org_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organizations o
    WHERE o.id = p_org_id AND o.owner_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.organization_members om
    WHERE om.organization_id = p_org_id
      AND om.user_id = auth.uid()
      AND om.status = 'active'
  );
$$;


ALTER FUNCTION "private"."user_can_access_org_notifications"("p_org_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."user_can_access_org_support_tickets"("p_org_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organizations o
    WHERE o.id = p_org_id AND o.owner_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.organization_members om
    WHERE om.organization_id = p_org_id
      AND om.user_id = auth.uid()
      AND om.status = 'active'
  )
  OR EXISTS (
    SELECT 1 FROM public.property_members pm
    JOIN public.properties p ON p.id = pm.property_id
    WHERE p.organization_id = p_org_id
      AND pm.user_id = auth.uid()
      AND pm.status = 'active'
  );
$$;


ALTER FUNCTION "private"."user_can_access_org_support_tickets"("p_org_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."user_can_read_activity_broadcast"("p_topic" "text") RETURNS boolean
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'private', 'public', 'pg_temp'
    AS $_$
DECLARE
  v_raw TEXT := substring(p_topic FROM '^activity:org:(.+)$');
  v_org UUID;
BEGIN
  IF v_raw IS NULL
     OR v_raw !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN FALSE;
  END IF;
  v_org := v_raw::uuid;
  RETURN private.user_can_access_org_notifications(v_org);
END;
$_$;


ALTER FUNCTION "private"."user_can_read_activity_broadcast"("p_topic" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "private"."user_can_read_activity_broadcast"("p_topic" "text") IS 'RLS helper for realtime.messages — true when the current user may subscribe to the private activity:org:<uuid> Broadcast topic (org owner / active org member). Returns false on a malformed topic.';



CREATE OR REPLACE FUNCTION "public"."_gfm_rename_permission_id"("raw" "jsonb", "from_id" "text", "to_id" "text") RETURNS "jsonb"
    LANGUAGE "sql" IMMUTABLE
    AS $$
  SELECT COALESCE(
    (
      SELECT jsonb_agg(
        DISTINCT CASE WHEN value = from_id THEN to_id ELSE value END
      )
      FROM jsonb_array_elements_text(raw) AS value
    ),
    '[]'::jsonb
  );
$$;


ALTER FUNCTION "public"."_gfm_rename_permission_id"("raw" "jsonb", "from_id" "text", "to_id" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."_gfm_rename_permission_id"("raw" "jsonb", "from_id" "text", "to_id" "text") IS 'Replaces one permission id inside a JSONB array. Used for renamed team leaves.';



CREATE OR REPLACE FUNCTION "public"."activity_log_block_mutation"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $$
BEGIN
  IF current_setting('activity_log.allow_purge', true) = 'on' AND TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'activity_log is append-only (attempted %)', TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$;


ALTER FUNCTION "public"."activity_log_block_mutation"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."activity_log_block_mutation"() IS 'Rejects UPDATE / DELETE on activity_log. DELETE is allowed only when activity_log.allow_purge = ''on'' (set by the retention job).';



CREATE OR REPLACE FUNCTION "public"."activity_log_broadcast"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'realtime', 'pg_temp'
    AS $$
BEGIN
  -- realtime.send lands only on recent Supabase stacks; skip cleanly elsewhere.
  IF to_regprocedure('realtime.send(jsonb, text, text, boolean)') IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM realtime.send(
    jsonb_build_object(
      'id', NEW.id,
      'organization_id', NEW.organization_id,
      'property_id', NEW.property_id,
      'parking_id', NEW.parking_id,
      'scope', NEW.scope,
      'category', NEW.category,
      'severity', NEW.severity,
      'created_at', NEW.created_at
    ),
    'activity',
    'activity:org:' || NEW.organization_id::text,
    true  -- private topic — gated by the realtime.messages policy below
  );
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Audit completeness beats the live signal — never fail the INSERT.
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."activity_log_broadcast"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."activity_log_broadcast"() IS 'AFTER INSERT on activity_log — pushes a minimal (ids + category + severity) signal to the private Realtime topic activity:org:<organization_id>. Wrapped so it can never fail or slow the activity_log write.';



CREATE OR REPLACE FUNCTION "public"."activity_log_delete_net"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_org_id uuid;
  v_property_id uuid;
  v_parking_id uuid;
  v_scope text;
  v_action text;
  v_target_type text;
  v_label text;
  v_claims json;
  v_actor_user_id uuid;
  v_actor_email text;
BEGIN
  IF TG_TABLE_NAME = 'organizations' THEN
    v_org_id := OLD.id;
    v_scope := 'org';
    v_action := 'org.deleted';
    v_target_type := 'organization';
    v_label := OLD.name;
  ELSIF TG_TABLE_NAME = 'properties' THEN
    v_org_id := OLD.organization_id;
    v_property_id := OLD.id;
    v_scope := 'property';
    v_action := 'property.deleted';
    v_target_type := 'property';
    v_label := OLD.name;
  ELSIF TG_TABLE_NAME = 'parkings' THEN
    v_org_id := OLD.organization_id;
    v_parking_id := OLD.id;
    v_scope := 'parking';
    v_action := 'parking.deleted';
    v_target_type := 'parking';
    v_label := OLD.name;
  ELSE
    RETURN OLD;
  END IF;

  IF v_org_id IS NULL THEN
    RETURN OLD;
  END IF;

  v_claims := nullif(current_setting('request.jwt.claims', true), '')::json;
  BEGIN
    v_actor_user_id := (v_claims ->> 'sub')::uuid;
  EXCEPTION WHEN others THEN
    v_actor_user_id := NULL;
  END;
  IF v_actor_user_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = v_actor_user_id) THEN
    v_actor_user_id := NULL;
  END IF;
  v_actor_email := v_claims ->> 'email';

  INSERT INTO public.activity_log (
    organization_id, property_id, parking_id, scope,
    actor_type, actor_user_id, actor_email, actor_role,
    action, category, severity,
    target_type, target_id, target_label,
    summary, metadata, source
  )
  VALUES (
    v_org_id, v_property_id, v_parking_id, v_scope,
    'team_member', v_actor_user_id, v_actor_email, NULL,
    v_action, CASE WHEN v_scope = 'org' THEN 'org' ELSE v_scope END, 'destructive',
    v_target_type, OLD.id::text, v_label,
    'A ' || v_target_type || ' was deleted', '{"via":"db_trigger_net"}'::jsonb, 'db_trigger'
  );

  RETURN OLD;
EXCEPTION WHEN others THEN
  RAISE WARNING 'activity_log_delete_net failed (non-fatal): %', SQLERRM;
  RETURN OLD;
END;
$$;


ALTER FUNCTION "public"."activity_log_delete_net"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."activity_log_delete_net"() IS 'Belt-and-braces AFTER DELETE net for direct end-user deletes of organizations/properties/parkings; service-role cascade deletes are skipped by the trigger WHEN clause.';



CREATE OR REPLACE FUNCTION "public"."activity_log_guest_submissions"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_row            public.guest_submissions;
  v_org            uuid;
  v_claims         json;
  v_jwt_role       text;
  v_actor_sub      uuid;
  v_actor_email    text;
  v_actor_type     text;
  v_action         text;
  v_severity       text;
  v_changed        text[] := ARRAY[]::text[];
  v_field          text;
  v_old_j          jsonb;
  v_new_j          jsonb;
  v_allow          text[] := ARRAY[
    'primary_guest_name','guest_facebook_name','guest_email','guest_phone_number','guest_address',
    'check_in_date','check_out_date','check_in_time','check_out_time',
    'number_of_adults','number_of_children','number_of_nights',
    'tower_and_unit_number','unit_owner','nationality',
    'booking_rate','down_payment','balance','security_deposit','pet_fee',
    'guest_additional_fee','parking_rate_guest','parking_rate_paid',
    'has_pets','pet_name','pet_type','pet_breed','need_parking','car_plate_number',
    'guest_requests_surprise_decor',
    'valid_id_url','payment_receipt_url','pet_vaccination_url','parking_endorsement_url',
    'approved_gaf_pdf_url','approved_pet_pdf_url'
  ];
BEGIN
  v_row := COALESCE(NEW, OLD);

  -- Resolve the org root; without one there is nothing to scope the row to.
  IF v_row.property_id IS NOT NULL THEN
    SELECT organization_id INTO v_org FROM public.properties WHERE id = v_row.property_id;
  END IF;
  IF v_org IS NULL AND v_row.parking_id IS NOT NULL THEN
    SELECT organization_id INTO v_org FROM public.parkings WHERE id = v_row.parking_id;
  END IF;
  IF v_org IS NULL THEN
    v_org := v_row.parking_request_organization_id;
  END IF;
  IF v_org IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  -- Actor from the request JWT claims.
  v_claims := nullif(current_setting('request.jwt.claims', true), '')::json;
  v_jwt_role := coalesce(v_claims ->> 'role', '');
  BEGIN
    v_actor_sub := nullif(v_claims ->> 'sub', '')::uuid;
  EXCEPTION WHEN others THEN
    v_actor_sub := NULL;
  END;
  v_actor_email := v_claims ->> 'email';
  v_actor_type := CASE WHEN v_jwt_role = 'anon' THEN 'guest' ELSE 'team_member' END;

  -- Keep the row even if the JWT sub is not a resolvable auth user (edge case):
  -- drop the FK reference rather than lose the audit entry.
  IF v_actor_sub IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM auth.users WHERE id = v_actor_sub) THEN
    v_actor_sub := NULL;
  END IF;

  IF TG_OP = 'INSERT' THEN
    v_action := 'booking.created';
    v_severity := 'info';
  ELSIF TG_OP = 'DELETE' THEN
    v_action := 'booking.deleted';
    v_severity := 'destructive';
  ELSE
    -- UPDATE — collect changed allow-listed fields; skip if none (workflow-only write).
    v_old_j := to_jsonb(OLD);
    v_new_j := to_jsonb(NEW);
    FOREACH v_field IN ARRAY v_allow LOOP
      IF (v_new_j -> v_field) IS DISTINCT FROM (v_old_j -> v_field) THEN
        v_changed := array_append(v_changed, v_field);
      END IF;
    END LOOP;
    IF array_length(v_changed, 1) IS NULL THEN
      RETURN NEW;
    END IF;
    v_action := 'booking.details_edited';
    v_severity := 'info';
  END IF;

  INSERT INTO public.activity_log (
    organization_id, property_id, parking_id, scope,
    actor_type, actor_user_id, actor_email, actor_role,
    action, category, severity,
    target_type, target_id, target_label,
    summary, metadata, source
  ) VALUES (
    v_org,
    v_row.property_id,
    v_row.parking_id,
    CASE WHEN v_row.property_id IS NOT NULL THEN 'property'
         WHEN v_row.parking_id  IS NOT NULL THEN 'parking'
         ELSE 'org' END,
    v_actor_type,
    v_actor_sub,
    v_actor_email,
    'db_trigger',
    v_action,
    'booking',
    v_severity,
    'booking',
    v_row.id::text,
    NULLIF(
      trim(coalesce(v_row.primary_guest_name, v_row.guest_facebook_name, '')
        || CASE WHEN v_row.check_in_date IS NOT NULL THEN ' · ' || v_row.check_in_date ELSE '' END),
      ''
    ),
    coalesce(
      NULLIF(trim(coalesce(v_row.primary_guest_name, v_row.guest_facebook_name, '')), ''),
      'A guest'
    )
    || CASE
         WHEN TG_OP = 'INSERT' THEN ' submitted a booking'
         WHEN TG_OP = 'DELETE' THEN ' - booking deleted'
         ELSE ' edited a booking (' || array_length(v_changed, 1)::text || ' field'
              || CASE WHEN array_length(v_changed, 1) = 1 THEN '' ELSE 's' END || ')'
       END,
    jsonb_build_object(
      'via', 'db_trigger',
      'op', TG_OP,
      'changed_fields', to_jsonb(v_changed)
    ),
    'db_trigger'
  );

  RETURN COALESCE(NEW, OLD);
EXCEPTION WHEN others THEN
  -- Never let an audit-write hiccup roll back a guest / admin booking write.
  RAISE WARNING 'activity_log_guest_submissions failed: %', sqlerrm;
  RETURN COALESCE(NEW, OLD);
END;
$$;


ALTER FUNCTION "public"."activity_log_guest_submissions"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."activity_log_guest_submissions"() IS 'AFTER INSERT/UPDATE/DELETE on guest_submissions under an end-user JWT → one activity_log row (booking.created / booking.details_edited / booking.deleted). Service-role writes are skipped by the trigger WHEN clause.';



CREATE OR REPLACE FUNCTION "public"."adjust_ai_platform_org_credit_wallet"("p_organization_id" "uuid", "p_credits_delta" numeric) RETURNS TABLE("balance_credits" numeric, "applied_delta" numeric)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_previous NUMERIC;
  v_next NUMERIC;
BEGIN
  -- Ensure a row exists, then lock it for the rest of this call so concurrent adjustments
  -- for the same org serialize instead of racing on a plain read-then-write.
  INSERT INTO public.ai_platform_org_credit_wallet (organization_id, balance_credits)
  VALUES (p_organization_id, 0)
  ON CONFLICT (organization_id) DO NOTHING;

  SELECT w.balance_credits INTO v_previous
  FROM public.ai_platform_org_credit_wallet w
  WHERE w.organization_id = p_organization_id
  FOR UPDATE;

  v_next := GREATEST(0, v_previous + p_credits_delta);

  UPDATE public.ai_platform_org_credit_wallet
  SET balance_credits = v_next, updated_at = NOW()
  WHERE organization_id = p_organization_id;

  RETURN QUERY SELECT v_next, (v_next - v_previous);
END;
$$;


ALTER FUNCTION "public"."adjust_ai_platform_org_credit_wallet"("p_organization_id" "uuid", "p_credits_delta" numeric) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."adjust_ai_platform_org_credit_wallet"("p_organization_id" "uuid", "p_credits_delta" numeric) IS 'Atomic read-clamp-write for the org credit wallet balance. Returns the new balance and the delta actually applied after clamping to >= 0 — use applied_delta (not the raw requested delta) when recording the ledger entry so it reconciles with real balance history.';



CREATE OR REPLACE FUNCTION "public"."admin_set_cancellation_policy_snapshot"("p_booking_id" "uuid", "p_snapshot" "jsonb", "p_reason" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.platform_super_admins WHERE user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
  END IF;

  IF coalesce(trim(p_reason), '') = '' THEN
    RAISE EXCEPTION 'reason is required' USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.allow_cancellation_snapshot_override', 'on', true);

  UPDATE public.guest_submissions
  SET cancellation_policy_snapshot = p_snapshot
  WHERE id = p_booking_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking not found' USING ERRCODE = 'P0002';
  END IF;
END;
$$;


ALTER FUNCTION "public"."admin_set_cancellation_policy_snapshot"("p_booking_id" "uuid", "p_snapshot" "jsonb", "p_reason" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."assign_org_payment_receipt"("p_transaction_id" "uuid") RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_number TEXT;
BEGIN
  UPDATE public.org_payment_transactions
  SET receipt_number = 'KS-R-'
      || TO_CHAR(NOW() AT TIME ZONE 'Asia/Manila', 'YYYY')
      || '-'
      || LPAD(NEXTVAL('public.org_payment_receipt_seq')::TEXT, 6, '0')
  WHERE id = p_transaction_id
    AND receipt_number IS NULL
    AND status = 'paid'
  RETURNING receipt_number INTO v_number;

  IF v_number IS NULL THEN
    SELECT receipt_number INTO v_number
    FROM public.org_payment_transactions
    WHERE id = p_transaction_id;
  END IF;

  RETURN v_number;
END;
$$;


ALTER FUNCTION "public"."assign_org_payment_receipt"("p_transaction_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."bump_rate_limit"("p_scope" "text", "p_identity" "text", "p_window_start" timestamp with time zone) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_count INTEGER;
BEGIN
  INSERT INTO public.request_rate_limits (scope, identity, window_start, count)
  VALUES (p_scope, p_identity, p_window_start, 1)
  ON CONFLICT (scope, identity, window_start)
  DO UPDATE SET count = public.request_rate_limits.count + 1
  RETURNING count INTO v_count;

  RETURN v_count;
END;
$$;


ALTER FUNCTION "public"."bump_rate_limit"("p_scope" "text", "p_identity" "text", "p_window_start" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cancel_org_subscription_to_free"("p_org_subscription_id" "uuid", "p_target_plan_id" "uuid", "p_previous_status" "text", "p_changed_by" "uuid" DEFAULT NULL::"uuid", "p_ended_reason" "text" DEFAULT 'downgraded_to_free'::"text", "p_note" "text" DEFAULT NULL::"text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_property_id UUID;
  v_previous_plan_id UUID;
  v_status TEXT;
BEGIN
  SELECT plan_id, status
  INTO v_previous_plan_id, v_status
  FROM public.org_subscriptions
  WHERE id = p_org_subscription_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Org subscription not found';
  END IF;

  -- Idempotent: a second call (double click, cron + host race) is a no-op.
  IF v_status = 'canceled' THEN
    RETURN;
  END IF;

  FOR v_property_id IN
    SELECT property_id
    FROM public.org_subscription_properties
    WHERE org_subscription_id = p_org_subscription_id
  LOOP
    INSERT INTO public.org_subscription_events (
      org_subscription_id, event_type, property_id, created_by
    ) VALUES (
      p_org_subscription_id, 'property_removed', v_property_id, p_changed_by
    );
  END LOOP;

  DELETE FROM public.org_subscription_properties
  WHERE org_subscription_id = p_org_subscription_id;

  UPDATE public.org_subscriptions
  SET status = 'canceled',
      price_php_snapshot = 0,
      period_paid_php = 0,
      canceled_at = NOW(),
      ended_reason = COALESCE(p_ended_reason, 'downgraded_to_free'),
      scheduled_plan_id = NULL,
      scheduled_change_at = NULL,
      scheduled_by = NULL,
      cancel_at_period_end = FALSE
  WHERE id = p_org_subscription_id;

  INSERT INTO public.org_subscription_events (
    org_subscription_id, event_type, previous_plan_id, new_plan_id,
    previous_status, new_status, note, created_by
  ) VALUES (
    p_org_subscription_id,
    'canceled',
    v_previous_plan_id,
    p_target_plan_id,
    COALESCE(NULLIF(p_previous_status, ''), v_status),
    'canceled',
    COALESCE(p_note, 'Moved to Free'),
    p_changed_by
  );
END;
$$;


ALTER FUNCTION "public"."cancel_org_subscription_to_free"("p_org_subscription_id" "uuid", "p_target_plan_id" "uuid", "p_previous_status" "text", "p_changed_by" "uuid", "p_ended_reason" "text", "p_note" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."cancel_org_subscription_to_free"("p_org_subscription_id" "uuid", "p_target_plan_id" "uuid", "p_previous_status" "text", "p_changed_by" "uuid", "p_ended_reason" "text", "p_note" "text") IS 'Atomic paid-to-Free move: unenrolls every property, clears pending intent, cancels the subscription and records why. Idempotent.';


SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."guest_submissions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "guest_facebook_name" "text" NOT NULL,
    "primary_guest_name" "text" NOT NULL,
    "guest_email" "text",
    "guest_phone_number" "text" NOT NULL,
    "guest_address" "text" NOT NULL,
    "check_in_date" "text" NOT NULL,
    "check_out_date" "text" NOT NULL,
    "check_in_time" "text" DEFAULT '14:00'::"text",
    "check_out_time" "text" DEFAULT '11:00'::"text",
    "nationality" "text" DEFAULT 'Filipino'::"text",
    "number_of_adults" integer DEFAULT 1,
    "number_of_children" integer DEFAULT 0,
    "number_of_nights" integer NOT NULL,
    "guest2_name" "text",
    "guest3_name" "text",
    "guest4_name" "text",
    "guest5_name" "text",
    "guest_special_requests" "text",
    "find_us" "text" NOT NULL,
    "find_us_details" "text",
    "need_parking" boolean DEFAULT false,
    "car_plate_number" "text",
    "car_brand_model" "text",
    "car_color" "text",
    "has_pets" boolean DEFAULT false,
    "pet_name" "text",
    "pet_breed" "text",
    "pet_age" "text",
    "pet_vaccination_date" "text",
    "pet_vaccination_url" "text",
    "payment_receipt_url" "text" NOT NULL,
    "valid_id_url" "text",
    "unit_owner" "text" NOT NULL,
    "tower_and_unit_number" "text" NOT NULL,
    "owner_onsite_contact_person" "text" NOT NULL,
    "owner_contact_number" "text" NOT NULL,
    "status" "text" DEFAULT 'PENDING_REVIEW'::"text" NOT NULL,
    "pet_image_url" "text",
    "pet_type" "text",
    "gaf_completed_at" timestamp with time zone,
    "parking_completed_at" timestamp with time zone,
    "pet_completed_at" timestamp with time zone,
    "booking_rate" numeric(12,2),
    "down_payment" numeric(12,2),
    "balance" numeric(12,2),
    "security_deposit" numeric(12,2),
    "parking_rate_guest" numeric(12,2),
    "parking_rate_paid" numeric(12,2),
    "parking_endorsement_url" "text",
    "parking_owner_email" "text",
    "pet_fee" numeric(12,2),
    "sd_additional_expenses" numeric(12,2)[] DEFAULT (ARRAY[]::numeric[])::numeric(12,2)[] NOT NULL,
    "sd_additional_profits" numeric(12,2)[] DEFAULT (ARRAY[]::numeric[])::numeric(12,2)[] NOT NULL,
    "sd_refund_amount" numeric(12,2),
    "sd_refund_receipt_url" "text",
    "status_updated_at" timestamp with time zone,
    "settled_at" timestamp with time zone,
    "approved_gaf_pdf_url" "text",
    "approved_pet_pdf_url" "text",
    "gaf_request_pdf_url" "text",
    "pet_request_pdf_url" "text",
    "sd_refund_guest_feedback" "text",
    "sd_refund_method" "text",
    "sd_refund_phone_confirmed" boolean,
    "sd_refund_bank" "text",
    "sd_refund_account_name" "text",
    "sd_refund_account_number" "text",
    "sd_refund_form_submitted_at" timestamp with time zone,
    "sd_refund_form_emailed_at" timestamp with time zone,
    "sd_additional_expense_items" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "sd_additional_profit_items" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "guest_additional_fee" numeric(12,2),
    "guest_balance_paid_amount" numeric,
    "guest_balance_payment_receipt_url" "text",
    "parking_owner" "text",
    "next_stay_voucher_code" "text",
    "next_stay_voucher_amount" numeric(12,2),
    "next_stay_voucher_awarded_at" timestamp with time zone,
    "booking_source" "text" DEFAULT 'Facebook'::"text",
    "guest_requests_surprise_decor" boolean DEFAULT false NOT NULL,
    "surprise_decor_staff_acknowledged" boolean DEFAULT false NOT NULL,
    "parking_check_in_date" "text",
    "parking_check_out_date" "text",
    "primary_guest_age" integer,
    "guest2_age" integer,
    "guest3_age" integer,
    "guest4_age" integer,
    "guest2_valid_id_url" "text",
    "guest3_valid_id_url" "text",
    "guest4_valid_id_url" "text",
    "guest5_age" integer,
    "guest5_valid_id_url" "text",
    "property_id" "uuid",
    "parking_fee_included_in_downpayment" boolean DEFAULT true,
    "parking_payment_receipt_url" "text",
    "dp_receipt_ai_verdict" "text",
    "dp_receipt_ai_summary" "text",
    "balance_receipt_ai_verdict" "text",
    "balance_receipt_ai_summary" "text",
    "parking_receipt_ai_verdict" "text",
    "parking_receipt_ai_summary" "text",
    "valid_id_ai_verdict" "text",
    "valid_id_ai_summary" "text",
    "parking_id" "uuid",
    "sd_refund_receipt_ai_verdict" "text",
    "sd_refund_receipt_ai_summary" "text",
    "stay_guide_token" "text",
    "stay_guide_valid_from" timestamp with time zone,
    "stay_guide_valid_until" timestamp with time zone,
    "guest_user_id" "uuid",
    "document_requirement_completions" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "imported_from_batch_id" "uuid",
    "guest2_valid_id_ai_verdict" "text",
    "guest2_valid_id_ai_summary" "text",
    "guest3_valid_id_ai_verdict" "text",
    "guest3_valid_id_ai_summary" "text",
    "guest4_valid_id_ai_verdict" "text",
    "guest4_valid_id_ai_summary" "text",
    "guest5_valid_id_ai_verdict" "text",
    "guest5_valid_id_ai_summary" "text",
    "parking_request_organization_id" "uuid",
    "requested_vehicle_type" "text",
    "parking_broadcast_expires_at" timestamp with time zone,
    "parking_claimed_at" timestamp with time zone,
    "parking_endorsement_note" "text",
    "document_share_token" "text",
    "parking_broadcast_batch_number" integer DEFAULT 1 NOT NULL,
    "parking_pinned_id" "uuid",
    "guest_auth_user_id" "uuid",
    "parking_payment_expires_at" timestamp with time zone,
    "endorsement_sent_at" timestamp with time zone,
    "endorsement_send_error" "text",
    "endorsement_email_snapshot" "text",
    "linked_property_booking_id" "uuid",
    "parking_reminder_sent_at" timestamp with time zone,
    "parking_booking_channel" "text" DEFAULT 'standard'::"text" NOT NULL,
    "external_source" "text",
    "external_uid" "text",
    "external_feed_id" "uuid",
    "external_raw" "jsonb",
    "guest_form_token" "text",
    "guest_form_token_issued_at" timestamp with time zone,
    "guest_form_completed_at" timestamp with time zone,
    "next_stay_voucher_redeemed_at" timestamp with time zone,
    "next_stay_voucher_redeemed_booking_id" "uuid",
    "applied_voucher_source_booking_id" "uuid",
    "applied_voucher_code" "text",
    "applied_voucher_percent" numeric(5,2),
    "applied_voucher_discount_php" numeric(12,2),
    "workflow_email_manual_sent_at" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "check_in_date_sql" "date" GENERATED ALWAYS AS (
CASE
    WHEN (("check_in_date" ~ '^\d{4}-\d{2}-\d{2}$'::"text") AND (((SUBSTRING("check_in_date" FROM 6 FOR 2))::integer >= 1) AND ((SUBSTRING("check_in_date" FROM 6 FOR 2))::integer <= 12)) AND (((SUBSTRING("check_in_date" FROM 9 FOR 2))::integer >= 1) AND ((SUBSTRING("check_in_date" FROM 9 FOR 2))::integer <= (EXTRACT(day FROM (("make_date"((SUBSTRING("check_in_date" FROM 1 FOR 4))::integer, (SUBSTRING("check_in_date" FROM 6 FOR 2))::integer, 1) + '1 mon'::interval) - '1 day'::interval)))::integer))) THEN "make_date"((SUBSTRING("check_in_date" FROM 1 FOR 4))::integer, (SUBSTRING("check_in_date" FROM 6 FOR 2))::integer, (SUBSTRING("check_in_date" FROM 9 FOR 2))::integer)
    WHEN (("check_in_date" ~ '^\d{2}-\d{2}-\d{4}$'::"text") AND (((SUBSTRING("check_in_date" FROM 1 FOR 2))::integer >= 1) AND ((SUBSTRING("check_in_date" FROM 1 FOR 2))::integer <= 12)) AND (((SUBSTRING("check_in_date" FROM 4 FOR 2))::integer >= 1) AND ((SUBSTRING("check_in_date" FROM 4 FOR 2))::integer <= (EXTRACT(day FROM (("make_date"((SUBSTRING("check_in_date" FROM 7 FOR 4))::integer, (SUBSTRING("check_in_date" FROM 1 FOR 2))::integer, 1) + '1 mon'::interval) - '1 day'::interval)))::integer))) THEN "make_date"((SUBSTRING("check_in_date" FROM 7 FOR 4))::integer, (SUBSTRING("check_in_date" FROM 1 FOR 2))::integer, (SUBSTRING("check_in_date" FROM 4 FOR 2))::integer)
    ELSE NULL::"date"
END) STORED,
    "check_out_date_sql" "date" GENERATED ALWAYS AS (
CASE
    WHEN (("check_out_date" ~ '^\d{4}-\d{2}-\d{2}$'::"text") AND (((SUBSTRING("check_out_date" FROM 6 FOR 2))::integer >= 1) AND ((SUBSTRING("check_out_date" FROM 6 FOR 2))::integer <= 12)) AND (((SUBSTRING("check_out_date" FROM 9 FOR 2))::integer >= 1) AND ((SUBSTRING("check_out_date" FROM 9 FOR 2))::integer <= (EXTRACT(day FROM (("make_date"((SUBSTRING("check_out_date" FROM 1 FOR 4))::integer, (SUBSTRING("check_out_date" FROM 6 FOR 2))::integer, 1) + '1 mon'::interval) - '1 day'::interval)))::integer))) THEN "make_date"((SUBSTRING("check_out_date" FROM 1 FOR 4))::integer, (SUBSTRING("check_out_date" FROM 6 FOR 2))::integer, (SUBSTRING("check_out_date" FROM 9 FOR 2))::integer)
    WHEN (("check_out_date" ~ '^\d{2}-\d{2}-\d{4}$'::"text") AND (((SUBSTRING("check_out_date" FROM 1 FOR 2))::integer >= 1) AND ((SUBSTRING("check_out_date" FROM 1 FOR 2))::integer <= 12)) AND (((SUBSTRING("check_out_date" FROM 4 FOR 2))::integer >= 1) AND ((SUBSTRING("check_out_date" FROM 4 FOR 2))::integer <= (EXTRACT(day FROM (("make_date"((SUBSTRING("check_out_date" FROM 7 FOR 4))::integer, (SUBSTRING("check_out_date" FROM 1 FOR 2))::integer, 1) + '1 mon'::interval) - '1 day'::interval)))::integer))) THEN "make_date"((SUBSTRING("check_out_date" FROM 7 FOR 4))::integer, (SUBSTRING("check_out_date" FROM 1 FOR 2))::integer, (SUBSTRING("check_out_date" FROM 4 FOR 2))::integer)
    ELSE NULL::"date"
END) STORED,
    "cancellation_policy_snapshot" "jsonb",
    "cancellation_policy_accepted_at" timestamp with time zone,
    "booked_at" timestamp with time zone,
    "cancellation_requested_at" timestamp with time zone,
    "cancelled_at" timestamp with time zone,
    "cancelled_by" "text",
    "cancellation_reason_code" "text",
    "cancellation_reason_note" "text",
    "cancellation_refund_override_php" numeric(12,2),
    "cancellation_override_note" "text",
    "created_by_host_user_id" "uuid",
    "primary_identity_verification_id" "uuid",
    "guest2_identity_verification_id" "uuid",
    "guest3_identity_verification_id" "uuid",
    "guest4_identity_verification_id" "uuid",
    "guest5_identity_verification_id" "uuid",
    "identity_capture_mode" "text",
    "guest_essentials_override" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "request_received_emailed_at" timestamp with time zone,
    "pre_arrival_emailed_at" timestamp with time zone,
    "pending_review_chased_at" timestamp with time zone,
    "guest_trip_first_viewed_at" timestamp with time zone,
    "attribution" "jsonb",
    CONSTRAINT "guest_submissions_cancelled_by_check" CHECK ((("cancelled_by" IS NULL) OR ("cancelled_by" = ANY (ARRAY['guest'::"text", 'host'::"text", 'ota'::"text", 'system'::"text"])))),
    CONSTRAINT "guest_submissions_check" CHECK ((("car_plate_number" IS NULL) OR (("need_parking" = true) AND ("length"("car_plate_number") > 0)))),
    CONSTRAINT "guest_submissions_check1" CHECK ((("car_brand_model" IS NULL) OR (("need_parking" = true) AND ("length"("car_brand_model") > 0)))),
    CONSTRAINT "guest_submissions_check2" CHECK ((("car_color" IS NULL) OR (("need_parking" = true) AND ("length"("car_color") > 0)))),
    CONSTRAINT "guest_submissions_check3" CHECK ((("pet_name" IS NULL) OR (("has_pets" = true) AND ("length"("pet_name") > 0)))),
    CONSTRAINT "guest_submissions_check4" CHECK ((("pet_breed" IS NULL) OR (("has_pets" = true) AND ("length"("pet_breed") > 0)))),
    CONSTRAINT "guest_submissions_check5" CHECK ((("pet_age" IS NULL) OR (("has_pets" = true) AND ("length"("pet_age") > 0)))),
    CONSTRAINT "guest_submissions_check6" CHECK ((("pet_vaccination_date" IS NULL) OR (("has_pets" = true) AND ("length"("pet_vaccination_date") > 0)))),
    CONSTRAINT "guest_submissions_check7" CHECK ((("pet_vaccination_url" IS NULL) OR (("has_pets" = true) AND ("length"("pet_vaccination_url") > 0)))),
    CONSTRAINT "guest_submissions_check8" CHECK ((("pet_image_url" IS NULL) OR (("has_pets" = true) AND ("length"("pet_image_url") > 0)))),
    CONSTRAINT "guest_submissions_external_source_check" CHECK (("external_source" = ANY (ARRAY['airbnb'::"text", 'agoda'::"text", 'booking_com'::"text"]))),
    CONSTRAINT "guest_submissions_guest2_age_check" CHECK ((("guest2_age" IS NULL) OR (("guest2_age" >= 0) AND ("guest2_age" <= 120)))),
    CONSTRAINT "guest_submissions_guest2_name_check" CHECK ((("guest2_name" IS NULL) OR ("length"("guest2_name") >= 2))),
    CONSTRAINT "guest_submissions_guest3_age_check" CHECK ((("guest3_age" IS NULL) OR (("guest3_age" >= 0) AND ("guest3_age" <= 120)))),
    CONSTRAINT "guest_submissions_guest3_name_check" CHECK ((("guest3_name" IS NULL) OR ("length"("guest3_name") >= 2))),
    CONSTRAINT "guest_submissions_guest4_age_check" CHECK ((("guest4_age" IS NULL) OR (("guest4_age" >= 0) AND ("guest4_age" <= 120)))),
    CONSTRAINT "guest_submissions_guest4_name_check" CHECK ((("guest4_name" IS NULL) OR ("length"("guest4_name") >= 2))),
    CONSTRAINT "guest_submissions_guest5_age_check" CHECK ((("guest5_age" IS NULL) OR (("guest5_age" >= 0) AND ("guest5_age" <= 120)))),
    CONSTRAINT "guest_submissions_guest5_name_check" CHECK ((("guest5_name" IS NULL) OR ("length"("guest5_name") >= 2))),
    CONSTRAINT "guest_submissions_guest_email_check" CHECK (("guest_email" ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'::"text")),
    CONSTRAINT "guest_submissions_identity_capture_mode_check" CHECK ((("identity_capture_mode" IS NULL) OR ("identity_capture_mode" = ANY (ARRAY['live'::"text", 'upload'::"text", 'legacy'::"text"])))),
    CONSTRAINT "guest_submissions_number_of_adults_check" CHECK (("number_of_adults" >= 1)),
    CONSTRAINT "guest_submissions_number_of_children_check" CHECK (("number_of_children" >= 0)),
    CONSTRAINT "guest_submissions_parking_booking_channel_check" CHECK (("parking_booking_channel" = ANY (ARRAY['standard'::"text", 'direct_link'::"text"]))),
    CONSTRAINT "guest_submissions_parking_endorsement_note_check" CHECK ((("parking_endorsement_note" IS NULL) OR ("char_length"("parking_endorsement_note") <= 2000))),
    CONSTRAINT "guest_submissions_primary_guest_age_check" CHECK ((("primary_guest_age" IS NULL) OR (("primary_guest_age" >= 0) AND ("primary_guest_age" <= 120)))),
    CONSTRAINT "guest_submissions_property_or_parking_check" CHECK (((("property_id" IS NOT NULL) AND ("parking_id" IS NULL) AND ("parking_request_organization_id" IS NULL)) OR (("property_id" IS NULL) AND ("parking_id" IS NOT NULL)) OR (("property_id" IS NULL) AND ("parking_id" IS NULL) AND ("parking_request_organization_id" IS NOT NULL) AND ("status" = ANY (ARRAY['PENDING_HOST_ACCEPTANCE'::"text", 'NO_HOST_AVAILABLE'::"text", 'CANCELLED'::"text"]))))),
    CONSTRAINT "guest_submissions_requested_vehicle_type_check" CHECK ((("requested_vehicle_type" IS NULL) OR ("requested_vehicle_type" = ANY (ARRAY['car'::"text", 'motorcycle'::"text"])))),
    CONSTRAINT "guest_submissions_sd_refund_bank_check" CHECK ((("sd_refund_bank" IS NULL) OR ("sd_refund_bank" = ANY (ARRAY['GCash'::"text", 'GoTyme'::"text", 'Maribank'::"text"])))),
    CONSTRAINT "guest_submissions_sd_refund_method_check" CHECK ((("sd_refund_method" IS NULL) OR ("sd_refund_method" = ANY (ARRAY['same_phone'::"text", 'other_bank'::"text", 'cash'::"text"])))),
    CONSTRAINT "guest_submissions_status_check" CHECK (("status" = ANY (ARRAY['PENDING_REVIEW'::"text", 'PENDING_DOCUMENTS'::"text", 'PENDING_GAF'::"text", 'PENDING_PARKING_REQUEST'::"text", 'PENDING_PET_REQUEST'::"text", 'READY_FOR_CHECKIN'::"text", 'READY_FOR_CHECKOUT'::"text", 'PENDING_SD_REFUND'::"text", 'COMPLETED'::"text", 'CANCELLED'::"text", 'IMPORTED'::"text", 'PENDING_HOST_ACCEPTANCE'::"text", 'NO_HOST_AVAILABLE'::"text", 'PENDING_PAYMENT'::"text"]))),
    CONSTRAINT "valid_dates" CHECK (((("check_in_date" ~ '^\d{2}-\d{2}-\d{4}$'::"text") AND ("check_out_date" ~ '^\d{2}-\d{2}-\d{4}$'::"text") AND ("to_date"("check_out_date", 'MM-DD-YYYY'::"text") >= "to_date"("check_in_date", 'MM-DD-YYYY'::"text"))) OR (("check_in_date" ~ '^\d{4}-\d{2}-\d{2}$'::"text") AND ("check_out_date" ~ '^\d{4}-\d{2}-\d{2}$'::"text") AND ("to_date"("check_out_date", 'YYYY-MM-DD'::"text") >= "to_date"("check_in_date", 'YYYY-MM-DD'::"text")))))
);


ALTER TABLE "public"."guest_submissions" OWNER TO "postgres";


COMMENT ON COLUMN "public"."guest_submissions"."guest_email" IS 'Guest email. NULL only for OTA-ingested rows awaiting guest-form completion — suppresses all guest-facing side effects while blank.';



COMMENT ON COLUMN "public"."guest_submissions"."pet_vaccination_url" IS 'URL of the uploaded pet vaccination record image. Required when has_pets is TRUE.';



COMMENT ON COLUMN "public"."guest_submissions"."status" IS 'Workflow status. Values: PENDING_REVIEW | PENDING_DOCUMENTS | PENDING_GAF | PENDING_PARKING_REQUEST | PENDING_PET_REQUEST | READY_FOR_CHECKIN | READY_FOR_CHECKOUT | PENDING_SD_REFUND | COMPLETED | CANCELLED | IMPORTED | PENDING_HOST_ACCEPTANCE | NO_HOST_AVAILABLE | PENDING_PAYMENT. PENDING_HOST_ACCEPTANCE/PENDING_PAYMENT/NO_HOST_AVAILABLE are parking-only broadcast/payment statuses (see parkingStatusMachine.ts) and never flow through the property workflowOrchestrator.';



COMMENT ON COLUMN "public"."guest_submissions"."pet_image_url" IS 'URL of the uploaded pet image. Required when has_pets is TRUE.';



COMMENT ON COLUMN "public"."guest_submissions"."pet_type" IS 'Type of pet (e.g., Dog, Cat)';



COMMENT ON COLUMN "public"."guest_submissions"."gaf_completed_at" IS 'Timestamp when Pending GAF sub-status is marked complete under PENDING_DOCUMENTS.';



COMMENT ON COLUMN "public"."guest_submissions"."parking_completed_at" IS 'Timestamp when Pending Parking Request sub-status is marked complete under PENDING_DOCUMENTS.';



COMMENT ON COLUMN "public"."guest_submissions"."pet_completed_at" IS 'Timestamp when Pending Pet Request sub-status is marked complete under PENDING_DOCUMENTS.';



COMMENT ON COLUMN "public"."guest_submissions"."booking_rate" IS 'Full booking rate entered during PENDING_REVIEW.';



COMMENT ON COLUMN "public"."guest_submissions"."down_payment" IS 'Down payment entered during PENDING_REVIEW.';



COMMENT ON COLUMN "public"."guest_submissions"."balance" IS 'Auto-computed: booking_rate - down_payment. Does NOT include parking/pet/SD.';



COMMENT ON COLUMN "public"."guest_submissions"."security_deposit" IS 'Security deposit. Separate from balance; default guidance PHP 1500 (see NEW_FLOW_PLAN §6.1 Q2.1).';



COMMENT ON COLUMN "public"."guest_submissions"."parking_rate_guest" IS 'Amount charged to the guest for parking (UI label: "Guest Parking Rate").';



COMMENT ON COLUMN "public"."guest_submissions"."parking_rate_paid" IS 'Amount paid out to the selected parking owner (UI label: "Owner Parking Rate").';



COMMENT ON COLUMN "public"."guest_submissions"."parking_endorsement_url" IS 'Public URL of uploaded parking endorsement screenshot (bucket: parking-endorsements).';



COMMENT ON COLUMN "public"."guest_submissions"."parking_owner_email" IS 'Selected parking owner email (from PARKING_OWNER_EMAILS broadcast replies).';



COMMENT ON COLUMN "public"."guest_submissions"."pet_fee" IS 'Pet fee line item (separate from balance).';



COMMENT ON COLUMN "public"."guest_submissions"."sd_additional_expenses" IS 'Array of additional expense amounts collected in the PENDING_SD_REFUND stage. One entry per "+ Expense" row.';



COMMENT ON COLUMN "public"."guest_submissions"."sd_additional_profits" IS 'Array of additional profit amounts collected in the PENDING_SD_REFUND stage. One entry per "+ Profit" row.';



COMMENT ON COLUMN "public"."guest_submissions"."sd_refund_amount" IS 'Final SD refund amount settled in PENDING_SD_REFUND.';



COMMENT ON COLUMN "public"."guest_submissions"."sd_refund_receipt_url" IS 'URL of uploaded SD refund receipt (bucket: sd-refund-receipts).';



COMMENT ON COLUMN "public"."guest_submissions"."status_updated_at" IS 'Timestamp of the last status transition. Driven by workflowOrchestrator only.';



COMMENT ON COLUMN "public"."guest_submissions"."settled_at" IS 'Stamp when booking moves to COMPLETED.';



COMMENT ON COLUMN "public"."guest_submissions"."approved_gaf_pdf_url" IS 'URL of the approved GAF PDF persisted from Azure approval email. Written by gmail-listener / admin upload. Stored in approved-gafs bucket.';



COMMENT ON COLUMN "public"."guest_submissions"."approved_pet_pdf_url" IS 'URL of the approved pet-request PDF persisted from Azure approval email. Written by gmail-listener / admin upload. Stored in approved-pet-forms bucket.';



COMMENT ON COLUMN "public"."guest_submissions"."gaf_request_pdf_url" IS 'Storage URL for the filled guest GAF PDF generated when admin moves booking from PENDING_REVIEW to initial documents; not the Azure-approved PDF.';



COMMENT ON COLUMN "public"."guest_submissions"."pet_request_pdf_url" IS 'Storage URL for the filled pet request PDF generated at the same transition when has_pets; not the Azure-approved pet form.';



COMMENT ON COLUMN "public"."guest_submissions"."sd_refund_guest_feedback" IS 'Free-text from guest step 1 of /sd-form (review / feedback).';



COMMENT ON COLUMN "public"."guest_submissions"."sd_refund_method" IS 'Guest refund preference: same_phone | other_bank | cash.';



COMMENT ON COLUMN "public"."guest_submissions"."sd_refund_phone_confirmed" IS 'True when guest chose refund to GCash number on file (same as phone).';



COMMENT ON COLUMN "public"."guest_submissions"."sd_refund_bank" IS 'When method=other_bank: GCash | GoTyme | Maribank.';



COMMENT ON COLUMN "public"."guest_submissions"."sd_refund_account_name" IS 'Account holder name when method=other_bank.';



COMMENT ON COLUMN "public"."guest_submissions"."sd_refund_account_number" IS 'Account number when method=other_bank.';



COMMENT ON COLUMN "public"."guest_submissions"."sd_refund_form_submitted_at" IS 'When guest submitted /sd-form (transition to PENDING_SD_REFUND).';



COMMENT ON COLUMN "public"."guest_submissions"."sd_refund_form_emailed_at" IS 'Last time SD refund form request email was sent to the guest.';



COMMENT ON COLUMN "public"."guest_submissions"."sd_additional_expense_items" IS 'JSON array of {label, amount} for additional SD expenses. Amounts mirror sd_additional_expenses.';



COMMENT ON COLUMN "public"."guest_submissions"."sd_additional_profit_items" IS 'JSON array of {label, amount} for additional SD profits. Amounts mirror sd_additional_profits.';



COMMENT ON COLUMN "public"."guest_submissions"."guest_additional_fee" IS 'Miscellaneous guest charges (early CI, late CO, surprise decor, etc.). Included in admin/email total-due-at-check-in math.';



COMMENT ON COLUMN "public"."guest_submissions"."guest_balance_paid_amount" IS 'Amount guest paid toward remaining balance (must be ≤ balance). Used with receipt before SD refund form step.';



COMMENT ON COLUMN "public"."guest_submissions"."guest_balance_payment_receipt_url" IS 'Receipt for final balance payment (READY_FOR_CHECKIN), stored in sd-refund-receipts bucket.';



COMMENT ON COLUMN "public"."guest_submissions"."parking_owner" IS 'Parking owner or agent name — captured on PENDING_PARKING_REQUEST (admin workflow).';



COMMENT ON COLUMN "public"."guest_submissions"."next_stay_voucher_code" IS 'Voucher code awarded after the guest tapped "Review us on Facebook" and revealed a voucher (e.g. KAME-300). Idempotent: once set, /sd-form replays the existing voucher instead of re-rolling.';



COMMENT ON COLUMN "public"."guest_submissions"."next_stay_voucher_amount" IS 'Peso value of next_stay_voucher_code (e.g. 300.00). Stored explicitly so admin reporting/aggregation does not need to parse the code.';



COMMENT ON COLUMN "public"."guest_submissions"."next_stay_voucher_awarded_at" IS 'Timestamp when next_stay_voucher_code was first persisted.';



COMMENT ON COLUMN "public"."guest_submissions"."guest_requests_surprise_decor" IS 'True when the guest indicated they want a surprise decor setup (public form).';



COMMENT ON COLUMN "public"."guest_submissions"."surprise_decor_staff_acknowledged" IS 'Admin confirms staff coordination (theme + final price) before PENDING_REVIEW → Pending Documents when guest_requests_surprise_decor is true.';



COMMENT ON COLUMN "public"."guest_submissions"."parking_check_in_date" IS 'Start of guest-paid parking window (MM-DD-YYYY). Defaults to stay check-in when unset.';



COMMENT ON COLUMN "public"."guest_submissions"."parking_check_out_date" IS 'End of guest-paid parking window (MM-DD-YYYY, checkout day). Defaults to stay check-out when unset.';



COMMENT ON COLUMN "public"."guest_submissions"."primary_guest_age" IS 'Age of primary guest; ages 5 and below count as children.';



COMMENT ON COLUMN "public"."guest_submissions"."guest2_valid_id_url" IS 'Valid ID image URL for guest 2 when age is 18 or above.';



COMMENT ON COLUMN "public"."guest_submissions"."guest5_age" IS 'Age of guest 5; ages 5 and below count as children for Azure pax reporting.';



COMMENT ON COLUMN "public"."guest_submissions"."guest5_valid_id_url" IS 'Valid ID image URL for guest 5 when age is 18 or above.';



COMMENT ON COLUMN "public"."guest_submissions"."parking_fee_included_in_downpayment" IS 'When true (default), parking fee was included in the guest downpayment receipt; when false, parking_payment_receipt_url is required before marking parking complete.';



COMMENT ON COLUMN "public"."guest_submissions"."parking_payment_receipt_url" IS 'Public URL of separate parking payment receipt (bucket: payment-receipts). Required when parking_fee_included_in_downpayment is false.';



COMMENT ON COLUMN "public"."guest_submissions"."dp_receipt_ai_verdict" IS 'AI verdict for downpayment receipt: valid, likely_valid, unclear, invalid, skipped';



COMMENT ON COLUMN "public"."guest_submissions"."dp_receipt_ai_summary" IS 'Short AI explanation for downpayment receipt validation';



COMMENT ON COLUMN "public"."guest_submissions"."balance_receipt_ai_verdict" IS 'AI verdict for guest balance payment receipt';



COMMENT ON COLUMN "public"."guest_submissions"."balance_receipt_ai_summary" IS 'Short AI explanation for balance payment receipt validation';



COMMENT ON COLUMN "public"."guest_submissions"."parking_receipt_ai_verdict" IS 'AI verdict for parking payment receipt when parking_fee_included_in_downpayment is false';



COMMENT ON COLUMN "public"."guest_submissions"."parking_receipt_ai_summary" IS 'Short AI explanation for parking payment receipt validation';



COMMENT ON COLUMN "public"."guest_submissions"."valid_id_ai_verdict" IS 'AI verdict for guest valid ID image: valid, likely_valid, unclear, invalid, skipped';



COMMENT ON COLUMN "public"."guest_submissions"."valid_id_ai_summary" IS 'Short AI explanation for valid ID validation';



COMMENT ON COLUMN "public"."guest_submissions"."parking_id" IS 'Standalone parking-slot reservation; mutually exclusive with property_id.';



COMMENT ON COLUMN "public"."guest_submissions"."sd_refund_receipt_ai_verdict" IS 'AI verdict for the SD refund receipt: valid, likely_valid, unclear, invalid, skipped';



COMMENT ON COLUMN "public"."guest_submissions"."sd_refund_receipt_ai_summary" IS 'Short AI explanation for SD refund receipt validation';



COMMENT ON COLUMN "public"."guest_submissions"."stay_guide_token" IS 'Opaque token for /properties/:slug/stay-guide?token= — issued on READY_FOR_CHECKIN.';



COMMENT ON COLUMN "public"."guest_submissions"."stay_guide_valid_from" IS 'When the stay guide token became readable. Set to the issue time so the emailed link works the day it is sent; Wi-Fi and door code have their own reveal time.';



COMMENT ON COLUMN "public"."guest_submissions"."stay_guide_valid_until" IS 'Asia/Manila day after check-out 23:59:59 — latest guest access.';



COMMENT ON COLUMN "public"."guest_submissions"."document_requirement_completions" IS 'Per documentRequirement id: { completedAt, approvedPdfUrl }';



COMMENT ON COLUMN "public"."guest_submissions"."guest2_valid_id_ai_verdict" IS 'AI verdict for guest 2 valid ID.';



COMMENT ON COLUMN "public"."guest_submissions"."guest2_valid_id_ai_summary" IS 'AI explanation for guest 2 valid ID.';



COMMENT ON COLUMN "public"."guest_submissions"."guest3_valid_id_ai_verdict" IS 'AI verdict for guest 3 valid ID.';



COMMENT ON COLUMN "public"."guest_submissions"."guest3_valid_id_ai_summary" IS 'AI explanation for guest 3 valid ID.';



COMMENT ON COLUMN "public"."guest_submissions"."guest4_valid_id_ai_verdict" IS 'AI verdict for guest 4 valid ID.';



COMMENT ON COLUMN "public"."guest_submissions"."guest4_valid_id_ai_summary" IS 'AI explanation for guest 4 valid ID.';



COMMENT ON COLUMN "public"."guest_submissions"."guest5_valid_id_ai_verdict" IS 'AI verdict for guest 5 valid ID.';



COMMENT ON COLUMN "public"."guest_submissions"."guest5_valid_id_ai_summary" IS 'AI explanation for guest 5 valid ID.';



COMMENT ON COLUMN "public"."guest_submissions"."parking_request_organization_id" IS 'Org scope for a parking broadcast request; required while parking_id is null (pre-claim).';



COMMENT ON COLUMN "public"."guest_submissions"."parking_broadcast_expires_at" IS 'TTL for the single broadcast round; expire-parking-broadcasts cron flips to NO_HOST_AVAILABLE past this.';



COMMENT ON COLUMN "public"."guest_submissions"."parking_claimed_at" IS 'Set by claim-parking-booking on the winning Accept.';



COMMENT ON COLUMN "public"."guest_submissions"."parking_endorsement_note" IS 'Host access instructions shown to the guest after Accept.';



COMMENT ON COLUMN "public"."guest_submissions"."document_share_token" IS 'Opaque token for /properties/:slug/document?token=&doc=gaf|pet — issued on demand from the Inbox share picker or booking Files tab. One token unlocks both approved documents for the booking.';



COMMENT ON COLUMN "public"."guest_submissions"."parking_broadcast_batch_number" IS 'Active ranked-dispatch round for a PENDING_HOST_ACCEPTANCE parking request; advanced by advanceOrTerminateParkingBatch() when a batch fully declines/expires with more candidates left.';



COMMENT ON COLUMN "public"."guest_submissions"."parking_pinned_id" IS 'Set when the guest requested one specific listing directly (not an org-wide search). Pinned requests stay single-round -- advanceOrTerminateParkingBatch never expands them to other parkings in the org once their one candidate''s batch is exhausted.';



COMMENT ON COLUMN "public"."guest_submissions"."guest_auth_user_id" IS 'Signed-in guest identity that submitted this parking request (submit-parking-booking-request now requires guest auth). Used for ownership checks on cancel/pay-now and anti-spam rate limiting (Phase 3 fast-follow).';



COMMENT ON COLUMN "public"."guest_submissions"."parking_payment_expires_at" IS 'TTL for the PENDING_PAYMENT window (same asymmetry as parking_broadcast_expires_at via parkingBroadcastTtlMs). Past this with no payment, runExpireParkingPayments() releases the claim and re-opens search (or terminates) via advanceOrTerminateParkingBatch.';



COMMENT ON COLUMN "public"."guest_submissions"."endorsement_sent_at" IS 'Parking marketplace flow only (governed by parkingStatusMachine.ts, distinct from the legacy property parking_endorsement_url upload field). Set once sendParkingEndorsementEmail succeeds -- guarded update, never overwritten. NULL + a paid status means the guest sees a "Request Endorsement" retry CTA.';



COMMENT ON COLUMN "public"."guest_submissions"."endorsement_send_error" IS 'Last send failure reason (e.g. no PMO email configured for the matching development). Cleared implicitly once endorsement_sent_at is set.';



COMMENT ON COLUMN "public"."guest_submissions"."endorsement_email_snapshot" IS 'Exact rendered HTML of the sent endorsement email, so the guest-facing in-app copy view is literally what was emailed rather than a re-render that can drift from the original.';



COMMENT ON COLUMN "public"."guest_submissions"."linked_property_booking_id" IS 'Set only on a parking_id row, pointing at the property_id row (this table also holds property bookings, mutually exclusive with parking_id via a CHECK constraint) it was self-served from via the marketplace flow. Ownership + linkability are verified in submit-parking-booking-request, not enforced here -- this table''s RLS is USING (true) by convention, real authorization lives in edge functions.';



COMMENT ON COLUMN "public"."guest_submissions"."parking_reminder_sent_at" IS 'Property booking only (need_parking = true, not yet linked to a marketplace booking). Set once the pre-arrival reminder cron sends its one-time self-serve link email -- guarded update dedupe guard, never overwritten.';



COMMENT ON COLUMN "public"."guest_submissions"."parking_booking_channel" IS 'How this parking request was sourced: standard (search/match engine) or direct_link (Phase 8 shareable host link, verified against parkings.direct_booking_token at submit time). Read once at payment-link creation to pick commission_pct vs direct_commission_pct, then that resolved rate is snapshotted onto parking_payment_transactions same as before — this column is not re-read after that point.';



COMMENT ON COLUMN "public"."guest_submissions"."external_source" IS 'Non-null => row was ingested from an OTA calendar feed; suppresses all guest-facing side effects.';



COMMENT ON COLUMN "public"."guest_submissions"."external_uid" IS 'Reservation UID from the provider .ics feed; sync identity, stable across date edits.';



COMMENT ON COLUMN "public"."guest_submissions"."guest_form_token" IS 'Opaque token in <origin>/form?complete=<token> for the host-forwarded guest-form completion flow (Airbnb bookings).';



COMMENT ON COLUMN "public"."guest_submissions"."next_stay_voucher_redeemed_at" IS 'When this booking''s awarded next-stay voucher was redeemed on a later booking.';



COMMENT ON COLUMN "public"."guest_submissions"."next_stay_voucher_redeemed_booking_id" IS 'Booking id that consumed this award (applied_voucher_source_booking_id on the redeeming row).';



COMMENT ON COLUMN "public"."guest_submissions"."applied_voucher_source_booking_id" IS 'Prior booking that awarded the voucher applied to this stay.';



COMMENT ON COLUMN "public"."guest_submissions"."applied_voucher_code" IS 'Snapshot of redeemed voucher code (e.g. OFF-10, FREE-STAY).';



COMMENT ON COLUMN "public"."guest_submissions"."applied_voucher_percent" IS 'Percent off applied to stay rate (1–100). Legacy peso awards may store 0 and use discount_php only.';



COMMENT ON COLUMN "public"."guest_submissions"."applied_voucher_discount_php" IS 'Peso discount locked when host sets booking_rate on review; null until then.';



COMMENT ON COLUMN "public"."guest_submissions"."workflow_email_manual_sent_at" IS 'Map of booking workflow email kind → last successful manual send (ISO timestamptz string). Used for Free-tier resend cooldown.';



COMMENT ON COLUMN "public"."guest_submissions"."cancellation_policy_snapshot" IS 'Immutable copy of the cancellation policy at booking time (policy + rendered copy + hash + capture source).';



COMMENT ON COLUMN "public"."guest_submissions"."booked_at" IS 'Guest commitment moment. Anchors the free-cancellation grace window.';



COMMENT ON COLUMN "public"."guest_submissions"."cancelled_by" IS 'Who cancelled: guest, host, ota (calendar sync), system (import revert).';



COMMENT ON COLUMN "public"."guest_submissions"."created_by_host_user_id" IS 'Host user who submitted a parking request on a guest behalf. Null for guest self-service.';



COMMENT ON COLUMN "public"."guest_submissions"."primary_identity_verification_id" IS 'Live identity verdict for the primary guest. Null for legacy uploaded IDs.';



COMMENT ON COLUMN "public"."guest_submissions"."guest_essentials_override" IS 'Per-booking essential overrides, e.g. {"doorCode": "4821"} for a rotating lock. Merged over property_guest_essentials when the trip payload is built.';



COMMENT ON COLUMN "public"."guest_submissions"."request_received_emailed_at" IS 'When the "Request received" guest email was sent. Answers support questions about whether the guest got a receipt.';



COMMENT ON COLUMN "public"."guest_submissions"."pre_arrival_emailed_at" IS 'When the pre-arrival reminder email was sent. Idempotency key for the pre-arrival-reminders cron.';



COMMENT ON COLUMN "public"."guest_submissions"."pending_review_chased_at" IS 'When the pending-review chase email was sent. Idempotency key and notice-period anchor for the pending-review-expiry cron.';



COMMENT ON COLUMN "public"."guest_submissions"."guest_trip_first_viewed_at" IS 'First authorised read of the guest trip page. Drives the one-off booking_trip_viewed host notification.';



COMMENT ON COLUMN "public"."guest_submissions"."attribution" IS 'First-touch UTM values + plan item code. No identifiers or PII.';



COMMENT ON CONSTRAINT "valid_dates" ON "public"."guest_submissions" IS 'Check-out may equal check-in (same-day stay) but never come before it. No grandfather clause: the 65 legacy rows were repaired on 2026-11-03.';



CREATE OR REPLACE FUNCTION "public"."claim_parking_booking_slot"("p_booking_id" "uuid", "p_parking_id" "uuid", "p_endorsement_note" "text", "p_payment_expires_at" timestamp with time zone) RETURNS "public"."guest_submissions"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_parking public.parkings%ROWTYPE;
  v_booking public.guest_submissions%ROWTYPE;
  v_check_in DATE;
  v_check_out DATE;
  v_now TIMESTAMPTZ := now();
  v_gap_minutes NUMERIC;
  v_check_in_time TIME;
  v_check_out_time TIME;
  v_turnover_minutes CONSTANT INTEGER := 30;
  v_row public.guest_submissions%ROWTYPE;
BEGIN
  -- Serialize every claim for this slot. Two different slots never block each other.
  PERFORM pg_advisory_xact_lock(hashtext(p_parking_id::text));

  SELECT * INTO v_parking
  FROM public.parkings
  WHERE id = p_parking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'parking_not_found';
  END IF;
  IF v_parking.status IS DISTINCT FROM 'ACTIVE' THEN
    RAISE EXCEPTION 'slot_unavailable';
  END IF;

  SELECT * INTO v_booking
  FROM public.guest_submissions
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_not_found';
  END IF;
  IF v_booking.status IS DISTINCT FROM 'PENDING_HOST_ACCEPTANCE' THEN
    RAISE EXCEPTION 'already_claimed';
  END IF;
  IF v_booking.parking_broadcast_expires_at IS NOT NULL
     AND v_booking.parking_broadcast_expires_at <= v_now THEN
    RAISE EXCEPTION 'offer_expired';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.parking_booking_broadcasts b
    WHERE b.booking_id = p_booking_id
      AND b.parking_id = p_parking_id
      AND b.response = 'pending'
  ) THEN
    RAISE EXCEPTION 'already_claimed';
  END IF;

  v_check_in := to_date(
    COALESCE(v_booking.parking_check_in_date, v_booking.check_in_date),
    'MM-DD-YYYY'
  );
  v_check_out := to_date(
    COALESCE(v_booking.parking_check_out_date, v_booking.check_out_date),
    'MM-DD-YYYY'
  );
  IF v_check_in IS NULL OR v_check_out IS NULL OR v_check_out <= v_check_in THEN
    RAISE EXCEPTION 'invalid_dates';
  END IF;

  -- Occupancy: any non-terminal booking that still holds these nights.
  IF EXISTS (
    SELECT 1
    FROM public.guest_submissions gs
    WHERE gs.parking_id = p_parking_id
      AND gs.id <> p_booking_id
      AND gs.status IN (
        'PENDING_PAYMENT',
        'PENDING_REVIEW',
        'READY_FOR_CHECKIN',
        'COMPLETED'
      )
      AND daterange(
            to_date(COALESCE(gs.parking_check_in_date, gs.check_in_date), 'MM-DD-YYYY'),
            to_date(COALESCE(gs.parking_check_out_date, gs.check_out_date), 'MM-DD-YYYY'),
            '[)'
          ) && daterange(v_check_in, v_check_out, '[)')
  ) THEN
    RAISE EXCEPTION 'slot_unavailable';
  END IF;

  -- Owner blocks: [start_date, end_date) overlaps the requested nights.
  IF EXISTS (
    SELECT 1
    FROM public.parking_blocked_dates pb
    WHERE pb.parking_id = p_parking_id
      AND pb.start_date < v_check_out
      AND pb.end_date > v_check_in
  ) THEN
    RAISE EXCEPTION 'slot_unavailable';
  END IF;

  -- Same-day turnover buffer, sourced from the listing's own standard times (matches
  -- parkingBroadcast.ts / parkingBroadcastRanking.ts).
  v_check_in_time := COALESCE(
    NULLIF(v_parking.settings->>'checkInTime', '')::time,
    '14:00'::time
  );
  v_check_out_time := COALESCE(
    NULLIF(v_parking.settings->>'checkOutTime', '')::time,
    '12:00'::time
  );
  v_gap_minutes := EXTRACT(EPOCH FROM (v_check_in_time - v_check_out_time)) / 60.0;

  IF v_gap_minutes < v_turnover_minutes AND EXISTS (
    SELECT 1
    FROM public.guest_submissions gs
    WHERE gs.parking_id = p_parking_id
      AND gs.id <> p_booking_id
      AND gs.status IN (
        'PENDING_PAYMENT',
        'PENDING_REVIEW',
        'READY_FOR_CHECKIN',
        'COMPLETED'
      )
      AND (
        to_date(COALESCE(gs.parking_check_in_date, gs.check_in_date), 'MM-DD-YYYY') = v_check_out
        OR to_date(COALESCE(gs.parking_check_out_date, gs.check_out_date), 'MM-DD-YYYY') = v_check_in
      )
  ) THEN
    RAISE EXCEPTION 'slot_unavailable';
  END IF;

  UPDATE public.guest_submissions
  SET status = 'PENDING_PAYMENT',
      status_updated_at = v_now,
      parking_id = p_parking_id,
      parking_claimed_at = v_now,
      parking_endorsement_note = NULLIF(btrim(COALESCE(p_endorsement_note, '')), ''),
      parking_payment_expires_at = p_payment_expires_at,
      updated_at = v_now
  WHERE id = p_booking_id
    AND status = 'PENDING_HOST_ACCEPTANCE'
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'already_claimed';
  END IF;

  UPDATE public.parking_booking_broadcasts
  SET response = 'claimed', responded_at = v_now, response_reason = NULL
  WHERE booking_id = p_booking_id
    AND parking_id = p_parking_id;

  UPDATE public.parking_booking_broadcasts
  SET response = 'expired', responded_at = v_now, response_reason = 'other_host_claimed'
  WHERE booking_id = p_booking_id
    AND response = 'pending';

  RETURN v_row;
END;
$$;


ALTER FUNCTION "public"."claim_parking_booking_slot"("p_booking_id" "uuid", "p_parking_id" "uuid", "p_endorsement_note" "text", "p_payment_expires_at" timestamp with time zone) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."claim_parking_booking_slot"("p_booking_id" "uuid", "p_parking_id" "uuid", "p_endorsement_note" "text", "p_payment_expires_at" timestamp with time zone) IS 'Atomic first-Accept-wins claim. Serializes per parking with pg_advisory_xact_lock, re-checks occupancy, blocked nights, the 30-minute turnover buffer, listing status and the offer TTL, then writes PENDING_PAYMENT. Raises slot_unavailable / offer_expired / already_claimed.';



CREATE OR REPLACE FUNCTION "public"."delete_voice_receptionist_transcript"("p_session_id" "uuid", "p_guest_user_id" "uuid") RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.voice_receptionist_sessions
    WHERE id = p_session_id
      AND guest_user_id = p_guest_user_id
  ) THEN
    RETURN FALSE;
  END IF;

  DELETE FROM public.voice_receptionist_transcript_turns
  WHERE session_id = p_session_id;

  UPDATE public.voice_receptionist_sessions
  SET
    transcript_status = 'discarded',
    client_report_hash = NULL,
    safety_flags = '{}',
    transcript_processed_at = NOW()
  WHERE id = p_session_id
    AND guest_user_id = p_guest_user_id;

  RETURN TRUE;
END;
$$;


ALTER FUNCTION "public"."delete_voice_receptionist_transcript"("p_session_id" "uuid", "p_guest_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."end_voice_receptionist_session"("p_session_id" "uuid", "p_guest_user_id" "uuid", "p_end_reason" "text", "p_failure_code" "text" DEFAULT NULL::"text") RETURNS TABLE("ended_at" timestamp with time zone, "duration_seconds" integer, "transitioned" boolean)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_session public.voice_receptionist_sessions;
  v_ended_at TIMESTAMPTZ := NOW();
  v_duration INT;
BEGIN
  SELECT * INTO v_session
  FROM public.voice_receptionist_sessions
  WHERE id = p_session_id
    AND guest_user_id = p_guest_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF v_session.status IN ('ended', 'failed', 'abandoned', 'expired') THEN
    RETURN QUERY SELECT
      COALESCE(v_session.ended_at, v_ended_at),
      COALESCE(v_session.duration_seconds, 0),
      FALSE;
    RETURN;
  END IF;

  v_duration := CASE
    WHEN v_session.status IN ('reserved', 'connecting') THEN 0
    ELSE GREATEST(
      0,
      EXTRACT(
        EPOCH FROM (v_ended_at - COALESCE(v_session.connected_at, v_session.started_at))
      )::INT
    )
  END;

  UPDATE public.voice_receptionist_sessions
  SET
    status = CASE
      WHEN p_end_reason IN ('error', 'provider_error', 'provider_go_away') THEN 'failed'
      WHEN p_end_reason = 'stale_reaper'
        AND v_session.status IN ('reserved', 'connecting') THEN 'failed'
      WHEN p_end_reason = 'stale_reaper' THEN 'abandoned'
      ELSE 'ended'
    END,
    ended_at = v_ended_at,
    duration_seconds = v_duration,
    end_reason = p_end_reason,
    failure_code = p_failure_code,
    last_activity_at = v_ended_at
  WHERE id = p_session_id;

  RETURN QUERY SELECT v_ended_at, v_duration, TRUE;
END;
$$;


ALTER FUNCTION "public"."end_voice_receptionist_session"("p_session_id" "uuid", "p_guest_user_id" "uuid", "p_end_reason" "text", "p_failure_code" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."ensure_telegram_multi_property_cron_dispatch"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '*/5 * * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/telegram-marketing-cron',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'telegram_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'X-Telegram-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'telegram_cron_secret')
      )
      ELSE jsonb_build_object('Content-Type', 'application/json')
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
  staff_cmd text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/telegram-staff-cron',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'telegram_staff_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'X-Telegram-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'telegram_staff_cron_secret')
      )
      ELSE jsonb_build_object('Content-Type', 'application/json')
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'pg_cron extension not installed');
  END IF;

  FOR r IN
    SELECT jobid FROM cron.job
    WHERE jobname LIKE 'telegram-marketing-daily-slot-%'
       OR jobname = 'telegram-marketing-daily-manila'
  LOOP
    PERFORM cron.unschedule(r.jobid);
  END LOOP;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'telegram-marketing-property-dispatch') THEN
    PERFORM cron.unschedule((SELECT jobid FROM cron.job WHERE jobname = 'telegram-marketing-property-dispatch' LIMIT 1));
  END IF;
  PERFORM cron.schedule('telegram-marketing-property-dispatch', cron_expr, v_cmd_body);

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'telegram-staff-property-dispatch') THEN
    PERFORM cron.unschedule((SELECT jobid FROM cron.job WHERE jobname = 'telegram-staff-property-dispatch' LIMIT 1));
  END IF;
  PERFORM cron.schedule('telegram-staff-property-dispatch', cron_expr, staff_cmd);

  RETURN jsonb_build_object(
    'ok', true,
    'marketingJob', 'telegram-marketing-property-dispatch',
    'staffJob', 'telegram-staff-property-dispatch',
    'cronExpr', cron_expr
  );
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'ensure_telegram_multi_property_cron_dispatch failed: ' || SQLERRM
    );
END;
$_$;


ALTER FUNCTION "public"."ensure_telegram_multi_property_cron_dispatch"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."ensure_telegram_multi_property_cron_dispatch"() IS 'Replaces per-slot marketing/staff pg_cron jobs with 5-min dispatchers. Edge handlers match each property Manila schedule.';



CREATE OR REPLACE FUNCTION "public"."get_ops_weekly_metrics"("p_since" timestamp with time zone, "p_until" timestamp with time zone) RETURNS "jsonb"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  SELECT jsonb_build_object(
    'bookings', jsonb_build_object(
      'created', (SELECT count(*) FROM public.guest_submissions WHERE created_at >= p_since AND created_at < p_until),
      'completed', (SELECT count(*) FROM public.guest_submissions WHERE status = 'COMPLETED' AND status_updated_at >= p_since AND status_updated_at < p_until),
      'cancelled', (SELECT count(*) FROM public.guest_submissions WHERE status = 'CANCELLED' AND status_updated_at >= p_since AND status_updated_at < p_until),
      'pending_review', (SELECT count(*) FROM public.guest_submissions WHERE status = 'PENDING_REVIEW'),
      'pending_documents', (SELECT count(*) FROM public.guest_submissions WHERE status = 'PENDING_DOCUMENTS'),
      'ready_for_checkin', (SELECT count(*) FROM public.guest_submissions WHERE status = 'READY_FOR_CHECKIN'),
      'ready_for_checkout', (SELECT count(*) FROM public.guest_submissions WHERE status = 'READY_FOR_CHECKOUT')
    ),
    'emails', jsonb_build_object(
      'processed', (SELECT count(*) FROM public.processed_emails WHERE processed_at >= p_since AND processed_at < p_until),
      'suppressed', (SELECT count(*) FROM public.email_suppressions WHERE suppressed_at >= p_since AND suppressed_at < p_until)
    ),
    'payments', jsonb_build_object(
      'parking_paid', (SELECT count(*) FROM public.parking_payment_transactions WHERE status = 'paid' AND created_at >= p_since AND created_at < p_until),
      'parking_failed', (SELECT count(*) FROM public.parking_payment_transactions WHERE status = 'failed' AND created_at >= p_since AND created_at < p_until),
      'org_paid', (SELECT count(*) FROM public.org_payment_transactions WHERE status = 'paid' AND created_at >= p_since AND created_at < p_until),
      'org_failed', (SELECT count(*) FROM public.org_payment_transactions WHERE status = 'failed' AND created_at >= p_since AND created_at < p_until)
    ),
    'support', jsonb_build_object(
      'opened', (SELECT count(*) FROM public.support_tickets WHERE created_at >= p_since AND created_at < p_until),
      'open_now', (SELECT count(*) FROM public.support_tickets WHERE status IN ('open', 'in_progress'))
    ),
    'social', jsonb_build_object(
      'webhook_events', (SELECT count(*) FROM public.meta_webhook_events WHERE processed_at >= p_since AND processed_at < p_until),
      'webhook_dead', (SELECT count(*) FROM public.meta_webhook_events WHERE status = 'dead' AND received_at >= p_since AND received_at < p_until)
    ),
    'ai', jsonb_build_object(
      'requests', (SELECT count(*) FROM public.ai_platform_usage_events WHERE created_at >= p_since AND created_at < p_until),
      'errors', (SELECT count(*) FROM public.ai_platform_usage_events WHERE status = 'error' AND created_at >= p_since AND created_at < p_until),
      'credits', (SELECT COALESCE(sum(credits_consumed), 0) FROM public.ai_platform_usage_events WHERE created_at >= p_since AND created_at < p_until)
    ),
    'activity', jsonb_build_object(
      'total', (SELECT count(*) FROM public.activity_log WHERE created_at >= p_since AND created_at < p_until),
      'destructive', (SELECT count(*) FROM public.activity_log WHERE severity = 'destructive' AND created_at >= p_since AND created_at < p_until)
    ),
    'ops', jsonb_build_object(
      'rate_limit_rows', (SELECT count(*) FROM public.request_rate_limits),
      'failing_jobs', (SELECT count(*) FROM public.system_job_heartbeats WHERE consecutive_failures > 0),
      'db_size_bytes', pg_database_size(current_database())
    )
  );
$$;


ALTER FUNCTION "public"."get_ops_weekly_metrics"("p_since" timestamp with time zone, "p_until" timestamp with time zone) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_ops_weekly_metrics"("p_since" timestamp with time zone, "p_until" timestamp with time zone) IS 'Database-only weekly aggregates for the operations report. service_role only.';



CREATE OR REPLACE FUNCTION "public"."get_system_health_capacity"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $_$
DECLARE
  v_buckets JSONB := NULL;
BEGIN
  BEGIN
    EXECUTE $q$
      SELECT COALESCE(jsonb_agg(row_to_json(b) ORDER BY b.bytes DESC), '[]'::jsonb)
      FROM (
        SELECT bucket_id AS bucket, count(*)::bigint AS objects,
               COALESCE(sum((metadata->>'size')::bigint), 0)::bigint AS bytes
        FROM storage.objects
        GROUP BY bucket_id
      ) b
    $q$ INTO v_buckets;
  EXCEPTION WHEN OTHERS THEN
    v_buckets := NULL;
  END;

  RETURN jsonb_build_object(
    'db_size_bytes', pg_database_size(current_database()),
    'tables', (
      SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.bytes DESC), '[]'::jsonb)
      FROM (
        SELECT c.relname AS name,
               pg_total_relation_size(c.oid)::bigint AS bytes,
               GREATEST(c.reltuples, 0)::bigint AS approx_rows
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r'
        ORDER BY pg_total_relation_size(c.oid) DESC
        LIMIT 10
      ) t
    ),
    'buckets', v_buckets
  );
END;
$_$;


ALTER FUNCTION "public"."get_system_health_capacity"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_system_health_snapshot"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $_$
DECLARE
  v_has_cron BOOLEAN := EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron');
  v_has_net BOOLEAN := EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net');
  v_cron_jobs JSONB := NULL;
  v_vault_names JSONB := NULL;
  v_telegram JSONB;
  v_result JSONB;
BEGIN
  IF v_has_cron THEN
    BEGIN
      EXECUTE $q$
        SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'jobname', jobname, 'schedule', schedule, 'active', active, 'command', command
        ) ORDER BY jobname), '[]'::jsonb)
        FROM cron.job
      $q$ INTO v_cron_jobs;
    EXCEPTION WHEN OTHERS THEN
      v_cron_jobs := NULL;
    END;
  END IF;

  -- Secret names only, never values.
  BEGIN
    EXECUTE $q$ SELECT COALESCE(jsonb_agg(name ORDER BY name), '[]'::jsonb) FROM vault.secrets WHERE name IS NOT NULL $q$
      INTO v_vault_names;
  EXCEPTION WHEN OTHERS THEN
    v_vault_names := NULL;
  END;

  -- Enabled Telegram bots across every channel table; missing creds means alerts never send.
  WITH bots AS (
    SELECT 'Admin alerts' AS channel, property_id, parking_id, bot_token_encrypted, chat_id_encrypted FROM public.telegram_admin_settings WHERE enabled
    UNION ALL SELECT 'Guest chat', property_id, parking_id, bot_token_encrypted, chat_id_encrypted FROM public.telegram_chat_settings WHERE enabled
    UNION ALL SELECT 'Marketing', property_id, parking_id, bot_token_encrypted, chat_id_encrypted FROM public.telegram_marketing_settings WHERE enabled
    UNION ALL SELECT 'Staff', property_id, parking_id, bot_token_encrypted, chat_id_encrypted FROM public.telegram_staff_settings WHERE enabled
    UNION ALL SELECT 'Finance', property_id, parking_id, bot_token_encrypted, chat_id_encrypted FROM public.telegram_finance_settings WHERE enabled
    UNION ALL SELECT 'Maintenance', property_id, parking_id, bot_token_encrypted, chat_id_encrypted FROM public.telegram_maintenance_settings WHERE enabled
    UNION ALL SELECT 'Parking', NULL::uuid, parking_id, bot_token_encrypted, chat_id_encrypted FROM public.telegram_parking_settings WHERE enabled
  ), missing AS (
    SELECT b.channel, COALESCE(p.name, pk.name) AS unit_name, o.name AS org_name, o.slug AS org_slug
    FROM bots b
    LEFT JOIN public.properties p ON p.id = b.property_id
    LEFT JOIN public.parkings pk ON pk.id = b.parking_id
    LEFT JOIN public.organizations o ON o.id = COALESCE(p.organization_id, pk.organization_id)
    WHERE b.bot_token_encrypted IS NULL OR b.chat_id_encrypted IS NULL
  )
  SELECT jsonb_build_object(
    'enabled', (SELECT count(*) FROM bots),
    'missing_creds', (SELECT count(*) FROM missing),
    'missing_items', (SELECT COALESCE(jsonb_agg(to_jsonb(m)), '[]'::jsonb) FROM (SELECT * FROM missing LIMIT 5) m)
  ) INTO v_telegram;

  SELECT jsonb_build_object(
    'extensions', jsonb_build_object('pg_cron', v_has_cron, 'pg_net', v_has_net),
    'cron_jobs', v_cron_jobs,
    'vault_secret_names', v_vault_names,
    'db_size_bytes', pg_database_size(current_database()),
    'heartbeats', (SELECT COALESCE(jsonb_agg(to_jsonb(h)), '[]'::jsonb) FROM public.system_job_heartbeats h),
    'probes', (SELECT COALESCE(jsonb_agg(to_jsonb(p)), '[]'::jsonb) FROM public.system_health_probe_results p),
    'platform_settings', (SELECT jsonb_build_object(
        'maintenance_mode', s.maintenance_mode,
        'signups_enabled', s.signups_enabled,
        'authenticated_rate_limit_enforce', s.authenticated_rate_limit_enforce
      ) FROM public.platform_settings s WHERE s.id = 1),
    'ai_settings', (SELECT jsonb_build_object(
        'enabled', g.enabled,
        'enforce_quotas', g.enforce_quotas,
        'voice_health_status', g.voice_receptionist_health_status,
        'voice_health_checked_at', g.voice_receptionist_health_checked_at,
        'voice_health_failure_code', g.voice_receptionist_health_failure_code
      ) FROM public.ai_platform_global_settings g WHERE g.id = 1),
    'meta', (SELECT jsonb_build_object(
        'total', count(*) FILTER (WHERE platform IN ('facebook', 'instagram')),
        'connected', count(*) FILTER (WHERE platform IN ('facebook', 'instagram') AND status = 'connected'),
        'error', count(*) FILTER (WHERE platform IN ('facebook', 'instagram') AND status = 'error'),
        'disconnected', count(*) FILTER (WHERE platform IN ('facebook', 'instagram') AND status = 'disconnected'),
        'token_expired', count(*) FILTER (WHERE platform IN ('facebook', 'instagram') AND status = 'connected'
          AND token_expires_at IS NOT NULL AND token_expires_at < now()),
        'token_expiring_7d', count(*) FILTER (WHERE platform IN ('facebook', 'instagram') AND status = 'connected'
          AND token_expires_at >= now() AND token_expires_at < now() + interval '7 days'),
        'webhook_unverified_24h', count(*) FILTER (WHERE platform IN ('facebook', 'instagram') AND status = 'connected'
          AND (webhook_last_verified_at IS NULL OR webhook_last_verified_at < now() - interval '24 hours')),
        'webhook_failing', count(*) FILTER (WHERE platform IN ('facebook', 'instagram') AND status = 'connected'
          AND webhook_verify_attempts > 0)
      ) FROM public.social_channel_connections),
    'meta_items', (SELECT COALESCE(jsonb_agg(to_jsonb(m)), '[]'::jsonb) FROM (
        SELECT c.display_name, c.platform, o.name AS org_name, o.slug AS org_slug,
               CASE
                 WHEN c.status = 'error' THEN 'Error'
                 WHEN c.token_expires_at < now() THEN 'Token expired'
                 WHEN c.webhook_verify_attempts > 0 THEN 'Webhook failing'
                 ELSE 'Token expires soon'
               END AS reason
        FROM public.social_channel_connections c
        JOIN public.organizations o ON o.id = c.organization_id
        WHERE c.platform IN ('facebook', 'instagram')
          AND (c.status = 'error'
            OR (c.status = 'connected' AND (c.webhook_verify_attempts > 0
              OR c.token_expires_at < now() + interval '7 days')))
        ORDER BY (c.status = 'error') DESC, c.token_expires_at NULLS LAST
        LIMIT 5
      ) m),
    'calendar_feeds', (SELECT jsonb_build_object(
        'active', count(*),
        'failing', count(*) FILTER (WHERE consecutive_failures >= 4),
        'stale_6h', count(*) FILTER (WHERE last_success_at IS NULL OR last_success_at < now() - interval '6 hours')
      ) FROM public.property_calendar_feeds WHERE is_active),
    'calendar_items', (SELECT COALESCE(jsonb_agg(to_jsonb(f)), '[]'::jsonb) FROM (
        SELECT COALESCE(cf.label, cf.provider) AS feed, p.name AS property_name, o.name AS org_name,
               o.slug AS org_slug, cf.consecutive_failures, left(cf.last_error, 120) AS last_error
        FROM public.property_calendar_feeds cf
        JOIN public.properties p ON p.id = cf.property_id
        JOIN public.organizations o ON o.id = p.organization_id
        WHERE cf.is_active AND cf.consecutive_failures >= 4
        ORDER BY cf.consecutive_failures DESC
        LIMIT 5
      ) f),
    'push', (SELECT jsonb_build_object(
        'active', count(*) FILTER (WHERE disabled_at IS NULL),
        'disabled', count(*) FILTER (WHERE disabled_at IS NOT NULL),
        'failing', count(*) FILTER (WHERE disabled_at IS NULL AND failure_count >= 3)
      ) FROM public.push_subscriptions),
    'marketing_jobs', (SELECT jsonb_build_object(
        'created_24h', count(*),
        'failed_24h', count(*) FILTER (WHERE job_status = 'failed'),
        'stuck', count(*) FILTER (WHERE job_status IN ('pending', 'processing', 'finalizing')
          AND created_at < now() - interval '30 minutes')
      ) FROM public.marketing_generation_jobs WHERE created_at > now() - interval '24 hours'),
    'telegram', v_telegram,
    'ai_providers', (SELECT COALESCE(jsonb_object_agg(provider, stats), '{}'::jsonb) FROM (
        SELECT provider, jsonb_build_object(
          'calls', count(*),
          'errors', count(*) FILTER (WHERE status = 'error'),
          'rate_limited', count(*) FILTER (WHERE error_code = 'rate_limited'),
          'auth', count(*) FILTER (WHERE error_code = 'auth'),
          'last_error_at', max(created_at) FILTER (WHERE status = 'error')
        ) AS stats
        FROM public.ai_platform_usage_events
        WHERE created_at > now() - interval '24 hours' AND provider IN ('gemini', 'groq')
        GROUP BY provider
      ) a),
    'email', jsonb_build_object(
        'bounced_7d', (SELECT count(*) FROM public.email_suppressions
          WHERE reason = 'bounced' AND suppressed_at > now() - interval '7 days'),
        'complained_7d', (SELECT count(*) FROM public.email_suppressions
          WHERE reason = 'complained' AND suppressed_at > now() - interval '7 days'),
        'inbound_7d', (SELECT count(*) FROM public.processed_emails
          WHERE processed_at > now() - interval '7 days'),
        'inbound_failed_7d', (SELECT count(*) FROM public.processed_emails
          WHERE status = 'failed' AND processed_at > now() - interval '7 days'),
        'inbound_last_at', (SELECT max(processed_at) FROM public.processed_emails)
      ),
    'paymongo_last_event_at', (SELECT max(created_at) FROM public.processed_paymongo_events)
  ) INTO v_result;

  RETURN v_result;
END;
$_$;


ALTER FUNCTION "public"."get_system_health_snapshot"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_voice_receptionist_operational_metrics"("p_days" integer DEFAULT 7) RETURNS "jsonb"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  WITH bounds AS (
    SELECT NOW() - (LEAST(GREATEST(p_days, 1), 30) || ' days')::INTERVAL AS since
  ),
  sessions AS (
    SELECT *
    FROM public.voice_receptionist_sessions, bounds
    WHERE started_at >= bounds.since
  ),
  attempts AS (
    SELECT *
    FROM public.voice_receptionist_start_attempts, bounds
    WHERE created_at >= bounds.since
  ),
  tools AS (
    SELECT *
    FROM public.voice_receptionist_tool_metrics, bounds
    WHERE created_at >= bounds.since
  )
  SELECT jsonb_build_object(
    'days', LEAST(GREATEST(p_days, 1), 30),
    'sessions', (SELECT COUNT(*) FROM sessions),
    'startupMs', jsonb_build_object(
      'p50', (SELECT ROUND(PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY client_setup_ms)) FROM sessions WHERE client_setup_ms IS NOT NULL),
      'p95', (SELECT ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY client_setup_ms)) FROM sessions WHERE client_setup_ms IS NOT NULL)
    ),
    'firstAudioMs', jsonb_build_object(
      'p50', (SELECT ROUND(PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY client_first_audio_ms)) FROM sessions WHERE client_first_audio_ms IS NOT NULL),
      'p95', (SELECT ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY client_first_audio_ms)) FROM sessions WHERE client_first_audio_ms IS NOT NULL)
    ),
    'toolMs', jsonb_build_object(
      'p50', (SELECT ROUND(PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY duration_ms)) FROM tools),
      'p95', (SELECT ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY duration_ms)) FROM tools)
    ),
    'sessionSeconds', jsonb_build_object(
      'p50', (SELECT ROUND(PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY duration_seconds)) FROM sessions WHERE duration_seconds IS NOT NULL),
      'p95', (SELECT ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY duration_seconds)) FROM sessions WHERE duration_seconds IS NOT NULL)
    ),
    'reconnects', jsonb_build_object(
      'p50', (SELECT ROUND(PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY reconnect_count)) FROM sessions),
      'p95', (SELECT ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY reconnect_count)) FROM sessions)
    ),
    'completionRatePct', (
      SELECT ROUND(
        100.0 * COUNT(*) FILTER (WHERE status = 'ended') /
        NULLIF(COUNT(*) FILTER (WHERE status IN ('ended', 'failed', 'abandoned', 'expired')), 0),
        1
      )
      FROM sessions
    ),
    'alerts', jsonb_build_object(
      'providerFailureRateHigh', (
        SELECT COALESCE(
          100.0 * COUNT(*) FILTER (WHERE outcome = 'provider_failed') / NULLIF(COUNT(*), 0) >= 5,
          FALSE
        ) FROM attempts
      ),
      'reconnectRateHigh', (
        SELECT COALESCE(
          100.0 * COUNT(*) FILTER (WHERE reconnect_count > 0) / NULLIF(COUNT(*), 0) >= 10,
          FALSE
        ) FROM sessions
      ),
      'abandonmentRateHigh', (
        SELECT COALESCE(
          100.0 * COUNT(*) FILTER (WHERE status IN ('abandoned', 'expired')) / NULLIF(COUNT(*), 0) >= 5,
          FALSE
        ) FROM sessions
      ),
      'quotaPressureHigh', (
        SELECT COALESCE(
          100.0 * COUNT(*) FILTER (WHERE outcome = 'cap_denied') / NULLIF(COUNT(*), 0) >= 5,
          FALSE
        ) FROM attempts
      )
    )
  );
$$;


ALTER FUNCTION "public"."get_voice_receptionist_operational_metrics"("p_days" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."guard_guest_submission_property_live"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  listing_status TEXT;
BEGIN
  IF NEW.property_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.status = 'IMPORTED' OR NEW.external_feed_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  SELECT status INTO listing_status
  FROM public.properties
  WHERE id = NEW.property_id;

  IF listing_status IS NOT NULL AND listing_status <> 'ACTIVE' THEN
    RAISE EXCEPTION 'PROPERTY_NOT_ACCEPTING_BOOKINGS'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."guard_guest_submission_property_live"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."guard_guest_submission_property_live"() IS 'Rejects a new guest booking when its property is not ACTIVE. OTA imports are exempt.';



CREATE OR REPLACE FUNCTION "public"."guest_reputation"("p_guest_user_id" "uuid", "p_identity_key" "text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  result JSONB;
BEGIN
  IF p_guest_user_id IS NULL AND (p_identity_key IS NULL OR p_identity_key = '') THEN
    RETURN jsonb_build_object(
      'reviewCount', 0,
      'avgOverall', NULL,
      'categoryAvgs', '{}'::jsonb,
      'wouldHostAgainRate', NULL,
      'topStrengthTags', '[]'::jsonb,
      'topIssueTags', '[]'::jsonb,
      'lastStayAt', NULL
    );
  END IF;

  WITH matched AS (
    SELECT *
    FROM public.host_guest_reviews
    WHERE status = 'published'
      AND (
        (p_guest_user_id IS NOT NULL AND guest_user_id = p_guest_user_id)
        OR (p_identity_key IS NOT NULL AND p_identity_key <> '' AND guest_identity_key = p_identity_key)
      )
  ),
  strength AS (
    SELECT tag, COUNT(*) AS n
    FROM matched, unnest(strength_tags) AS tag
    GROUP BY tag
    ORDER BY n DESC
    LIMIT 5
  ),
  issue AS (
    SELECT tag, COUNT(*) AS n
    FROM matched, unnest(issue_tags) AS tag
    GROUP BY tag
    ORDER BY n DESC
    LIMIT 5
  )
  SELECT jsonb_build_object(
    'reviewCount', (SELECT COUNT(*) FROM matched),
    'avgOverall', (SELECT ROUND(AVG(overall_rating)::numeric, 2) FROM matched),
    'categoryAvgs', jsonb_build_object(
      'cleanliness', (SELECT ROUND(AVG(cleanliness_rating)::numeric, 2) FROM matched),
      'communication', (SELECT ROUND(AVG(communication_rating)::numeric, 2) FROM matched),
      'houseRules', (SELECT ROUND(AVG(house_rules_rating)::numeric, 2) FROM matched)
    ),
    'wouldHostAgainRate', (
      SELECT CASE WHEN COUNT(*) > 0
        THEN ROUND((COUNT(*) FILTER (WHERE would_host_again))::numeric / COUNT(*), 2)
      END
      FROM matched
    ),
    'topStrengthTags', COALESCE((SELECT jsonb_agg(tag) FROM strength), '[]'::jsonb),
    'topIssueTags', COALESCE((SELECT jsonb_agg(tag) FROM issue), '[]'::jsonb),
    'lastStayAt', (SELECT MAX(submitted_at) FROM matched)
  )
  INTO result;

  RETURN result;
END;
$$;


ALTER FUNCTION "public"."guest_reputation"("p_guest_user_id" "uuid", "p_identity_key" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."host_review_due_counts"("p_property_ids" "uuid"[]) RETURNS TABLE("property_id" "uuid", "due_count" bigint)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT w.property_id, COUNT(*) AS due_count
  FROM public.booking_review_windows w
  WHERE w.property_id = ANY (COALESCE(p_property_ids, ARRAY[]::UUID[]))
    AND w.published_at IS NULL
    AND w.closes_at > now()
    AND NOT EXISTS (
      SELECT 1 FROM public.host_guest_reviews h WHERE h.booking_id = w.booking_id
    )
  GROUP BY w.property_id;
$$;


ALTER FUNCTION "public"."host_review_due_counts"("p_property_ids" "uuid"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."host_reviews_to_write"("p_property_id" "uuid", "p_after_closes_at" timestamp with time zone, "p_after_booking_id" "uuid", "p_limit" integer) RETURNS TABLE("booking_id" "uuid", "closes_at" timestamp with time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT w.booking_id, w.closes_at
  FROM public.booking_review_windows w
  WHERE w.property_id = p_property_id
    AND w.published_at IS NULL
    AND w.closes_at > now()
    AND NOT EXISTS (
      SELECT 1 FROM public.host_guest_reviews h WHERE h.booking_id = w.booking_id
    )
    AND (
      p_after_closes_at IS NULL
      OR (w.closes_at, w.booking_id) > (p_after_closes_at, COALESCE(p_after_booking_id, '00000000-0000-0000-0000-000000000000'::UUID))
    )
  ORDER BY w.closes_at, w.booking_id
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100);
$$;


ALTER FUNCTION "public"."host_reviews_to_write"("p_property_id" "uuid", "p_after_closes_at" timestamp with time zone, "p_after_booking_id" "uuid", "p_limit" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."host_reviews_to_write_for_properties"("p_property_ids" "uuid"[], "p_limit" integer) RETURNS TABLE("booking_id" "uuid", "property_id" "uuid", "closes_at" timestamp with time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT w.booking_id, w.property_id, w.closes_at
  FROM public.booking_review_windows w
  WHERE w.property_id = ANY (COALESCE(p_property_ids, ARRAY[]::UUID[]))
    AND w.published_at IS NULL
    AND w.closes_at > now()
    AND NOT EXISTS (
      SELECT 1 FROM public.host_guest_reviews h WHERE h.booking_id = w.booking_id
    )
  ORDER BY w.closes_at, w.booking_id
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 500);
$$;


ALTER FUNCTION "public"."host_reviews_to_write_for_properties"("p_property_ids" "uuid"[], "p_limit" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."inbox_apply_meta_edit"("p_organization_id" "uuid", "p_external_message_id" "text", "p_body_text" "text", "p_edited_at" timestamp with time zone) RETURNS boolean
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  WITH updated AS (
    UPDATE public.social_messages m
    SET body_text = COALESCE(NULLIF(p_body_text, ''), m.body_text),
        edited_at = GREATEST(COALESCE(m.edited_at, p_edited_at), p_edited_at)
    WHERE m.organization_id = p_organization_id
      AND m.external_message_id = p_external_message_id
      AND m.deleted_at IS NULL
    RETURNING m.id, m.conversation_id, m.sent_at
  )
  SELECT EXISTS (SELECT 1 FROM updated);
$$;


ALTER FUNCTION "public"."inbox_apply_meta_edit"("p_organization_id" "uuid", "p_external_message_id" "text", "p_body_text" "text", "p_edited_at" timestamp with time zone) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."inbox_apply_meta_edit"("p_organization_id" "uuid", "p_external_message_id" "text", "p_body_text" "text", "p_edited_at" timestamp with time zone) IS 'Apply a guest message edit. False when the message is unknown or already deleted.';



CREATE OR REPLACE FUNCTION "public"."inbox_apply_meta_message"("p" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_org uuid := NULLIF(p->>'organization_id', '')::uuid;
  v_connection uuid := NULLIF(p->>'connection_id', '')::uuid;
  v_platform text := NULLIF(p->>'platform', '');
  v_thread text := NULLIF(p->>'external_thread_id', '');
  v_direction text := NULLIF(p->>'direction', '');
  v_mid text := NULLIF(p->>'external_message_id', '');
  v_sent_at timestamptz := COALESCE(NULLIF(p->>'sent_at', '')::timestamptz, now());
  v_conv_id uuid;
  v_conversation_created boolean := false;
  v_message_id uuid;
  v_inserted boolean := false;
BEGIN
  IF v_org IS NULL OR v_connection IS NULL OR v_platform IS NULL OR v_thread IS NULL
     OR v_mid IS NULL OR v_direction NOT IN ('inbound', 'outbound') THEN
    RAISE EXCEPTION
      'inbox_apply_meta_message: organization_id, connection_id, platform, external_thread_id, external_message_id and inbound|outbound direction are required';
  END IF;

  INSERT INTO public.social_conversations (
    organization_id, connection_id, platform, conversation_type, external_thread_id,
    external_participant_id, participant_name, participant_avatar_url, last_message_at
  ) VALUES (
    v_org, v_connection, v_platform, 'dm', v_thread,
    NULLIF(p->>'external_participant_id', ''),
    NULLIF(p->>'participant_name', ''),
    NULLIF(p->>'participant_avatar_url', ''),
    v_sent_at
  )
  ON CONFLICT (organization_id, platform, external_thread_id) DO NOTHING
  RETURNING id INTO v_conv_id;

  IF v_conv_id IS NOT NULL THEN
    v_conversation_created := true;
  ELSE
    SELECT id INTO v_conv_id
    FROM public.social_conversations
    WHERE organization_id = v_org AND platform = v_platform AND external_thread_id = v_thread;

    -- Identity is filled when missing and never overwritten: a webhook name is often absent
    -- and an import should not clobber a good profile with an empty one.
    UPDATE public.social_conversations c
    SET
      participant_name = COALESCE(
        NULLIF(c.participant_name, ''), NULLIF(p->>'participant_name', ''), c.participant_name
      ),
      participant_avatar_url = COALESCE(
        NULLIF(c.participant_avatar_url, ''),
        NULLIF(p->>'participant_avatar_url', ''),
        c.participant_avatar_url
      ),
      external_participant_id = COALESCE(
        c.external_participant_id, NULLIF(p->>'external_participant_id', '')
      )
    WHERE c.id = v_conv_id;
  END IF;

  INSERT INTO public.social_messages (
    organization_id, conversation_id, direction, external_message_id, body_text,
    attachments, sent_at, delivery_status, sent_by_user_id, is_ai_generated,
    message_tag, reply_to_message_id, reply_preview_text, template_snapshot,
    message_kind, client_message_id, source, sender_app, routing
  ) VALUES (
    v_org, v_conv_id, v_direction, v_mid, NULLIF(p->>'body_text', ''),
    COALESCE(p->'attachments', '[]'::jsonb),
    v_sent_at,
    NULLIF(p->>'delivery_status', ''),
    NULLIF(p->>'sent_by_user_id', '')::uuid,
    COALESCE(NULLIF(p->>'is_ai_generated', '')::boolean, false),
    NULLIF(p->>'message_tag', ''),
    NULLIF(p->>'reply_to_message_id', '')::uuid,
    NULLIF(p->>'reply_preview_text', ''),
    p->'template_snapshot',
    COALESCE(NULLIF(p->>'message_kind', ''), 'text'),
    NULLIF(p->>'client_message_id', ''),
    COALESCE(NULLIF(p->>'source', ''), 'webhook'),
    NULLIF(p->>'sender_app', ''),
    NULLIF(p->>'routing', '')
  )
  ON CONFLICT (external_message_id) DO UPDATE SET
    -- Fill metadata that is still null, so an echo that lands before the send row does not
    -- wipe sent_by_user_id, the AI flag or the reply link.
    sent_by_user_id = COALESCE(social_messages.sent_by_user_id, EXCLUDED.sent_by_user_id),
    is_ai_generated = social_messages.is_ai_generated OR EXCLUDED.is_ai_generated,
    message_tag = COALESCE(social_messages.message_tag, EXCLUDED.message_tag),
    reply_to_message_id = COALESCE(
      social_messages.reply_to_message_id, EXCLUDED.reply_to_message_id
    ),
    reply_preview_text = COALESCE(social_messages.reply_preview_text, EXCLUDED.reply_preview_text),
    template_snapshot = COALESCE(social_messages.template_snapshot, EXCLUDED.template_snapshot),
    client_message_id = COALESCE(social_messages.client_message_id, EXCLUDED.client_message_id),
    sender_app = COALESCE(social_messages.sender_app, EXCLUDED.sender_app),
    routing = COALESCE(social_messages.routing, EXCLUDED.routing),
    delivery_status = COALESCE(social_messages.delivery_status, EXCLUDED.delivery_status),
    -- Stored text never regresses to null.
    body_text = COALESCE(NULLIF(social_messages.body_text, ''), EXCLUDED.body_text),
    -- Attachments only fill in when the stored copy has none.
    attachments = CASE
      WHEN jsonb_typeof(social_messages.attachments) = 'array'
        AND jsonb_array_length(social_messages.attachments) > 0
        THEN social_messages.attachments
      ELSE EXCLUDED.attachments
    END
  RETURNING id, (xmax = 0) INTO v_message_id, v_inserted;

  IF v_inserted THEN
    PERFORM public.inbox_bump_conversation(
      v_conv_id,
      v_sent_at,
      v_direction,
      NULLIF(p->>'subject_preview', ''),
      NULLIF(p->>'last_inbound_at', '')::timestamptz,
      NULLIF(p->>'messaging_window_expires_at', '')::timestamptz,
      COALESCE(
        NULLIF(p->>'unread_delta', '')::int,
        CASE WHEN v_direction = 'inbound' THEN 1 ELSE 0 END
      ),
      COALESCE(NULLIF(p->>'guest_unread_delta', '')::int, 0)
    );
  END IF;

  RETURN jsonb_build_object(
    'conversation_id', v_conv_id,
    'message_id', v_message_id,
    'inserted', v_inserted,
    'conversation_created', v_conversation_created
  );
END;
$$;


ALTER FUNCTION "public"."inbox_apply_meta_message"("p" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."inbox_apply_meta_message"("p" "jsonb") IS 'Single writer for Meta messages and their conversation summary. Idempotent on external_message_id; side effects key off inserted.';



CREATE OR REPLACE FUNCTION "public"."inbox_apply_meta_reaction"("p_organization_id" "uuid", "p_external_message_id" "text", "p_reactions" "jsonb") RETURNS boolean
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  WITH updated AS (
    UPDATE public.social_messages m
    SET reactions = COALESCE(p_reactions, '{}'::jsonb)
    WHERE m.organization_id = p_organization_id
      AND m.external_message_id = p_external_message_id
    RETURNING m.id
  )
  SELECT EXISTS (SELECT 1 FROM updated);
$$;


ALTER FUNCTION "public"."inbox_apply_meta_reaction"("p_organization_id" "uuid", "p_external_message_id" "text", "p_reactions" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."inbox_apply_meta_reaction"("p_organization_id" "uuid", "p_external_message_id" "text", "p_reactions" "jsonb") IS 'Store the guest reaction map on one message. False when the message is not stored yet.';



CREATE OR REPLACE FUNCTION "public"."inbox_apply_meta_read"("p_organization_id" "uuid", "p_platform" "text", "p_external_thread_id" "text", "p_read_at" timestamp with time zone) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_conversation_id uuid;
BEGIN
  SELECT c.id INTO v_conversation_id
  FROM public.social_conversations c
  WHERE c.organization_id = p_organization_id
    AND c.platform = p_platform
    AND c.external_thread_id = p_external_thread_id
  LIMIT 1;

  IF v_conversation_id IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.social_messages m
  SET read_at = p_read_at, delivery_status = 'read'
  WHERE m.conversation_id = v_conversation_id
    AND m.direction = 'outbound'
    AND m.read_at IS NULL
    AND m.deleted_at IS NULL
    AND m.sent_at <= p_read_at;

  UPDATE public.social_conversations c
  SET
    guest_last_read_at = GREATEST(COALESCE(c.guest_last_read_at, p_read_at), p_read_at),
    updated_at = now()
  WHERE c.id = v_conversation_id;
END;
$$;


ALTER FUNCTION "public"."inbox_apply_meta_read"("p_organization_id" "uuid", "p_platform" "text", "p_external_thread_id" "text", "p_read_at" timestamp with time zone) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."inbox_apply_meta_read"("p_organization_id" "uuid", "p_platform" "text", "p_external_thread_id" "text", "p_read_at" timestamp with time zone) IS 'Guest read watermark: marks the host outbound messages read and moves guest_last_read_at. Never touches the host unread count.';



CREATE OR REPLACE FUNCTION "public"."inbox_apply_meta_referral"("p_organization_id" "uuid", "p_platform" "text", "p_external_thread_id" "text", "p_referral" "jsonb") RETURNS boolean
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  WITH updated AS (
    UPDATE public.social_conversations c
    SET referral = COALESCE(p_referral, c.referral),
        referral_at = COALESCE(c.referral_at, now()),
        updated_at = now()
    WHERE c.organization_id = p_organization_id
      AND c.platform = p_platform
      AND c.external_thread_id = p_external_thread_id
    RETURNING c.id
  )
  SELECT EXISTS (SELECT 1 FROM updated);
$$;


ALTER FUNCTION "public"."inbox_apply_meta_referral"("p_organization_id" "uuid", "p_platform" "text", "p_external_thread_id" "text", "p_referral" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."inbox_apply_meta_referral"("p_organization_id" "uuid", "p_platform" "text", "p_external_thread_id" "text", "p_referral" "jsonb") IS 'Record where a guest came from on their thread. False when the thread is not stored yet.';



CREATE OR REPLACE FUNCTION "public"."inbox_apply_meta_seen"("p_organization_id" "uuid", "p_external_message_id" "text", "p_read_at" timestamp with time zone) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_conversation_id uuid;
BEGIN
  UPDATE public.social_messages m
  SET read_at = COALESCE(m.read_at, p_read_at), delivery_status = 'read'
  WHERE m.organization_id = p_organization_id
    AND m.external_message_id = p_external_message_id
    AND m.direction = 'outbound'
  RETURNING m.conversation_id INTO v_conversation_id;

  IF v_conversation_id IS NOT NULL THEN
    UPDATE public.social_conversations c
    SET guest_last_read_at = GREATEST(COALESCE(c.guest_last_read_at, p_read_at), p_read_at),
        updated_at = now()
    WHERE c.id = v_conversation_id;
  END IF;
END;
$$;


ALTER FUNCTION "public"."inbox_apply_meta_seen"("p_organization_id" "uuid", "p_external_message_id" "text", "p_read_at" timestamp with time zone) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."inbox_apply_meta_seen"("p_organization_id" "uuid", "p_external_message_id" "text", "p_read_at" timestamp with time zone) IS 'Instagram seen receipt: marks one outbound message read and moves guest_last_read_at.';



CREATE OR REPLACE FUNCTION "public"."inbox_apply_meta_unsend"("p_organization_id" "uuid", "p_external_message_id" "text") RETURNS boolean
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  WITH updated AS (
    UPDATE public.social_messages m
    SET deleted_at = now(),
        body_text = NULL,
        attachments = '[]'::jsonb
    WHERE m.organization_id = p_organization_id
      AND m.external_message_id = p_external_message_id
      AND m.deleted_at IS NULL
    RETURNING m.id
  )
  SELECT EXISTS (SELECT 1 FROM updated);
$$;


ALTER FUNCTION "public"."inbox_apply_meta_unsend"("p_organization_id" "uuid", "p_external_message_id" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."inbox_apply_meta_unsend"("p_organization_id" "uuid", "p_external_message_id" "text") IS 'Soft-delete a guest message the guest unsent. Idempotent.';



CREATE OR REPLACE FUNCTION "public"."inbox_broadcast"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'realtime', 'pg_temp'
    AS $$
DECLARE
  v_org uuid;
  v_kind text;
  v_conversation_id uuid;
  v_connection_id uuid;
  v_platform text;
  v_property_id uuid;
  v_parking_id uuid;
BEGIN
  -- realtime.send lands only on recent Supabase stacks; skip cleanly elsewhere.
  IF to_regprocedure('realtime.send(jsonb, text, text, boolean)') IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_TABLE_NAME = 'social_conversations' THEN
    v_org := NEW.organization_id;
    v_conversation_id := NEW.id;
    v_connection_id := NEW.connection_id;
    v_platform := NEW.platform;
    v_property_id := NEW.property_id;
    v_parking_id := NEW.parking_id;
    v_kind := CASE WHEN TG_OP = 'INSERT' THEN 'conversation_created' ELSE 'conversation_updated' END;
  ELSE
    v_org := NEW.organization_id;
    v_conversation_id := NEW.conversation_id;
    v_kind := 'message_updated';
    SELECT c.connection_id, c.platform, c.property_id, c.parking_id
    INTO v_connection_id, v_platform, v_property_id, v_parking_id
    FROM public.social_conversations c
    WHERE c.id = NEW.conversation_id;
  END IF;

  IF v_org IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  PERFORM realtime.send(
    jsonb_build_object(
      'v', 1,
      'kind', v_kind,
      'conversation_id', v_conversation_id,
      'connection_id', v_connection_id,
      'platform', v_platform,
      'property_id', v_property_id,
      'parking_id', v_parking_id,
      'at', now()
    ),
    'inbox',
    'inbox:org:' || v_org::text,
    true  -- private topic, gated by the realtime.messages policy below
  );

  RETURN COALESCE(NEW, OLD);
EXCEPTION
  WHEN OTHERS THEN
    -- A live signal must never fail or slow the write it is reporting.
    RETURN COALESCE(NEW, OLD);
END;
$$;


ALTER FUNCTION "public"."inbox_broadcast"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."inbox_broadcast"() IS 'Pushes an ids-only signal to the private Realtime topic inbox:org:<organization_id> on conversation and message changes. Never carries a name or a message body.';



CREATE OR REPLACE FUNCTION "public"."inbox_bump_conversation"("p_conversation_id" "uuid", "p_sent_at" timestamp with time zone, "p_direction" "text", "p_subject_preview" "text" DEFAULT NULL::"text", "p_last_inbound_at" timestamp with time zone DEFAULT NULL::timestamp with time zone, "p_messaging_window_expires_at" timestamp with time zone DEFAULT NULL::timestamp with time zone, "p_unread_delta" integer DEFAULT 0, "p_guest_unread_delta" integer DEFAULT 0) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  -- An inbound message is itself the newest inbound message; the import can also supply one
  -- explicitly when the newest message overall is outbound.
  v_newest_inbound timestamptz;
BEGIN
  IF p_direction IS NULL OR p_direction NOT IN ('inbound', 'outbound') THEN
    RAISE EXCEPTION 'inbox_bump_conversation: direction must be inbound or outbound';
  END IF;

  v_newest_inbound := GREATEST(
    CASE WHEN p_direction = 'inbound' THEN p_sent_at ELSE NULL END,
    p_last_inbound_at
  );

  UPDATE public.social_conversations c
  SET
    last_message_at = GREATEST(c.last_message_at, p_sent_at),
    subject_preview = CASE
      WHEN p_subject_preview IS NOT NULL AND p_sent_at >= c.last_message_at
        THEN LEFT(p_subject_preview, 500)
      ELSE c.subject_preview
    END,
    reply_status = CASE
      WHEN p_sent_at >= c.last_message_at
        THEN CASE WHEN p_direction = 'outbound' THEN 'replied' ELSE 'pending' END
      ELSE c.reply_status
    END,
    last_inbound_at = CASE
      WHEN v_newest_inbound IS NOT NULL
        THEN GREATEST(COALESCE(c.last_inbound_at, v_newest_inbound), v_newest_inbound)
      ELSE c.last_inbound_at
    END,
    messaging_window_expires_at = CASE
      WHEN p_messaging_window_expires_at IS NOT NULL
        THEN GREATEST(
          COALESCE(c.messaging_window_expires_at, p_messaging_window_expires_at),
          p_messaging_window_expires_at
        )
      ELSE c.messaging_window_expires_at
    END,
    unread_count = GREATEST(
      0,
      c.unread_count
      + CASE
          WHEN p_direction <> 'inbound' OR p_unread_delta = 0 THEN 0
          WHEN c.host_last_read_at IS NOT NULL AND p_sent_at <= c.host_last_read_at THEN 0
          ELSE p_unread_delta
        END
    ),
    guest_unread_count = GREATEST(0, c.guest_unread_count + p_guest_unread_delta),
    updated_at = now()
  WHERE c.id = p_conversation_id;
END;
$$;


ALTER FUNCTION "public"."inbox_bump_conversation"("p_conversation_id" "uuid", "p_sent_at" timestamp with time zone, "p_direction" "text", "p_subject_preview" "text", "p_last_inbound_at" timestamp with time zone, "p_messaging_window_expires_at" timestamp with time zone, "p_unread_delta" integer, "p_guest_unread_delta" integer) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."inbox_bump_conversation"("p_conversation_id" "uuid", "p_sent_at" timestamp with time zone, "p_direction" "text", "p_subject_preview" "text", "p_last_inbound_at" timestamp with time zone, "p_messaging_window_expires_at" timestamp with time zone, "p_unread_delta" integer, "p_guest_unread_delta" integer) IS 'Forward-only conversation summary bump. Atomic unread increment, never a reset. Phase 1 of the guest inbox meta sync overhaul.';



CREATE OR REPLACE FUNCTION "public"."inbox_changed_conversations"("p_organization_id" "uuid", "p_since" timestamp with time zone, "p_limit" integer DEFAULT 200) RETURNS TABLE("id" "uuid", "connection_id" "uuid", "platform" "text", "external_thread_id" "text", "external_participant_id" "text", "participant_name" "text", "participant_avatar_url" "text", "subject_preview" "text", "last_message_at" timestamp with time zone, "last_inbound_at" timestamp with time zone, "unread_count" integer, "guest_unread_count" integer, "reply_status" "text", "messaging_window_expires_at" timestamp with time zone, "property_id" "uuid", "parking_id" "uuid", "guest_last_read_at" timestamp with time zone, "host_last_read_at" timestamp with time zone, "history_gap_at" timestamp with time zone, "thread_owner" "text", "updated_at" timestamp with time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT
    c.id, c.connection_id, c.platform, c.external_thread_id, c.external_participant_id,
    c.participant_name, c.participant_avatar_url, c.subject_preview, c.last_message_at,
    c.last_inbound_at, c.unread_count, c.guest_unread_count, c.reply_status,
    c.messaging_window_expires_at, c.property_id, c.parking_id, c.guest_last_read_at,
    c.host_last_read_at, c.history_gap_at, c.thread_owner, c.updated_at
  FROM public.social_conversations c
  WHERE c.organization_id = p_organization_id
    AND c.updated_at > (p_since - interval '30 seconds')
  ORDER BY c.updated_at, c.id
  LIMIT GREATEST(p_limit, 1);
$$;


ALTER FUNCTION "public"."inbox_changed_conversations"("p_organization_id" "uuid", "p_since" timestamp with time zone, "p_limit" integer) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."inbox_changed_conversations"("p_organization_id" "uuid", "p_since" timestamp with time zone, "p_limit" integer) IS 'Threads updated after the cursor, with a 30-second overlap so out-of-order commits are not missed.';



CREATE TABLE IF NOT EXISTS "public"."social_messages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "conversation_id" "uuid" NOT NULL,
    "direction" "text" NOT NULL,
    "external_message_id" "text" NOT NULL,
    "body_text" "text",
    "attachments" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "sent_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "delivery_status" "text",
    "sent_by_user_id" "uuid",
    "is_ai_generated" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "read_at" timestamp with time zone,
    "edited_at" timestamp with time zone,
    "deleted_at" timestamp with time zone,
    "reply_to_message_id" "uuid",
    "reply_preview_text" "text",
    "guest_reply_email_sent_at" timestamp with time zone,
    "source_mode" "text" DEFAULT 'text'::"text" NOT NULL,
    "message_tag" "text",
    "message_kind" "text" DEFAULT 'text'::"text" NOT NULL,
    "template_snapshot" "jsonb",
    "client_message_id" "text",
    "source" "text",
    "sender_app" "text",
    "routing" "text",
    "reactions" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "send_error_code" "text",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "social_messages_direction_check" CHECK (("direction" = ANY (ARRAY['inbound'::"text", 'outbound'::"text"]))),
    CONSTRAINT "social_messages_message_kind_check" CHECK (("message_kind" = ANY (ARRAY['text'::"text", 'template'::"text", 'postback'::"text", 'unsupported'::"text", 'story_reply'::"text", 'share'::"text", 'reaction'::"text", 'edit'::"text"]))),
    CONSTRAINT "social_messages_message_tag_check" CHECK ((("message_tag" IS NULL) OR ("message_tag" = 'human_agent'::"text"))),
    CONSTRAINT "social_messages_routing_check" CHECK ((("routing" IS NULL) OR ("routing" = ANY (ARRAY['messaging'::"text", 'standby'::"text"])))),
    CONSTRAINT "social_messages_sender_app_check" CHECK ((("sender_app" IS NULL) OR ("sender_app" = ANY (ARRAY['kame'::"text", 'meta'::"text", 'other'::"text"])))),
    CONSTRAINT "social_messages_source_check" CHECK ((("source" IS NULL) OR ("source" = ANY (ARRAY['webhook'::"text", 'reconcile'::"text", 'import'::"text", 'kame_send'::"text", 'web_chat'::"text"])))),
    CONSTRAINT "social_messages_source_mode_check" CHECK (("source_mode" = ANY (ARRAY['text'::"text", 'voice'::"text"])))
);

ALTER TABLE ONLY "public"."social_messages" REPLICA IDENTITY FULL;


ALTER TABLE "public"."social_messages" OWNER TO "postgres";


COMMENT ON COLUMN "public"."social_messages"."guest_reply_email_sent_at" IS 'When an offline guest reply notification email was sent for this outbound web message.';



COMMENT ON COLUMN "public"."social_messages"."message_kind" IS 'text for normal replies, template when the reply carries a property template snapshot.';



COMMENT ON COLUMN "public"."social_messages"."template_snapshot" IS 'Rendered property template snapshot: templateKey, name, category, html, sectionImageUrl, propertyId.';



COMMENT ON COLUMN "public"."social_messages"."client_message_id" IS 'Composer submit id. Unique, so a retried send or a redelivered outbox row cannot duplicate the message.';



COMMENT ON COLUMN "public"."social_messages"."source" IS 'How the row was written: webhook, reconcile, import, kame_send, web_chat.';



COMMENT ON COLUMN "public"."social_messages"."sender_app" IS 'Which app sent an outbound message: kame, meta (Business Suite), or another app.';



COMMENT ON COLUMN "public"."social_messages"."routing" IS 'Meta routing channel: messaging (app owns the chat) or standby (another app owns it).';



COMMENT ON COLUMN "public"."social_messages"."reactions" IS 'Meta reactions on the message, keyed by kind. Empty when none.';



CREATE OR REPLACE FUNCTION "public"."inbox_changed_messages"("p_organization_id" "uuid", "p_conversation_id" "uuid", "p_since" timestamp with time zone, "p_limit" integer DEFAULT 200) RETURNS SETOF "public"."social_messages"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT m.*
  FROM public.social_messages m
  WHERE m.organization_id = p_organization_id
    AND m.conversation_id = p_conversation_id
    AND m.updated_at > (p_since - interval '30 seconds')
  ORDER BY m.updated_at, m.id
  LIMIT GREATEST(p_limit, 1);
$$;


ALTER FUNCTION "public"."inbox_changed_messages"("p_organization_id" "uuid", "p_conversation_id" "uuid", "p_since" timestamp with time zone, "p_limit" integer) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."inbox_changed_messages"("p_organization_id" "uuid", "p_conversation_id" "uuid", "p_since" timestamp with time zone, "p_limit" integer) IS 'Messages inserted or updated after the cursor for one thread, with a 30-second overlap.';



CREATE OR REPLACE FUNCTION "public"."inbox_mark_host_read"("p_organization_id" "uuid", "p_conversation_id" "uuid", "p_read_at" timestamp with time zone DEFAULT "now"()) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  UPDATE public.social_messages m
  SET read_at = p_read_at, delivery_status = 'read'
  WHERE m.organization_id = p_organization_id
    AND m.conversation_id = p_conversation_id
    AND m.direction = 'inbound'
    AND m.read_at IS NULL
    AND m.deleted_at IS NULL;

  UPDATE public.social_conversations c
  SET unread_count = 0, host_last_read_at = p_read_at, updated_at = now()
  WHERE c.organization_id = p_organization_id AND c.id = p_conversation_id;
END;
$$;


ALTER FUNCTION "public"."inbox_mark_host_read"("p_organization_id" "uuid", "p_conversation_id" "uuid", "p_read_at" timestamp with time zone) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."inbox_mark_host_read"("p_organization_id" "uuid", "p_conversation_id" "uuid", "p_read_at" timestamp with time zone) IS 'Host opened the thread: clear the host unread badge and mark inbound messages read.';



CREATE OR REPLACE FUNCTION "public"."increment_ai_dashboard_assistant_usage_daily"("p_organization_id" "uuid", "p_usage_date" "date", "p_messages" integer DEFAULT 0, "p_write_actions" integer DEFAULT 0, "p_credits" numeric DEFAULT 0) RETURNS TABLE("message_count" integer, "write_action_count" integer)
    LANGUAGE "sql"
    SET "search_path" TO 'public'
    AS $$
  INSERT INTO public.ai_dashboard_assistant_usage_daily AS u
    (organization_id, usage_date, message_count, write_action_count, credits_consumed)
  VALUES
    (p_organization_id, p_usage_date, GREATEST(p_messages, 0), GREATEST(p_write_actions, 0), GREATEST(p_credits, 0))
  ON CONFLICT (organization_id, usage_date) DO UPDATE SET
    message_count = u.message_count + EXCLUDED.message_count,
    write_action_count = u.write_action_count + EXCLUDED.write_action_count,
    credits_consumed = u.credits_consumed + EXCLUDED.credits_consumed
  RETURNING u.message_count, u.write_action_count;
$$;


ALTER FUNCTION "public"."increment_ai_dashboard_assistant_usage_daily"("p_organization_id" "uuid", "p_usage_date" "date", "p_messages" integer, "p_write_actions" integer, "p_credits" numeric) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."increment_ai_platform_property_usage_daily"("p_organization_id" "uuid", "p_property_id" "uuid", "p_usage_date" "date", "p_call_count" integer, "p_input_tokens" bigint, "p_output_tokens" bigint, "p_estimated_cost_usd" numeric, "p_credits_consumed" numeric DEFAULT 0) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  INSERT INTO public.ai_platform_property_usage_daily (
    organization_id,
    property_id,
    usage_date,
    call_count,
    input_tokens,
    output_tokens,
    estimated_cost_usd,
    credits_consumed
  )
  VALUES (
    p_organization_id,
    p_property_id,
    p_usage_date,
    p_call_count,
    p_input_tokens,
    p_output_tokens,
    p_estimated_cost_usd,
    p_credits_consumed
  )
  ON CONFLICT (property_id, usage_date) DO UPDATE SET
    call_count = ai_platform_property_usage_daily.call_count + EXCLUDED.call_count,
    input_tokens = ai_platform_property_usage_daily.input_tokens + EXCLUDED.input_tokens,
    output_tokens = ai_platform_property_usage_daily.output_tokens + EXCLUDED.output_tokens,
    estimated_cost_usd = ai_platform_property_usage_daily.estimated_cost_usd + EXCLUDED.estimated_cost_usd,
    credits_consumed = ai_platform_property_usage_daily.credits_consumed + EXCLUDED.credits_consumed;
END;
$$;


ALTER FUNCTION "public"."increment_ai_platform_property_usage_daily"("p_organization_id" "uuid", "p_property_id" "uuid", "p_usage_date" "date", "p_call_count" integer, "p_input_tokens" bigint, "p_output_tokens" bigint, "p_estimated_cost_usd" numeric, "p_credits_consumed" numeric) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."increment_ai_platform_usage_daily"("p_organization_id" "uuid", "p_usage_date" "date", "p_call_count" integer, "p_input_tokens" bigint, "p_output_tokens" bigint, "p_estimated_cost_usd" numeric, "p_credits_consumed" numeric DEFAULT 0) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  INSERT INTO public.ai_platform_usage_daily (
    organization_id,
    usage_date,
    call_count,
    input_tokens,
    output_tokens,
    estimated_cost_usd,
    credits_consumed
  )
  VALUES (
    p_organization_id,
    p_usage_date,
    p_call_count,
    p_input_tokens,
    p_output_tokens,
    p_estimated_cost_usd,
    p_credits_consumed
  )
  ON CONFLICT (organization_id, usage_date) DO UPDATE SET
    call_count = ai_platform_usage_daily.call_count + EXCLUDED.call_count,
    input_tokens = ai_platform_usage_daily.input_tokens + EXCLUDED.input_tokens,
    output_tokens = ai_platform_usage_daily.output_tokens + EXCLUDED.output_tokens,
    estimated_cost_usd = ai_platform_usage_daily.estimated_cost_usd + EXCLUDED.estimated_cost_usd,
    credits_consumed = ai_platform_usage_daily.credits_consumed + EXCLUDED.credits_consumed;
END;
$$;


ALTER FUNCTION "public"."increment_ai_platform_usage_daily"("p_organization_id" "uuid", "p_usage_date" "date", "p_call_count" integer, "p_input_tokens" bigint, "p_output_tokens" bigint, "p_estimated_cost_usd" numeric, "p_credits_consumed" numeric) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_voice_receptionist_mint_failure_rate_high"("p_days" integer DEFAULT 7) RETURNS boolean
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT COALESCE(
    100.0 * COUNT(*) FILTER (WHERE failure_code = 'token_mint_failed') /
    NULLIF(COUNT(*), 0) >= 3,
    FALSE
  )
  FROM public.voice_receptionist_start_attempts
  WHERE created_at >= NOW() - (LEAST(GREATEST(p_days, 1), 30) || ' days')::INTERVAL;
$$;


ALTER FUNCTION "public"."is_voice_receptionist_mint_failure_rate_high"("p_days" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."list_active_wrapper_rate_limits"("p_since" timestamp with time zone, "p_min_count" integer DEFAULT 1) RETURNS TABLE("scope" "text", "identity" "text", "window_start" timestamp with time zone, "count" integer)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT scope, identity, window_start, count
  FROM public.request_rate_limits
  WHERE scope LIKE 'wrapper-default:%'
    AND window_start >= p_since
    AND count >= p_min_count
  ORDER BY count DESC, window_start DESC
  LIMIT 500;
$$;


ALTER FUNCTION "public"."list_active_wrapper_rate_limits"("p_since" timestamp with time zone, "p_min_count" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."list_all_organizations_for_platform_admin"() RETURNS TABLE("id" "uuid", "owner_id" "uuid", "name" "text", "slug" "text", "description" "text", "logo_url" "text", "settings" "jsonb", "host_modes" "text"[], "created_at" timestamp with time zone, "updated_at" timestamp with time zone, "access_kind" "text", "plan_limited" boolean)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
SELECT
  o.id, o.owner_id, o.name, o.slug, o.description, o.logo_url, o.settings,
  o.host_modes, o.created_at, o.updated_at,
  'platform_admin'::text AS access_kind,
  false AS plan_limited
FROM public.organizations o
ORDER BY o.name;
$$;


ALTER FUNCTION "public"."list_all_organizations_for_platform_admin"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."list_all_organizations_for_platform_admin"() IS 'Every org for a super admin. One round trip; replaces a full-table select through PostgREST.';



CREATE OR REPLACE FUNCTION "public"."list_bookings_page"("p_org_id" "uuid" DEFAULT NULL::"uuid", "p_property_id" "uuid" DEFAULT NULL::"uuid", "p_parking_id" "uuid" DEFAULT NULL::"uuid", "p_property_ids" "uuid"[] DEFAULT NULL::"uuid"[], "p_parking_ids" "uuid"[] DEFAULT NULL::"uuid"[], "p_extra_booking_ids" "uuid"[] DEFAULT NULL::"uuid"[], "p_booking_kind" "text" DEFAULT NULL::"text", "p_q" "text" DEFAULT NULL::"text", "p_status" "text"[] DEFAULT NULL::"text"[], "p_from" "date" DEFAULT NULL::"date", "p_to" "date" DEFAULT NULL::"date", "p_has_pets" boolean DEFAULT NULL::boolean, "p_need_parking" boolean DEFAULT NULL::boolean, "p_sort" "text" DEFAULT 'status_priority:asc'::"text", "p_page" integer DEFAULT 1, "p_limit" integer DEFAULT 31, "p_show_completed" boolean DEFAULT false, "p_expand_imported" boolean DEFAULT false) RETURNS TABLE("rows" "jsonb", "total" bigint)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
WITH scoped AS (
  SELECT gs.*
  FROM public.guest_submissions gs
  WHERE
    -- Single property scope.
    (p_property_id IS NOT NULL AND gs.property_id = p_property_id)
    -- Single parking scope, plus pre-claim broadcast candidates passed by id.
    OR (
      p_parking_id IS NOT NULL
      AND (
        gs.parking_id = p_parking_id
        OR (p_extra_booking_ids IS NOT NULL AND gs.id = ANY (p_extra_booking_ids))
      )
    )
    -- Org-wide scope: resolve the relation through its parent listing, never by
    -- materialising an id list (that breaks URI/payload limits at scale).
    OR (
      p_org_id IS NOT NULL
      AND (
        (
          p_booking_kind IS DISTINCT FROM 'parking'
          AND EXISTS (
            SELECT 1 FROM public.properties p
            WHERE p.id = gs.property_id AND p.organization_id = p_org_id
          )
        )
        OR (
          p_booking_kind IS DISTINCT FROM 'property'
          AND EXISTS (
            SELECT 1 FROM public.parkings k
            WHERE k.id = gs.parking_id AND k.organization_id = p_org_id
          )
        )
        -- Pre-claim org-wide requests have parking_id = null but are scoped to the org.
        OR (
          p_booking_kind IS DISTINCT FROM 'property'
          AND gs.parking_request_organization_id = p_org_id
          AND gs.status = 'PENDING_HOST_ACCEPTANCE'
        )
      )
    )
    -- Scoped admin: explicit assigned listing ids (small sets by design).
    OR (
      p_property_id IS NULL AND p_parking_id IS NULL AND p_org_id IS NULL
      AND (
        (p_property_ids IS NOT NULL AND gs.property_id = ANY (p_property_ids))
        OR (p_parking_ids IS NOT NULL AND gs.parking_id = ANY (p_parking_ids))
        -- Pre-claim broadcast requests for an assigned parking.
        OR (
          p_parking_ids IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM public.parking_booking_broadcasts b
            WHERE b.booking_id = gs.id
              AND b.parking_id = ANY (p_parking_ids)
              AND b.response = 'pending'
          )
        )
      )
    )
),
filtered AS (
  SELECT s.*
  FROM scoped s
  WHERE
    (p_booking_kind IS NULL
      OR (p_booking_kind = 'property' AND s.property_id IS NOT NULL)
      OR (p_booking_kind = 'parking'
          AND (s.parking_id IS NOT NULL OR s.parking_request_organization_id IS NOT NULL)))
    AND (
      p_q IS NULL OR p_q = ''
      OR s.guest_facebook_name ILIKE '%' || p_q || '%'
      OR s.primary_guest_name ILIKE '%' || p_q || '%'
      OR s.guest_email ILIKE '%' || p_q || '%'
      OR s.guest_phone_number ILIKE '%' || p_q || '%'
      OR s.guest_address ILIKE '%' || p_q || '%'
      OR s.nationality ILIKE '%' || p_q || '%'
      OR s.guest2_name ILIKE '%' || p_q || '%'
      OR s.guest3_name ILIKE '%' || p_q || '%'
      OR s.guest4_name ILIKE '%' || p_q || '%'
      OR s.guest5_name ILIKE '%' || p_q || '%'
      OR s.pet_name ILIKE '%' || p_q || '%'
      OR s.pet_type ILIKE '%' || p_q || '%'
      OR s.pet_breed ILIKE '%' || p_q || '%'
      OR s.car_plate_number ILIKE '%' || p_q || '%'
      OR s.car_brand_model ILIKE '%' || p_q || '%'
      OR s.car_color ILIKE '%' || p_q || '%'
      OR s.guest_special_requests ILIKE '%' || p_q || '%'
      OR s.find_us_details ILIKE '%' || p_q || '%'
    )
    AND (
      p_status IS NULL OR cardinality(p_status) = 0
      OR s.status = ANY (p_status)
      OR (p_expand_imported AND 'IMPORTED' = ANY (p_status) AND s.imported_from_batch_id IS NOT NULL)
    )
    AND (p_has_pets IS NULL OR s.has_pets = p_has_pets)
    AND (p_need_parking IS NULL OR s.need_parking = p_need_parking)
    -- Date range: NULL -> open bound. Malformed text yields NULL and is
    -- excluded from a bounded range (same behaviour as the finance SQL path).
    AND (p_from IS NULL OR s.check_in_date_sql >= p_from)
    AND (p_to IS NULL OR s.check_in_date_sql <= p_to)
    -- Default visibility: cancelled/completed hidden unless explicitly asked for.
    AND (
      p_status IS NOT NULL AND 'CANCELLED' = ANY (p_status)
      OR s.status <> 'CANCELLED'
    )
    AND (
      p_show_completed
      OR (p_status IS NOT NULL AND 'COMPLETED' = ANY (p_status))
      OR s.status <> 'COMPLETED'
    )
),
counted AS (
  SELECT count(*)::bigint AS total FROM filtered
),
ordered AS (
  SELECT
    f.*,
    CASE WHEN p_sort = 'status_priority:asc' THEN
      CASE f.status
        WHEN 'PENDING_SD_REFUND' THEN 0
        WHEN 'PENDING_REVIEW' THEN 1
        WHEN 'PENDING_DOCUMENTS' THEN 2
        WHEN 'PENDING_GAF' THEN 3
        WHEN 'PENDING_PARKING_REQUEST' THEN 4
        WHEN 'PENDING_PET_REQUEST' THEN 5
        WHEN 'READY_FOR_CHECKOUT' THEN 6
        WHEN 'READY_FOR_CHECKIN' THEN 7
        WHEN 'COMPLETED' THEN 8
        WHEN 'CANCELLED' THEN 9
        WHEN 'IMPORTED' THEN 10
        ELSE 50
      END
    END AS sort_priority,
    CASE WHEN p_sort = 'status_priority:asc'
      AND f.status IN ('PENDING_REVIEW', 'PENDING_DOCUMENTS')
      THEN abs(
        coalesce(f.check_in_date_sql, DATE '9999-12-31')
        - (now() AT TIME ZONE 'Asia/Manila')::date
      )
    END AS sort_proximity,
    CASE WHEN p_sort IN ('status_priority:asc', 'check_in_date:asc')
      THEN coalesce(f.check_in_date_sql, DATE '0001-01-01')
    END AS sort_check_in_asc,
    CASE WHEN p_sort = 'check_in_date:desc'
      THEN coalesce(f.check_in_date_sql, DATE '9999-12-31')
    END AS sort_check_in_desc,
    CASE WHEN p_sort = 'created_at:asc' THEN f.created_at END AS sort_created_asc,
    CASE WHEN p_sort = 'created_at:desc' THEN f.created_at END AS sort_created_desc
  FROM filtered f
  ORDER BY
    sort_priority ASC,
    sort_proximity ASC,
    sort_check_in_asc ASC,
    sort_check_in_desc DESC,
    sort_created_asc ASC,
    sort_created_desc DESC,
    f.created_at DESC
  LIMIT greatest(p_limit, 1)
  OFFSET greatest(p_page - 1, 0) * greatest(p_limit, 1)
)
SELECT
  -- Aggregate ORDER BY is explicit: a CTE's physical row order is not a
  -- contract, and parallel plans can otherwise return an unordered page.
  coalesce(
    jsonb_agg(
      to_jsonb(o) - 'sort_priority' - 'sort_proximity' - 'sort_check_in_asc'
        - 'sort_check_in_desc' - 'sort_created_asc' - 'sort_created_desc'
      ORDER BY
        o.sort_priority ASC,
        o.sort_proximity ASC,
        o.sort_check_in_asc ASC,
        o.sort_check_in_desc DESC,
        o.sort_created_asc ASC,
        o.sort_created_desc DESC,
        o.created_at DESC
    ),
    '[]'::jsonb
  ),
  (SELECT total FROM counted)
FROM ordered o;
$$;


ALTER FUNCTION "public"."list_bookings_page"("p_org_id" "uuid", "p_property_id" "uuid", "p_parking_id" "uuid", "p_property_ids" "uuid"[], "p_parking_ids" "uuid"[], "p_extra_booking_ids" "uuid"[], "p_booking_kind" "text", "p_q" "text", "p_status" "text"[], "p_from" "date", "p_to" "date", "p_has_pets" boolean, "p_need_parking" boolean, "p_sort" "text", "p_page" integer, "p_limit" integer, "p_show_completed" boolean, "p_expand_imported" boolean) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."list_bookings_page"("p_org_id" "uuid", "p_property_id" "uuid", "p_parking_id" "uuid", "p_property_ids" "uuid"[], "p_parking_ids" "uuid"[], "p_extra_booking_ids" "uuid"[], "p_booking_kind" "text", "p_q" "text", "p_status" "text"[], "p_from" "date", "p_to" "date", "p_has_pets" boolean, "p_need_parking" boolean, "p_sort" "text", "p_page" integer, "p_limit" integer, "p_show_completed" boolean, "p_expand_imported" boolean) IS 'One page of the admin bookings list plus the filtered total. Pushes filtering, sorting, and pagination into Postgres so a tenant history never materialises in the Edge Function. Sort order mirrors _shared/bookingsListSort.ts. service_role only.';



CREATE OR REPLACE FUNCTION "public"."list_marketing_ai_sessions"("p_property_id" "uuid", "p_output" "text", "p_query" "text", "p_deleted" boolean, "p_cursor_at" timestamp with time zone, "p_cursor_id" "uuid", "p_limit" integer) RETURNS TABLE("id" "uuid", "output" "text", "title" "text", "theme_key" "text", "created_at" timestamp with time zone, "updated_at" timestamp with time zone, "deleted_at" timestamp with time zone, "sort_at" timestamp with time zone, "version_count" integer, "in_flight" boolean, "cover_url" "text", "cover_poster_url" "text", "cover_path" "text", "cover_media" "text", "cover_aspect" "text")
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  SELECT
    s.id,
    s.output,
    s.title,
    s.theme_key,
    s.created_at,
    s.updated_at,
    s.deleted_at,
    CASE WHEN p_deleted THEN s.deleted_at ELSE s.updated_at END AS sort_at,
    (
      (SELECT COUNT(*) FROM public.marketing_generation_jobs j WHERE j.session_id = s.id)
      + (SELECT COUNT(*) FROM public.marketing_ai_post_versions v WHERE v.session_id = s.id)
    )::INT AS version_count,
    EXISTS (
      SELECT 1 FROM public.marketing_generation_jobs j
      WHERE j.session_id = s.id AND j.job_status IN ('pending', 'processing', 'finalizing')
    ) AS in_flight,
    cover.url,
    cover.poster_url,
    cover.path,
    cover.media,
    cover.aspect
  FROM public.marketing_ai_sessions s
  LEFT JOIN LATERAL (
    SELECT c.url, c.poster_url, c.path, c.media, c.aspect
    FROM (
      SELECT
        j.output_url AS url,
        CASE WHEN j.media_type = 'video' THEN j.reference_urls[1] END AS poster_url,
        NULL::TEXT AS path,
        j.media_type AS media,
        j.aspect_ratio AS aspect,
        j.created_at AS at
      FROM public.marketing_generation_jobs j
      WHERE j.session_id = s.id AND j.job_status = 'completed' AND j.output_url IS NOT NULL
      UNION ALL
      SELECT NULL, NULL, v.preview_path, 'post', v.format, v.created_at
      FROM public.marketing_ai_post_versions v
      WHERE v.session_id = s.id AND v.preview_path IS NOT NULL
    ) c
    ORDER BY c.at DESC
    LIMIT 1
  ) cover ON TRUE
  WHERE s.property_id = p_property_id
    AND (CASE WHEN p_deleted THEN s.deleted_at IS NOT NULL ELSE s.deleted_at IS NULL END)
    AND (p_output IS NULL OR s.output = p_output)
    AND (p_query IS NULL OR s.title ILIKE '%' || replace(replace(replace(p_query, '\', '\\'), '%', '\%'), '_', '\_') || '%')
    AND (
      p_cursor_at IS NULL
      OR (CASE WHEN p_deleted THEN s.deleted_at ELSE s.updated_at END, s.id) < (p_cursor_at, p_cursor_id)
    )
  ORDER BY sort_at DESC, s.id DESC
  LIMIT LEAST(GREATEST(p_limit, 1), 61);
$$;


ALTER FUNCTION "public"."list_marketing_ai_sessions"("p_property_id" "uuid", "p_output" "text", "p_query" "text", "p_deleted" boolean, "p_cursor_at" timestamp with time zone, "p_cursor_id" "uuid", "p_limit" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."list_marketing_library"("p_property_id" "uuid", "p_content_type" "text", "p_kind" "text" DEFAULT 'design'::"text", "p_theme_key" "text" DEFAULT NULL::"text", "p_query" "text" DEFAULT NULL::"text", "p_aspect" "text" DEFAULT NULL::"text", "p_deleted" boolean DEFAULT false, "p_sort" "text" DEFAULT 'updated'::"text", "p_cursor_key" "text" DEFAULT NULL::"text", "p_cursor_id" "uuid" DEFAULT NULL::"uuid", "p_limit" integer DEFAULT 24) RETURNS TABLE("id" "uuid", "name" "text", "kind" "text", "content_type" "text", "platform" "text", "aspect_preset" "text", "theme_key" "text", "group_id" "uuid", "source_template_id" "text", "thumbnail_path" "text", "ai_generated" boolean, "is_collage" boolean, "theme_hash" "text", "created_at" timestamp with time zone, "updated_at" timestamp with time zone, "deleted_at" timestamp with time zone, "group_size" integer, "group_members" "jsonb", "sort_key" "text", "preview_styles" "jsonb")
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  WITH scoped AS (
    SELECT t.*, COALESCE(t.group_id, t.id) AS gkey
    FROM public.marketing_templates t
    WHERE t.property_id = p_property_id
      AND t.content_type = p_content_type
      AND t.kind = p_kind
      AND (CASE WHEN p_deleted THEN t.deleted_at IS NOT NULL ELSE t.deleted_at IS NULL END)
      AND (p_theme_key IS NULL OR t.theme_key = p_theme_key)
  ),
  grouped AS (
    SELECT
      s.gkey,
      COUNT(*)::INTEGER AS group_size,
      jsonb_agg(
        jsonb_build_object('id', s.id, 'aspectPreset', s.aspect_preset, 'updatedAt', s.updated_at)
        ORDER BY s.updated_at DESC, s.id DESC
      ) AS group_members
    FROM scoped s
    GROUP BY s.gkey
  ),
  reps AS (
    SELECT DISTINCT ON (s.gkey) s.*
    FROM scoped s
    ORDER BY s.gkey, s.updated_at DESC, s.id DESC
  ),
  keyed AS (
    SELECT
      r.*,
      g.group_size,
      g.group_members,
      CASE p_sort
        WHEN 'name' THEN lower(r.name)
        WHEN 'created' THEN to_char(r.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US')
        ELSE to_char(
          COALESCE(CASE WHEN p_deleted THEN r.deleted_at END, r.updated_at) AT TIME ZONE 'UTC',
          'YYYY-MM-DD"T"HH24:MI:SS.US'
        )
      END AS sort_key
    FROM reps r
    JOIN grouped g ON g.gkey = r.gkey
    WHERE (p_query IS NULL OR r.name ILIKE '%' || replace(replace(replace(p_query, '\', '\\'), '%', '\%'), '_', '\_') || '%')
      AND (
        p_aspect IS NULL
        OR g.group_members @> jsonb_build_array(jsonb_build_object('aspectPreset', p_aspect))
      )
  )
  SELECT
    k.id,
    k.name,
    k.kind,
    k.content_type,
    k.platform,
    k.aspect_preset,
    k.theme_key,
    k.group_id,
    k.source_template_id,
    k.thumbnail_path,
    COALESCE(k.design_json->>'aiGenerated', 'false') = 'true' AS ai_generated,
    (k.design_json->'polotno'->'custom'->'collage') IS NOT NULL AS is_collage,
    k.design_json->>'themeHash' AS theme_hash,
    k.created_at,
    k.updated_at,
    k.deleted_at,
    k.group_size,
    k.group_members,
    k.sort_key,
    -- Calendars without a stored thumbnail draw from their styles (a light SVG on the card).
    CASE
      WHEN k.content_type = 'calendar' AND k.thumbnail_path IS NULL THEN k.design_json->'styles'
    END AS preview_styles
  FROM keyed k
  WHERE p_cursor_key IS NULL
     OR (
       CASE WHEN p_sort = 'name'
         THEN (k.sort_key, k.id) > (p_cursor_key, p_cursor_id)
         ELSE (k.sort_key, k.id) < (p_cursor_key, p_cursor_id)
       END
     )
  ORDER BY
    CASE WHEN p_sort = 'name' THEN k.sort_key END ASC,
    CASE WHEN p_sort = 'name' THEN k.id END ASC,
    CASE WHEN p_sort <> 'name' THEN k.sort_key END DESC,
    CASE WHEN p_sort <> 'name' THEN k.id END DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 24), 1), 61);
$$;


ALTER FUNCTION "public"."list_marketing_library"("p_property_id" "uuid", "p_content_type" "text", "p_kind" "text", "p_theme_key" "text", "p_query" "text", "p_aspect" "text", "p_deleted" boolean, "p_sort" "text", "p_cursor_key" "text", "p_cursor_id" "uuid", "p_limit" integer) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."list_marketing_library"("p_property_id" "uuid", "p_content_type" "text", "p_kind" "text", "p_theme_key" "text", "p_query" "text", "p_aspect" "text", "p_deleted" boolean, "p_sort" "text", "p_cursor_key" "text", "p_cursor_id" "uuid", "p_limit" integer) IS 'Marketing Studio Library page: one row per size group, newest first (or by name / created), keyset cursor (sort_key, id). Service role only (marketing-templates edge).';



CREATE OR REPLACE FUNCTION "public"."list_user_organizations"("p_user_id" "uuid", "p_platform_admin" boolean DEFAULT false) RETURNS TABLE("id" "uuid", "owner_id" "uuid", "name" "text", "slug" "text", "description" "text", "logo_url" "text", "settings" "jsonb", "host_modes" "text"[], "created_at" timestamp with time zone, "updated_at" timestamp with time zone, "access_kind" "text", "plan_limited" boolean)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $_$
WITH
  owned AS (
    SELECT o.id AS organization_id
    FROM public.organizations o
    WHERE o.owner_id = p_user_id
  ),
  active_property AS (
    SELECT pm.property_id
    FROM public.property_members pm
    WHERE pm.user_id = p_user_id
      AND pm.status = 'active'
  ),
  limited_property AS (
    SELECT pm.property_id
    FROM public.property_members pm
    WHERE pm.user_id = p_user_id
      AND pm.status = 'inactive'
      AND pm.plan_limited IS TRUE
  ),
  member_org AS (
    SELECT DISTINCT p.organization_id
    FROM public.properties p
    WHERE p.id IN (SELECT property_id FROM active_property)
  ),
  limited_property_org AS (
    SELECT DISTINCT p.organization_id
    FROM public.properties p
    WHERE p.id IN (SELECT property_id FROM limited_property)
  ),
  hub_member AS (
    SELECT om.organization_id, om.status, om.plan_limited
    FROM public.organization_members om
    WHERE om.user_id = p_user_id
      AND (
        upper(btrim(om.role_id)) = 'ADMIN'
        OR btrim(om.role_id) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      )
  ),
  org_admin AS (
    SELECT DISTINCT organization_id FROM hub_member WHERE status = 'active'
  ),
  limited_admin AS (
    SELECT DISTINCT organization_id
    FROM hub_member
    WHERE status = 'inactive' AND plan_limited IS TRUE
  ),
  eligible AS (
    SELECT organization_id FROM owned
    UNION SELECT organization_id FROM member_org
    UNION SELECT organization_id FROM org_admin
    UNION SELECT organization_id FROM limited_property_org
    UNION SELECT organization_id FROM limited_admin
  )
SELECT
  o.id,
  o.owner_id,
  o.name,
  o.slug,
  o.description,
  o.logo_url,
  o.settings,
  o.host_modes,
  o.created_at,
  o.updated_at,
  CASE
    WHEN p_platform_admin THEN 'platform_admin'
    WHEN o.id IN (SELECT organization_id FROM owned) THEN 'owner'
    WHEN o.id IN (SELECT organization_id FROM org_admin) THEN 'org_admin'
    ELSE 'property_member'
  END AS access_kind,
  CASE
    WHEN o.id IN (SELECT organization_id FROM owned) THEN false
    WHEN o.id IN (SELECT organization_id FROM org_admin) THEN false
    WHEN o.id IN (SELECT organization_id FROM limited_admin) THEN true
    WHEN o.id IN (SELECT organization_id FROM limited_property_org)
      AND o.id NOT IN (SELECT organization_id FROM member_org) THEN true
    ELSE false
  END AS plan_limited
FROM public.organizations o
WHERE o.id IN (SELECT organization_id FROM eligible)
ORDER BY o.name;
$_$;


ALTER FUNCTION "public"."list_user_organizations"("p_user_id" "uuid", "p_platform_admin" boolean) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."list_user_organizations"("p_user_id" "uuid", "p_platform_admin" boolean) IS 'The orgs a user owns, administers, or reaches through an active or plan-limited membership. One round trip; see docs/architecture/edge-functions.md.';



CREATE OR REPLACE FUNCTION "public"."marketing_media_org_usage"("p_org_id" "uuid") RETURNS TABLE("property_id" "uuid", "property_name" "text", "used_bytes" bigint, "files" bigint)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  SELECT
    p.id,
    p.name,
    COALESCE(SUM(COALESCE(a.size_bytes, a.reserved_bytes)), 0)::BIGINT,
    COUNT(a.id)::BIGINT
  FROM public.properties p
  LEFT JOIN public.marketing_media_assets a
    ON a.property_id = p.id
   AND a.status IN ('pending', 'ready')
   AND a.source IN ('upload', 'legacy_upload', 'music_upload')
  WHERE p.organization_id = p_org_id
  GROUP BY p.id, p.name
  ORDER BY 3 DESC, p.name;
$$;


ALTER FUNCTION "public"."marketing_media_org_usage"("p_org_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."marketing_media_orphan_objects"("p_min_age_hours" integer DEFAULT 24, "p_limit" integer DEFAULT 200) RETURNS TABLE("name" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'storage', 'pg_temp'
    AS $$
  SELECT o.name
  FROM storage.objects o
  WHERE o.bucket_id = 'marketing-media'
    AND o.created_at < now() - make_interval(hours => p_min_age_hours)
    AND NOT EXISTS (
      SELECT 1 FROM public.marketing_media_assets a
      WHERE a.bucket = 'marketing-media'
        AND (a.storage_path = o.name OR a.poster_path = o.name)
    )
  ORDER BY o.created_at
  LIMIT p_limit;
$$;


ALTER FUNCTION "public"."marketing_media_orphan_objects"("p_min_age_hours" integer, "p_limit" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."marketing_media_platform_usage"() RETURNS TABLE("used_bytes" bigint, "files" bigint)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  SELECT
    COALESCE(SUM(COALESCE(size_bytes, reserved_bytes)), 0)::BIGINT,
    COUNT(*)::BIGINT
  FROM public.marketing_media_assets
  WHERE status IN ('pending', 'ready')
    AND source IN ('upload', 'legacy_upload', 'music_upload');
$$;


ALTER FUNCTION "public"."marketing_media_platform_usage"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."marketing_media_touch"("p_property_id" "uuid", "p_ids" "uuid"[]) RETURNS "void"
    LANGUAGE "sql"
    SET "search_path" TO 'public'
    AS $$
  UPDATE public.marketing_media_assets
  SET last_used_at = now()
  WHERE property_id = p_property_id
    AND id = ANY (p_ids)
    AND status = 'ready'
    AND (last_used_at IS NULL OR last_used_at < now() - INTERVAL '1 hour');
$$;


ALTER FUNCTION "public"."marketing_media_touch"("p_property_id" "uuid", "p_ids" "uuid"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."marketing_media_usage"("p_property_id" "uuid") RETURNS TABLE("used_bytes" bigint, "files" bigint, "uploads_today" bigint)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  SELECT
    COALESCE(
      SUM(COALESCE(size_bytes, reserved_bytes))
        FILTER (
          WHERE status IN ('pending', 'ready')
            AND source IN ('upload', 'legacy_upload', 'music_upload')
        ),
      0
    )::BIGINT,
    COUNT(*) FILTER (
      WHERE status IN ('pending', 'ready')
        AND source IN ('upload', 'legacy_upload', 'music_upload')
    )::BIGINT,
    COUNT(*) FILTER (
      WHERE source IN ('upload', 'music_upload')
        AND created_at >= (date_trunc('day', now() AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'Asia/Manila')
    )::BIGINT
  FROM public.marketing_media_assets
  WHERE property_id = p_property_id;
$$;


ALTER FUNCTION "public"."marketing_media_usage"("p_property_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."marketing_media_used_in"("p_property_id" "uuid", "p_ids" "uuid"[]) RETURNS TABLE("asset_id" "uuid", "uses" integer)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  SELECT wanted.id, COUNT(t.id)::INTEGER
  FROM unnest(p_ids) AS wanted(id)
  LEFT JOIN public.marketing_templates t
    ON t.property_id = p_property_id
   AND t.deleted_at IS NULL
   AND t.content_type IN ('video', 'design')
   AND t.design_json::TEXT LIKE '%' || wanted.id::TEXT || '%'
  GROUP BY wanted.id;
$$;


ALTER FUNCTION "public"."marketing_media_used_in"("p_property_id" "uuid", "p_ids" "uuid"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."marketing_template_usage"("p_property_id" "uuid", "p_content_type" "text", "p_theme_key" "text", "p_since" timestamp with time zone) RETURNS TABLE("source_template_id" "text", "use_count" integer, "latest_id" "uuid", "latest_name" "text", "latest_aspect_preset" "text", "latest_updated_at" timestamp with time zone)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  WITH recent AS (
    SELECT t.*
    FROM public.marketing_templates t
    WHERE t.property_id = p_property_id
      AND t.content_type = p_content_type
      AND t.kind = 'design'
      AND t.deleted_at IS NULL
      AND t.source_template_id IS NOT NULL
      AND (p_theme_key IS NULL OR t.theme_key = p_theme_key)
      AND t.updated_at >= p_since
  )
  SELECT DISTINCT ON (r.source_template_id)
    r.source_template_id,
    (COUNT(*) OVER (PARTITION BY r.source_template_id))::INTEGER AS use_count,
    r.id AS latest_id,
    r.name AS latest_name,
    r.aspect_preset AS latest_aspect_preset,
    r.updated_at AS latest_updated_at
  FROM recent r
  ORDER BY r.source_template_id, r.updated_at DESC, r.id DESC;
$$;


ALTER FUNCTION "public"."marketing_template_usage"("p_property_id" "uuid", "p_content_type" "text", "p_theme_key" "text", "p_since" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."marketing_templates_touch_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF (to_jsonb(NEW) - 'updated_at' - 'thumbnail_path' - 'design_json' - 'deleted_at')
       IS NOT DISTINCT FROM (to_jsonb(OLD) - 'updated_at' - 'thumbnail_path' - 'design_json' - 'deleted_at')
     AND (NEW.design_json - 'thumbnailDataUrl') IS NOT DISTINCT FROM (OLD.design_json - 'thumbnailDataUrl')
  THEN
    NEW.updated_at = OLD.updated_at;
  ELSE
    NEW.updated_at = NOW();
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."marketing_templates_touch_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."meta_inbox_outbox_due"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.meta_webhook_events e
    WHERE e.status IN ('pending', 'retry')
      AND e.next_attempt_at <= now()
  );
$$;


ALTER FUNCTION "public"."meta_inbox_outbox_due"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."meta_inbox_outbox_due"() IS 'True when the webhook outbox has work due. The worker cron fires on this instead of every minute.';



CREATE TABLE IF NOT EXISTS "public"."meta_sync_state" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "connection_id" "uuid" NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "platform" "text" NOT NULL,
    "import_cursor" "text",
    "import_phase" "text" DEFAULT 'messenger'::"text" NOT NULL,
    "import_completed_at" timestamp with time zone,
    "conversations_imported" integer DEFAULT 0 NOT NULL,
    "messages_imported" integer DEFAULT 0 NOT NULL,
    "watermark" timestamp with time zone,
    "next_run_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "lock_until" timestamp with time zone,
    "consecutive_failures" integer DEFAULT 0 NOT NULL,
    "last_error_code" "text",
    "last_checked_at" timestamp with time zone,
    "last_change_at" timestamp with time zone,
    "last_viewed_at" timestamp with time zone,
    "rate_limit_pct" integer,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "meta_sync_state_phase_check" CHECK (("import_phase" = ANY (ARRAY['messenger'::"text", 'instagram'::"text", 'complete'::"text"]))),
    CONSTRAINT "meta_sync_state_platform_check" CHECK (("platform" = ANY (ARRAY['facebook'::"text", 'instagram'::"text"])))
);


ALTER TABLE "public"."meta_sync_state" OWNER TO "postgres";


COMMENT ON TABLE "public"."meta_sync_state" IS 'Per Meta connection sync state: import cursor and counters, reconcile watermark and schedule, rate-limit pressure. Service role only.';



CREATE OR REPLACE FUNCTION "public"."meta_sync_claim"("p_limit" integer DEFAULT 5, "p_lock_seconds" integer DEFAULT 40) RETURNS SETOF "public"."meta_sync_state"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  UPDATE public.meta_sync_state s
  SET lock_until = now() + make_interval(secs => GREATEST(p_lock_seconds, 10)),
      updated_at = now()
  WHERE s.id IN (
    SELECT c.id
    FROM public.meta_sync_state c
    JOIN public.social_channel_connections conn ON conn.id = c.connection_id
    WHERE conn.status = 'connected'
      AND c.next_run_at <= now()
      AND (c.lock_until IS NULL OR c.lock_until < now())
    ORDER BY c.next_run_at
    FOR UPDATE OF c SKIP LOCKED
    LIMIT GREATEST(p_limit, 1)
  )
  RETURNING s.*;
$$;


ALTER FUNCTION "public"."meta_sync_claim"("p_limit" integer, "p_lock_seconds" integer) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."meta_sync_claim"("p_limit" integer, "p_lock_seconds" integer) IS 'Lock due sync jobs. One active job per connection; FOR UPDATE SKIP LOCKED.';



CREATE OR REPLACE FUNCTION "public"."meta_sync_finish"("p_connection_id" "uuid", "p_next_run_at" timestamp with time zone, "p_watermark" timestamp with time zone DEFAULT NULL::timestamp with time zone, "p_conversations_imported" integer DEFAULT 0, "p_messages_imported" integer DEFAULT 0, "p_import_cursor" "text" DEFAULT NULL::"text", "p_import_phase" "text" DEFAULT NULL::"text", "p_import_completed" boolean DEFAULT false, "p_rate_limit_pct" integer DEFAULT NULL::integer, "p_error_code" "text" DEFAULT NULL::"text") RETURNS "void"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  UPDATE public.meta_sync_state s
  SET next_run_at = p_next_run_at,
      lock_until = NULL,
      watermark = GREATEST(COALESCE(s.watermark, p_watermark), p_watermark),
      conversations_imported = s.conversations_imported + GREATEST(p_conversations_imported, 0),
      messages_imported = s.messages_imported + GREATEST(p_messages_imported, 0),
      import_cursor = CASE WHEN p_import_cursor IS NOT NULL THEN p_import_cursor ELSE s.import_cursor END,
      import_phase = COALESCE(p_import_phase, s.import_phase),
      import_completed_at = CASE
        WHEN p_import_completed THEN COALESCE(s.import_completed_at, now())
        ELSE s.import_completed_at
      END,
      rate_limit_pct = COALESCE(p_rate_limit_pct, s.rate_limit_pct),
      last_error_code = p_error_code,
      consecutive_failures = CASE WHEN p_error_code IS NULL THEN 0 ELSE s.consecutive_failures + 1 END,
      last_checked_at = now(),
      updated_at = now()
  WHERE s.connection_id = p_connection_id;
$$;


ALTER FUNCTION "public"."meta_sync_finish"("p_connection_id" "uuid", "p_next_run_at" timestamp with time zone, "p_watermark" timestamp with time zone, "p_conversations_imported" integer, "p_messages_imported" integer, "p_import_cursor" "text", "p_import_phase" "text", "p_import_completed" boolean, "p_rate_limit_pct" integer, "p_error_code" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."meta_sync_finish"("p_connection_id" "uuid", "p_next_run_at" timestamp with time zone, "p_watermark" timestamp with time zone, "p_conversations_imported" integer, "p_messages_imported" integer, "p_import_cursor" "text", "p_import_phase" "text", "p_import_completed" boolean, "p_rate_limit_pct" integer, "p_error_code" "text") IS 'Record a finished sync job: schedule the next run, advance the watermark, accumulate counters.';



CREATE TABLE IF NOT EXISTS "public"."meta_webhook_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid",
    "object" "text" NOT NULL,
    "platform" "text" NOT NULL,
    "entry_id" "text" NOT NULL,
    "channel" "text" NOT NULL,
    "event_type" "text" NOT NULL,
    "event_key" "text" NOT NULL,
    "event_time" timestamp with time zone NOT NULL,
    "payload" "jsonb" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "attempts" integer DEFAULT 0 NOT NULL,
    "next_attempt_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "locked_until" timestamp with time zone,
    "last_error" "text",
    "result" "jsonb",
    "received_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "processed_at" timestamp with time zone,
    CONSTRAINT "meta_webhook_events_channel_check" CHECK (("channel" = ANY (ARRAY['messaging'::"text", 'standby'::"text"]))),
    CONSTRAINT "meta_webhook_events_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'processing'::"text", 'done'::"text", 'skipped'::"text", 'retry'::"text", 'dead'::"text"])))
);


ALTER TABLE "public"."meta_webhook_events" OWNER TO "postgres";


COMMENT ON TABLE "public"."meta_webhook_events" IS 'Meta webhook outbox. One row per event, unique on event_key so a retried batch is a no-op. Service role only.';



CREATE OR REPLACE FUNCTION "public"."meta_webhook_claim"("p_limit" integer DEFAULT 20, "p_lock_seconds" integer DEFAULT 120) RETURNS SETOF "public"."meta_webhook_events"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  UPDATE public.meta_webhook_events e
  SET status = 'processing',
      attempts = e.attempts + 1,
      locked_until = now() + make_interval(secs => GREATEST(p_lock_seconds, 10))
  WHERE e.id IN (
    SELECT c.id
    FROM public.meta_webhook_events c
    WHERE c.status IN ('pending', 'retry')
      AND c.next_attempt_at <= now()
    ORDER BY c.next_attempt_at, c.event_time
    FOR UPDATE SKIP LOCKED
    LIMIT GREATEST(p_limit, 1)
  )
  RETURNING e.*;
$$;


ALTER FUNCTION "public"."meta_webhook_claim"("p_limit" integer, "p_lock_seconds" integer) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."meta_webhook_claim"("p_limit" integer, "p_lock_seconds" integer) IS 'Lock and return due webhook events. FOR UPDATE SKIP LOCKED; holds a processing lease.';



CREATE OR REPLACE FUNCTION "public"."meta_webhook_complete"("p_id" "uuid", "p_status" "text", "p_result" "jsonb" DEFAULT NULL::"jsonb") RETURNS "void"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  UPDATE public.meta_webhook_events
  SET status = CASE WHEN p_status IN ('done', 'skipped') THEN p_status ELSE 'done' END,
      result = p_result,
      last_error = NULL,
      locked_until = NULL,
      processed_at = now()
  WHERE id = p_id;
$$;


ALTER FUNCTION "public"."meta_webhook_complete"("p_id" "uuid", "p_status" "text", "p_result" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."meta_webhook_complete"("p_id" "uuid", "p_status" "text", "p_result" "jsonb") IS 'Mark a claimed webhook event finished (done or skipped).';



CREATE OR REPLACE FUNCTION "public"."meta_webhook_enqueue"("p_events" "jsonb") RETURNS "jsonb"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  WITH incoming AS (
    SELECT
      (e->>'object') AS object,
      (e->>'platform') AS platform,
      (e->>'entry_id') AS entry_id,
      (e->>'channel') AS channel,
      (e->>'event_type') AS event_type,
      (e->>'event_key') AS event_key,
      COALESCE((e->>'event_time')::timestamptz, now()) AS event_time,
      COALESCE(e->'payload', '{}'::jsonb) AS payload
    FROM jsonb_array_elements(COALESCE(p_events, '[]'::jsonb)) AS e
    WHERE COALESCE(e->>'event_key', '') <> ''
  ), inserted AS (
    INSERT INTO public.meta_webhook_events
      (object, platform, entry_id, channel, event_type, event_key, event_time, payload)
    SELECT object, platform, entry_id, channel, event_type, event_key, event_time, payload
    FROM incoming
    ON CONFLICT (event_key) DO NOTHING
    RETURNING id
  )
  SELECT COALESCE(jsonb_agg(id), '[]'::jsonb) FROM inserted;
$$;


ALTER FUNCTION "public"."meta_webhook_enqueue"("p_events" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."meta_webhook_enqueue"("p_events" "jsonb") IS 'Insert webhook events, ignoring duplicates by event_key. Returns the new row ids.';



CREATE OR REPLACE FUNCTION "public"."meta_webhook_fail"("p_id" "uuid", "p_error" "text", "p_retry_in_seconds" integer, "p_dead" boolean DEFAULT false, "p_organization_id" "uuid" DEFAULT NULL::"uuid") RETURNS "void"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  UPDATE public.meta_webhook_events
  SET status = CASE WHEN p_dead THEN 'dead' ELSE 'retry' END,
      last_error = LEFT(COALESCE(p_error, 'unknown error'), 1000),
      next_attempt_at = now() + make_interval(secs => GREATEST(p_retry_in_seconds, 1)),
      locked_until = NULL,
      organization_id = COALESCE(organization_id, p_organization_id),
      processed_at = CASE WHEN p_dead THEN now() ELSE processed_at END
  WHERE id = p_id;
$$;


ALTER FUNCTION "public"."meta_webhook_fail"("p_id" "uuid", "p_error" "text", "p_retry_in_seconds" integer, "p_dead" boolean, "p_organization_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."meta_webhook_fail"("p_id" "uuid", "p_error" "text", "p_retry_in_seconds" integer, "p_dead" boolean, "p_organization_id" "uuid") IS 'Schedule a retry, or park the event as dead after the final attempt.';



CREATE OR REPLACE FUNCTION "public"."notify_push_fanout"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'net', 'vault', 'pg_temp'
    AS $$
DECLARE
  v_project_url text;
  v_anon_key text;
  v_secret text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
    RETURN NEW;
  END IF;

  SELECT decrypted_secret INTO v_project_url FROM vault.decrypted_secrets WHERE name = 'project_url';
  SELECT decrypted_secret INTO v_anon_key   FROM vault.decrypted_secrets WHERE name = 'anon_key';
  SELECT decrypted_secret INTO v_secret     FROM vault.decrypted_secrets WHERE name = 'push_fanout_secret';

  IF v_project_url IS NULL OR v_anon_key IS NULL OR v_secret IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM net.http_post(
    url := v_project_url || '/functions/v1/push-fanout',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_anon_key,
      'X-Push-Fanout-Secret', v_secret
    ),
    body := jsonb_build_object('notificationId', NEW.id)
  );

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Never let a push-fanout hiccup roll back the notification insert.
    RAISE WARNING 'notify_push_fanout failed: %', sqlerrm;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."notify_push_fanout"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."notify_push_fanout"() IS 'AFTER INSERT trigger on notifications: pg_net POST to the push-fanout edge function. SECURITY DEFINER; non-fatal; no-op when pg_net / Vault secrets are absent.';



CREATE OR REPLACE FUNCTION "public"."org_billing_balance"("p_organization_id" "uuid") RETURNS numeric
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT COALESCE(SUM(amount_php), 0)
  FROM public.org_billing_ledger
  WHERE organization_id = p_organization_id;
$$;


ALTER FUNCTION "public"."org_billing_balance"("p_organization_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."org_review_summary"("p_organization_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'count', COUNT(*),
    'avgOverall', ROUND(AVG(star_rating)::numeric, 2),
    'distribution', jsonb_build_object(
      '1', COUNT(*) FILTER (WHERE star_rating = 1),
      '2', COUNT(*) FILTER (WHERE star_rating = 2),
      '3', COUNT(*) FILTER (WHERE star_rating = 3),
      '4', COUNT(*) FILTER (WHERE star_rating = 4),
      '5', COUNT(*) FILTER (WHERE star_rating = 5)
    ),
    'categoryAvgs', jsonb_build_object(
      'cleanliness', ROUND(AVG((category_ratings ->> 'cleanliness')::numeric), 2),
      'accuracy', ROUND(AVG((category_ratings ->> 'accuracy')::numeric), 2),
      'checkIn', ROUND(AVG((category_ratings ->> 'check_in')::numeric), 2),
      'communication', ROUND(AVG((category_ratings ->> 'communication')::numeric), 2),
      'location', ROUND(AVG((category_ratings ->> 'location')::numeric), 2),
      'value', ROUND(AVG((category_ratings ->> 'value')::numeric), 2)
    ),
    'categorySample', COUNT(*) FILTER (WHERE category_ratings ? 'cleanliness'),
    'responseRate', CASE
      WHEN COUNT(*) > 0 THEN ROUND(
        (COUNT(*) FILTER (WHERE response_text IS NOT NULL))::numeric / COUNT(*),
        2
      )
      ELSE 0
    END
  )
  INTO result
  FROM public.guest_reviews
  WHERE organization_id = p_organization_id AND status = 'published';

  RETURN result;
END;
$$;


ALTER FUNCTION "public"."org_review_summary"("p_organization_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."org_review_summary"("p_organization_id" "uuid") IS 'Published-only org rollup: count, truncated avg, distribution, category avgs, response rate.';



CREATE OR REPLACE FUNCTION "public"."pls_bump_catalog_version"("p_family" "text") RETURNS "void"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  UPDATE public.public_listing_catalog_version
  SET version = version + 1, updated_at = now()
  WHERE family = p_family;
$$;


ALTER FUNCTION "public"."pls_bump_catalog_version"("p_family" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_external_review_stats"("reviews" "jsonb", OUT "rating_sum" double precision, OUT "rating_count" integer) RETURNS "record"
    LANGUAGE "plpgsql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $$
DECLARE
  item jsonb;
  raw jsonb;
  n double precision;
  star integer;
BEGIN
  rating_sum := 0;
  rating_count := 0;
  IF reviews IS NULL OR jsonb_typeof(reviews) <> 'array' THEN
    RETURN;
  END IF;

  FOR item IN
    SELECT value FROM jsonb_array_elements(reviews) WITH ORDINALITY AS e(value, ord) WHERE ord <= 5
  LOOP
    IF jsonb_typeof(item) <> 'object' THEN
      CONTINUE;
    END IF;
    IF lower(COALESCE(public.pls_json_string(item -> 'moderationStatus'), '')) <> 'approved' THEN
      CONTINUE;
    END IF;

    raw := item -> 'starRating';
    n := NULL;
    IF raw IS NULL OR jsonb_typeof(raw) = 'null' THEN
      n := NULL;
    ELSIF jsonb_typeof(raw) = 'boolean' THEN
      n := CASE WHEN raw = 'true'::jsonb THEN 1 ELSE 0 END;
    ELSIF jsonb_typeof(raw) = 'string' AND raw #>> '{}' = '' THEN
      n := NULL;
    ELSE
      n := public.pls_try_number(raw);
    END IF;

    star := NULL;
    IF n IS NOT NULL THEN
      star := floor(n + 0.5)::integer;
      IF star < 1 OR star > 5 THEN
        star := NULL;
      END IF;
    END IF;

    rating_sum := rating_sum + COALESCE(star, 5);
    rating_count := rating_count + 1;
  END LOOP;
END;
$$;


ALTER FUNCTION "public"."pls_external_review_stats"("reviews" "jsonb", OUT "rating_sum" double precision, OUT "rating_count" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_field_rank"("query" "text", "token_re" "text", "field" "text") RETURNS integer
    LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $$
  SELECT CASE
    WHEN field IS NULL OR COALESCE(query, '') = '' THEN 0
    WHEN strpos(lower(field), query) = 0 THEN 0
    WHEN lower(public.pls_trim(field)) = query THEN 100
    WHEN starts_with(lower(public.pls_trim(field)), query) THEN 80
    WHEN token_re IS NOT NULL AND lower(field) ~ token_re THEN 70
    ELSE 50
  END;
$$;


ALTER FUNCTION "public"."pls_field_rank"("query" "text", "token_re" "text", "field" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_flexible_date"("value" "text") RETURNS "date"
    LANGUAGE "plpgsql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $_$
DECLARE
  raw text := public.pls_trim(COALESCE(value, ''));
BEGIN
  IF raw ~ '^\d{4}-\d{2}-\d{2}$' THEN
    RETURN make_date(substr(raw, 1, 4)::int, substr(raw, 6, 2)::int, substr(raw, 9, 2)::int);
  ELSIF raw ~ '^\d{2}-\d{2}-\d{4}$' THEN
    RETURN make_date(substr(raw, 7, 4)::int, substr(raw, 1, 2)::int, substr(raw, 4, 2)::int);
  END IF;
  RETURN NULL;
EXCEPTION WHEN others THEN
  RETURN NULL;
END;
$_$;


ALTER FUNCTION "public"."pls_flexible_date"("value" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_haversine_km"("lat1" double precision, "lng1" double precision, "lat2" double precision, "lng2" double precision) RETURNS double precision
    LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $$
  SELECT 6371 * 2 * atan2(sqrt(a), sqrt(GREATEST(1 - a, 0)))
  FROM (
    SELECT power(sin(radians(lat2 - lat1) / 2), 2)
      + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2) AS a
  ) s;
$$;


ALTER FUNCTION "public"."pls_haversine_km"("lat1" double precision, "lng1" double precision, "lat2" double precision, "lng2" double precision) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_json_number"("value" "jsonb") RETURNS double precision
    LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $$
  SELECT CASE WHEN jsonb_typeof(value) = 'number' THEN (value #>> '{}')::double precision END;
$$;


ALTER FUNCTION "public"."pls_json_number"("value" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_json_string"("value" "jsonb") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $$
  SELECT CASE WHEN jsonb_typeof(value) = 'string' THEN public.pls_trim(value #>> '{}') END;
$$;


ALTER FUNCTION "public"."pls_json_string"("value" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_jsonb_text_array"("value" "jsonb") RETURNS "text"[]
    LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $$
  SELECT CASE
    WHEN jsonb_typeof(value) = 'array'
      THEN ARRAY(SELECT jsonb_array_elements_text(value))
    ELSE ARRAY[]::text[]
  END;
$$;


ALTER FUNCTION "public"."pls_jsonb_text_array"("value" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_listing_lat"("settings" "jsonb", "residence_name" "text") RETURNS double precision
    LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $$
  SELECT CASE
    WHEN public.pls_try_number(settings -> 'latitude') IS NOT NULL
      AND public.pls_try_number(settings -> 'longitude') IS NOT NULL
      THEN public.pls_try_number(settings -> 'latitude')
    WHEN lower(public.pls_trim(COALESCE(residence_name, ''))) IN ('azure north residences', 'azure north')
      THEN 15.1696
  END;
$$;


ALTER FUNCTION "public"."pls_listing_lat"("settings" "jsonb", "residence_name" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_listing_lng"("settings" "jsonb", "residence_name" "text") RETURNS double precision
    LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $$
  SELECT CASE
    WHEN public.pls_try_number(settings -> 'latitude') IS NOT NULL
      AND public.pls_try_number(settings -> 'longitude') IS NOT NULL
      THEN public.pls_try_number(settings -> 'longitude')
    WHEN lower(public.pls_trim(COALESCE(residence_name, ''))) IN ('azure north residences', 'azure north')
      THEN 120.5598
  END;
$$;


ALTER FUNCTION "public"."pls_listing_lng"("settings" "jsonb", "residence_name" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_location_slug"("place" "text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $_$
  SELECT COALESCE(
    NULLIF(
      regexp_replace(
        regexp_replace(
          regexp_replace(normalize(lower(public.pls_trim(COALESCE(place, ''))), NFD), '[̀-ͯ]', '', 'g'),
          '[^a-z0-9]+', '-', 'g'
        ),
        '^-+|-+$', '', 'g'
      ),
      ''
    ),
    'other'
  );
$_$;


ALTER FUNCTION "public"."pls_location_slug"("place" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_normalize_city_place"("value" "text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $_$
  SELECT COALESCE(
    NULLIF(public.pls_trim(regexp_replace(COALESCE(public.pls_trim(value), ''), '\s+City$', '', 'i')), ''),
    'Other'
  );
$_$;


ALTER FUNCTION "public"."pls_normalize_city_place"("value" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_property_place_label"("city" "text", "residence_name" "text", "settings" "jsonb") RETURNS "text"
    LANGUAGE "plpgsql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $_$
DECLARE
  resolved_city text := NULLIF(public.pls_trim(COALESCE(city, '')), '');
  residence text := NULLIF(public.pls_trim(COALESCE(residence_name, '')), '');
  label text;
  parts text[];
  head text;
  second text;
  stripped text;
BEGIN
  IF resolved_city IS NULL THEN
    resolved_city := NULLIF(public.pls_json_string(settings -> 'city'), '');
  END IF;

  label := array_to_string(ARRAY_REMOVE(ARRAY[resolved_city, residence], NULL), ', ');
  IF label = '' THEN
    label := 'Philippines';
  END IF;

  SELECT COALESCE(array_agg(part ORDER BY ord), ARRAY[]::text[])
  INTO parts
  FROM (
    SELECT public.pls_trim(raw) AS part, ord
    FROM unnest(string_to_array(label, ',')) WITH ORDINALITY AS u(raw, ord)
  ) split
  WHERE part <> '';

  IF cardinality(parts) = 0 THEN
    RETURN 'Other';
  END IF;

  head := parts[1];
  second := parts[2];

  IF second IS NOT NULL AND head ~* 'bonifacio|fort bonifacio|\ybgc\y' THEN
    stripped := public.pls_trim(regexp_replace(second, '\s+City$', '', 'i'));
    RETURN CASE WHEN stripped = '' THEN second ELSE stripped END;
  END IF;

  stripped := public.pls_trim(regexp_replace(head, '\s+City$', '', 'i'));
  RETURN CASE WHEN stripped = '' THEN head ELSE stripped END;
END;
$_$;


ALTER FUNCTION "public"."pls_property_place_label"("city" "text", "residence_name" "text", "settings" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_refresh_development"("p_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  r public.developments%ROWTYPE;
  s jsonb;
  price_min double precision;
  place text;
BEGIN
  IF p_id IS NULL THEN
    RETURN;
  END IF;

  SELECT * INTO r FROM public.developments WHERE id = p_id;
  IF NOT FOUND OR r.status IS DISTINCT FROM 'ACTIVE' THEN
    DELETE FROM public.public_listing_search WHERE family = 'development' AND id = p_id;
    PERFORM public.pls_bump_catalog_version('development');
    RETURN;
  END IF;

  s := CASE WHEN jsonb_typeof(r.settings) = 'object' THEN r.settings ELSE '{}'::jsonb END;
  price_min := COALESCE(public.pls_json_number(s -> 'priceRangeMin'), 0);
  place := public.pls_normalize_city_place(r.city);

  INSERT INTO public.public_listing_search AS t (
    family, id, slug, name, city, place_label, place_slug, residence_name, residence_key,
    location, developer_name, type_key, price, price_max, lat, lng, created_at, refreshed_at
  )
  VALUES (
    'development',
    r.id,
    r.slug,
    r.name,
    r.city,
    place,
    public.pls_location_slug(place),
    r.name,
    NULLIF(lower(public.pls_trim(COALESCE(r.name, ''))), ''),
    r.location,
    r.developer_name,
    upper(COALESCE(r.type, '')),
    price_min,
    COALESCE(public.pls_json_number(s -> 'priceRangeMax'), price_min),
    public.pls_listing_lat(s, r.name),
    public.pls_listing_lng(s, r.name),
    r.created_at,
    now()
  )
  ON CONFLICT (family, id) DO UPDATE SET
    slug = EXCLUDED.slug,
    name = EXCLUDED.name,
    city = EXCLUDED.city,
    place_label = EXCLUDED.place_label,
    place_slug = EXCLUDED.place_slug,
    residence_name = EXCLUDED.residence_name,
    residence_key = EXCLUDED.residence_key,
    location = EXCLUDED.location,
    developer_name = EXCLUDED.developer_name,
    type_key = EXCLUDED.type_key,
    price = EXCLUDED.price,
    price_max = EXCLUDED.price_max,
    lat = EXCLUDED.lat,
    lng = EXCLUDED.lng,
    created_at = EXCLUDED.created_at,
    refreshed_at = now();

  PERFORM public.pls_bump_catalog_version('development');
END;
$$;


ALTER FUNCTION "public"."pls_refresh_development"("p_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_refresh_parking"("p_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  r public.parkings%ROWTYPE;
  s jsonb;
  weekday numeric;
  settings_city text;
  place text;
BEGIN
  IF p_id IS NULL THEN
    RETURN;
  END IF;

  SELECT * INTO r FROM public.parkings WHERE id = p_id;
  IF NOT FOUND OR r.status IS DISTINCT FROM 'ACTIVE' THEN
    DELETE FROM public.public_listing_search WHERE family = 'parking' AND id = p_id;
    PERFORM public.pls_bump_catalog_version('parking');
    RETURN;
  END IF;

  s := CASE WHEN jsonb_typeof(r.settings) = 'object' THEN r.settings ELSE '{}'::jsonb END;
  settings_city := NULLIF(public.pls_json_string(s -> 'city'), '');
  place := public.pls_normalize_city_place(settings_city);

  -- Hosts set their own rate. The guest service fee is added at checkout, so the public list
  -- price is the host's weekday rate (default matches DEFAULT_PARKING_WEEKDAY).
  SELECT ps.weekday_nightly_rate
  INTO weekday
  FROM public.parking_settings ps
  WHERE ps.parking_id = p_id;

  INSERT INTO public.public_listing_search AS t (
    family, id, slug, name, city, place_label, place_slug, residence_name, residence_key,
    residence_slug, tower, slot_label, type_key, price, lat, lng, created_at, refreshed_at
  )
  VALUES (
    'parking',
    r.id,
    r.slug,
    r.name,
    settings_city,
    place,
    public.pls_location_slug(place),
    NULLIF(public.pls_trim(COALESCE(r.residence_name, '')), ''),
    NULLIF(lower(public.pls_trim(COALESCE(r.residence_name, ''))), ''),
    CASE WHEN NULLIF(public.pls_trim(COALESCE(r.residence_name, '')), '') IS NOT NULL
      THEN public.pls_slugify_name(r.residence_name) END,
    r.tower,
    r.slot_label,
    r.parking_type,
    COALESCE(weekday::double precision, 300),
    public.pls_listing_lat(s, r.residence_name),
    public.pls_listing_lng(s, r.residence_name),
    r.created_at,
    now()
  )
  ON CONFLICT (family, id) DO UPDATE SET
    slug = EXCLUDED.slug,
    name = EXCLUDED.name,
    city = EXCLUDED.city,
    place_label = EXCLUDED.place_label,
    place_slug = EXCLUDED.place_slug,
    residence_name = EXCLUDED.residence_name,
    residence_key = EXCLUDED.residence_key,
    residence_slug = EXCLUDED.residence_slug,
    tower = EXCLUDED.tower,
    slot_label = EXCLUDED.slot_label,
    type_key = EXCLUDED.type_key,
    price = EXCLUDED.price,
    lat = EXCLUDED.lat,
    lng = EXCLUDED.lng,
    created_at = EXCLUDED.created_at,
    refreshed_at = now();

  PERFORM public.pls_bump_catalog_version('parking');
END;
$$;


ALTER FUNCTION "public"."pls_refresh_parking"("p_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_refresh_property"("p_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  r public.properties%ROWTYPE;
  s jsonb;
  max_adults double precision;
  max_children double precision;
  cap integer;
  weekday numeric;
  external_reviews jsonb;
  guest_sum double precision;
  guest_count integer;
  ext record;
  total_count integer;
  amenities text[];
  display_city text;
BEGIN
  IF p_id IS NULL THEN
    RETURN;
  END IF;

  SELECT * INTO r FROM public.properties WHERE id = p_id;
  IF NOT FOUND OR r.status IS DISTINCT FROM 'ACTIVE' THEN
    DELETE FROM public.public_listing_search WHERE family = 'property' AND id = p_id;
    PERFORM public.pls_bump_catalog_version('property');
    RETURN;
  END IF;

  s := CASE WHEN jsonb_typeof(r.settings) = 'object' THEN r.settings ELSE '{}'::jsonb END;

  max_adults := public.pls_json_number(s -> 'maxAdults');
  max_children := COALESCE(public.pls_json_number(s -> 'maxChildren'), 0);
  cap := CASE
    WHEN r.max_guests IS NOT NULL AND r.max_guests > 0 THEN r.max_guests
    WHEN max_adults IS NOT NULL THEN GREATEST(floor(max_adults + GREATEST(max_children, 0))::int, 1)
  END;

  SELECT a.weekday_nightly_rate, a.external_reviews
  INTO weekday, external_reviews
  FROM public.app_settings a
  WHERE a.property_id = p_id;

  -- Two-way reviews: only published, non-removed reviews count toward the public rating.
  SELECT COALESCE(SUM(g.star_rating), 0), COUNT(*)
  INTO guest_sum, guest_count
  FROM public.guest_reviews g
  WHERE g.property_id = p_id AND g.status = 'published';

  ext := public.pls_external_review_stats(external_reviews);
  total_count := guest_count + ext.rating_count;

  SELECT COALESCE(array_agg(DISTINCT public.pls_trim(v)), ARRAY[]::text[])
  INTO amenities
  FROM jsonb_array_elements_text(
    CASE WHEN jsonb_typeof(s -> 'enabledAmenities') = 'array' THEN s -> 'enabledAmenities' ELSE '[]'::jsonb END
  ) AS v
  WHERE public.pls_trim(v) <> '';

  display_city := COALESCE(
    NULLIF(public.pls_trim(COALESCE(r.city, '')), ''),
    NULLIF(public.pls_json_string(s -> 'city'), '')
  );

  INSERT INTO public.public_listing_search AS t (
    family, id, slug, name, city, place_label, place_slug, residence_name, residence_key,
    residence_slug, type_key, price, bedrooms, capacity, amenity_ids, lat, lng, rating,
    review_count, created_at, refreshed_at
  )
  VALUES (
    'property',
    r.id,
    r.slug,
    r.name,
    display_city,
    public.pls_property_place_label(r.city, r.residence_name, s),
    public.pls_location_slug(public.pls_property_place_label(r.city, r.residence_name, s)),
    NULLIF(public.pls_trim(COALESCE(r.residence_name, '')), ''),
    NULLIF(lower(public.pls_trim(COALESCE(r.residence_name, ''))), ''),
    CASE WHEN NULLIF(public.pls_trim(COALESCE(r.residence_name, '')), '') IS NOT NULL
      THEN public.pls_slugify_name(r.residence_name) END,
    lower(COALESCE(r.type, '')),
    COALESCE(weekday::double precision, 2799),
    public.pls_json_number(s -> 'bedrooms'),
    cap,
    amenities,
    public.pls_listing_lat(s, r.residence_name),
    public.pls_listing_lng(s, r.residence_name),
    CASE WHEN total_count > 0
      THEN floor(((guest_sum + ext.rating_sum) / total_count) * 10 + 0.5) / 10 END,
    total_count,
    r.created_at,
    now()
  )
  ON CONFLICT (family, id) DO UPDATE SET
    slug = EXCLUDED.slug,
    name = EXCLUDED.name,
    city = EXCLUDED.city,
    place_label = EXCLUDED.place_label,
    place_slug = EXCLUDED.place_slug,
    residence_name = EXCLUDED.residence_name,
    residence_key = EXCLUDED.residence_key,
    residence_slug = EXCLUDED.residence_slug,
    type_key = EXCLUDED.type_key,
    price = EXCLUDED.price,
    bedrooms = EXCLUDED.bedrooms,
    capacity = EXCLUDED.capacity,
    amenity_ids = EXCLUDED.amenity_ids,
    lat = EXCLUDED.lat,
    lng = EXCLUDED.lng,
    rating = EXCLUDED.rating,
    review_count = EXCLUDED.review_count,
    created_at = EXCLUDED.created_at,
    refreshed_at = now();

  PERFORM public.pls_bump_catalog_version('property');
END;
$$;


ALTER FUNCTION "public"."pls_refresh_property"("p_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_regex_escape"("value" "text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $_$
  SELECT regexp_replace(value, '([!$()*+.:<=>?[\\\]^{|}-])', '\\\1', 'g');
$_$;


ALTER FUNCTION "public"."pls_regex_escape"("value" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_slugify_name"("value" "text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
    AS $_$
  SELECT COALESCE(
    NULLIF(
      left(
        regexp_replace(
          regexp_replace(
            -- NFD splits `ñ` into `n` + U+0303, then the translate drops every combining
            -- mark in the U+0300..U+036F block, so accented letters survive as their base.
            translate(
              normalize(lower(public.pls_trim(COALESCE(value, ''))), NFD),
              (SELECT string_agg(chr(code), '') FROM generate_series(768, 879) AS code),
              ''
            ),
            '[^a-z0-9]+', '-', 'g'
          ),
          '^-+|-+$', '', 'g'
        ),
        64
      ),
      ''
    ),
    'item'
  );
$_$;


ALTER FUNCTION "public"."pls_slugify_name"("value" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."pls_slugify_name"("value" "text") IS 'URL slug from a display name. Strips diacritics (NFD + combining-mark removal) so Paranaque keeps its n. Mirrors slugifyName in supabase/functions/_shared/slugUtils.ts.';



CREATE OR REPLACE FUNCTION "public"."pls_terms_rank"("terms" "text"[], "fields" "text"[]) RETURNS integer
    LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $$
  SELECT COALESCE(MAX(public.pls_text_rank(lower(public.pls_trim(term)), fields)), 0)
  FROM unnest(terms) AS term
  WHERE term IS NOT NULL;
$$;


ALTER FUNCTION "public"."pls_terms_rank"("terms" "text"[], "fields" "text"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_text_rank"("query" "text", "fields" "text"[]) RETURNS integer
    LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $$
  SELECT COALESCE(MAX(public.pls_field_rank(query, public.pls_token_regex(query), field)), 0)
  FROM unnest(fields) AS field;
$$;


ALTER FUNCTION "public"."pls_text_rank"("query" "text", "fields" "text"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_token_regex"("query" "text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $$
  SELECT CASE
    WHEN COALESCE(query, '') = '' OR query ~ '[\s,/-]' THEN NULL
    ELSE '[\s,/-]' || public.pls_regex_escape(query)
  END;
$$;


ALTER FUNCTION "public"."pls_token_regex"("query" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_trg_developments"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.pls_refresh_development(OLD.id);
    RETURN OLD;
  END IF;
  PERFORM public.pls_refresh_development(NEW.id);
  -- Property/parking development links resolve by name at query time; bump so cached
  -- property/parking responses pick up renamed or (de)activated developments.
  PERFORM public.pls_bump_catalog_version('property');
  PERFORM public.pls_bump_catalog_version('parking');
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."pls_trg_developments"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_trg_parking_settings"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    PERFORM public.pls_refresh_parking(OLD.parking_id);
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') AND (TG_OP = 'INSERT' OR NEW.parking_id IS DISTINCT FROM OLD.parking_id) THEN
    PERFORM public.pls_refresh_parking(NEW.parking_id);
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;


ALTER FUNCTION "public"."pls_trg_parking_settings"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_trg_parkings"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.pls_refresh_parking(OLD.id);
    RETURN OLD;
  END IF;
  PERFORM public.pls_refresh_parking(NEW.id);
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."pls_trg_parkings"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_trg_properties"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.pls_refresh_property(OLD.id);
    RETURN OLD;
  END IF;
  PERFORM public.pls_refresh_property(NEW.id);
  IF TG_OP = 'UPDATE' AND OLD.id IS DISTINCT FROM NEW.id THEN
    PERFORM public.pls_refresh_property(OLD.id);
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."pls_trg_properties"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_trg_property_child"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    PERFORM public.pls_refresh_property(OLD.property_id);
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') AND (TG_OP = 'INSERT' OR NEW.property_id IS DISTINCT FROM OLD.property_id) THEN
    PERFORM public.pls_refresh_property(NEW.property_id);
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;


ALTER FUNCTION "public"."pls_trg_property_child"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_trim"("value" "text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $_$
  SELECT regexp_replace(value, '^\s+|\s+$', '', 'g');
$_$;


ALTER FUNCTION "public"."pls_trim"("value" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pls_try_number"("value" "jsonb") RETURNS double precision
    LANGUAGE "plpgsql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $_$
DECLARE
  raw text;
  parsed double precision;
BEGIN
  IF value IS NULL THEN
    RETURN NULL;
  END IF;
  IF jsonb_typeof(value) = 'number' THEN
    RETURN (value #>> '{}')::double precision;
  END IF;
  IF jsonb_typeof(value) <> 'string' THEN
    RETURN NULL;
  END IF;
  raw := public.pls_trim(value #>> '{}');
  IF raw = '' OR raw !~ '^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$' THEN
    RETURN NULL;
  END IF;
  BEGIN
    parsed := raw::double precision;
  EXCEPTION WHEN others THEN
    RETURN NULL;
  END;
  IF parsed = 'Infinity'::double precision OR parsed = '-Infinity'::double precision THEN
    RETURN NULL;
  END IF;
  RETURN parsed;
END;
$_$;


ALTER FUNCTION "public"."pls_try_number"("value" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."prevent_cancellation_policy_snapshot_update"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  IF old.cancellation_policy_snapshot IS NOT NULL
     AND new.cancellation_policy_snapshot IS DISTINCT FROM old.cancellation_policy_snapshot
     AND coalesce(current_setting('app.allow_cancellation_snapshot_override', true), '') <> 'on'
  THEN
    RAISE EXCEPTION 'cancellation_policy_snapshot is immutable'
      USING ERRCODE = 'P0001',
            HINT = 'Use admin_set_cancellation_policy_snapshot with a reason.';
  END IF;
  RETURN new;
END;
$$;


ALTER FUNCTION "public"."prevent_cancellation_policy_snapshot_update"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."prevent_test_tenant_flag_change"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  IF NEW.is_test IS DISTINCT FROM OLD.is_test THEN
    RAISE EXCEPTION
      'organizations.is_test is immutable. Create the single test tenant once; see docs/architecture/test-tenant.md.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."prevent_test_tenant_flag_change"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."property_review_summary"("p_property_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'count', COUNT(*),
    'avgOverall', ROUND(AVG(star_rating)::numeric, 2),
    'distribution', jsonb_build_object(
      '1', COUNT(*) FILTER (WHERE star_rating = 1),
      '2', COUNT(*) FILTER (WHERE star_rating = 2),
      '3', COUNT(*) FILTER (WHERE star_rating = 3),
      '4', COUNT(*) FILTER (WHERE star_rating = 4),
      '5', COUNT(*) FILTER (WHERE star_rating = 5)
    ),
    'categoryAvgs', jsonb_build_object(
      'cleanliness', ROUND(AVG((category_ratings ->> 'cleanliness')::numeric), 2),
      'accuracy', ROUND(AVG((category_ratings ->> 'accuracy')::numeric), 2),
      'checkIn', ROUND(AVG((category_ratings ->> 'check_in')::numeric), 2),
      'communication', ROUND(AVG((category_ratings ->> 'communication')::numeric), 2),
      'location', ROUND(AVG((category_ratings ->> 'location')::numeric), 2),
      'value', ROUND(AVG((category_ratings ->> 'value')::numeric), 2)
    ),
    'categorySample', COUNT(*) FILTER (WHERE category_ratings ? 'cleanliness'),
    'responseRate', CASE
      WHEN COUNT(*) > 0 THEN ROUND((COUNT(*) FILTER (WHERE response_text IS NOT NULL))::numeric / COUNT(*), 2)
      ELSE 0
    END
  )
  INTO result
  FROM public.guest_reviews
  WHERE property_id = p_property_id AND status = 'published';

  RETURN result;
END;
$$;


ALTER FUNCTION "public"."property_review_summary"("p_property_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."prune_calendar_sync_history"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_events int := 0;
  v_runs int := 0;
  v_reads int := 0;
BEGIN
  DELETE FROM public.calendar_sync_events
  WHERE created_at < now() - interval '90 days';
  GET DIAGNOSTICS v_events = ROW_COUNT;

  DELETE FROM public.calendar_sync_runs
  WHERE started_at < now() - interval '14 days';
  GET DIAGNOSTICS v_runs = ROW_COUNT;

  DELETE FROM public.calendar_export_reads
  WHERE last_read_at < now() - interval '14 days';
  GET DIAGNOSTICS v_reads = ROW_COUNT;

  RETURN jsonb_build_object(
    'events_deleted', v_events, 'runs_deleted', v_runs, 'reads_deleted', v_reads
  );
END;
$$;


ALTER FUNCTION "public"."prune_calendar_sync_history"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."prune_calendar_sync_history"() IS 'Calendar sync retention: events 90 days, runs 14 days, export reads 14 days. SECURITY DEFINER; service_role only.';



CREATE OR REPLACE FUNCTION "public"."prune_meta_webhook_events"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_stripped int := 0;
  v_deleted int := 0;
  v_dead int := 0;
BEGIN
  UPDATE public.meta_webhook_events
  SET payload = '{}'::jsonb
  WHERE status IN ('done', 'skipped')
    AND payload <> '{}'::jsonb
    AND processed_at IS NOT NULL
    AND processed_at < now() - interval '24 hours';
  GET DIAGNOSTICS v_stripped = ROW_COUNT;

  DELETE FROM public.meta_webhook_events
  WHERE status IN ('done', 'skipped')
    AND processed_at IS NOT NULL
    AND processed_at < now() - interval '14 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  DELETE FROM public.meta_webhook_events
  WHERE status = 'dead'
    AND processed_at IS NOT NULL
    AND processed_at < now() - interval '30 days';
  GET DIAGNOSTICS v_dead = ROW_COUNT;

  RETURN jsonb_build_object(
    'stripped', v_stripped, 'deleted', v_deleted, 'dead_deleted', v_dead
  );
END;
$$;


ALTER FUNCTION "public"."prune_meta_webhook_events"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."prune_meta_webhook_events"() IS 'Meta webhook outbox retention: payload stripped after 24h, settled rows deleted after 14 days, dead rows after 30. SECURITY DEFINER; service_role only.';



CREATE OR REPLACE FUNCTION "public"."prune_operational_tables"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_started_at TIMESTAMPTZ := clock_timestamp();
  v_rate_limits INTEGER := 0;
  v_processed_emails INTEGER := 0;
  v_telegram_admin INTEGER := 0;
  v_telegram_staff INTEGER := 0;
  v_finance_reminders INTEGER := 0;
  v_maintenance_reminders INTEGER := 0;
BEGIN
  DELETE FROM public.request_rate_limits
  WHERE window_start < now() - interval '2 days';
  GET DIAGNOSTICS v_rate_limits = ROW_COUNT;

  DELETE FROM public.processed_emails
  WHERE processed_at < now() - interval '120 days';
  GET DIAGNOSTICS v_processed_emails = ROW_COUNT;

  DELETE FROM public.telegram_admin_notification_log
  WHERE sent_at < now() - interval '180 days';
  GET DIAGNOSTICS v_telegram_admin = ROW_COUNT;

  DELETE FROM public.telegram_staff_notification_log
  WHERE sent_at < now() - interval '180 days';
  GET DIAGNOSTICS v_telegram_staff = ROW_COUNT;

  DELETE FROM public.finance_telegram_reminder_log
  WHERE sent_at < now() - interval '180 days';
  GET DIAGNOSTICS v_finance_reminders = ROW_COUNT;

  DELETE FROM public.maintenance_telegram_reminder_log
  WHERE sent_at < now() - interval '180 days';
  GET DIAGNOSTICS v_maintenance_reminders = ROW_COUNT;

  -- Audit log: N/A (platform retention only; no organization, property, or
  -- guest state is touched). The health console still needs a heartbeat.
  INSERT INTO public.system_job_heartbeats AS t (
    job_name, last_started_at, last_finished_at, last_success_at, last_status,
    last_duration_ms, consecutive_failures, total_runs, updated_at
  )
  VALUES (
    'operational-retention', v_started_at, clock_timestamp(), clock_timestamp(), 'ok',
    (EXTRACT(EPOCH FROM (clock_timestamp() - v_started_at)) * 1000)::int, 0, 1, now()
  )
  ON CONFLICT (job_name) DO UPDATE SET
    last_started_at = EXCLUDED.last_started_at,
    last_finished_at = EXCLUDED.last_finished_at,
    last_success_at = EXCLUDED.last_success_at,
    last_status = 'ok',
    last_duration_ms = EXCLUDED.last_duration_ms,
    consecutive_failures = 0,
    total_runs = t.total_runs + 1,
    updated_at = now();

  RETURN jsonb_build_object(
    'request_rate_limits', v_rate_limits,
    'processed_emails', v_processed_emails,
    'telegram_admin_notification_log', v_telegram_admin,
    'telegram_staff_notification_log', v_telegram_staff,
    'finance_telegram_reminder_log', v_finance_reminders,
    'maintenance_telegram_reminder_log', v_maintenance_reminders
  );
END;
$$;


ALTER FUNCTION "public"."prune_operational_tables"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."prune_operational_tables"() IS 'Nightly retention for internal logs and rate-limit counters. SECURITY DEFINER; service_role only. Never touches guest, booking, notification, or activity data.';



CREATE OR REPLACE FUNCTION "public"."public_listing_catalog_versions"() RETURNS "jsonb"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT COALESCE(jsonb_object_agg(family, version), '{}'::jsonb)
  FROM public.public_listing_catalog_version;
$$;


ALTER FUNCTION "public"."public_listing_catalog_versions"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."public_listing_place_groups"("p_family" "text", "p_group_offset" integer, "p_group_limit" integer, "p_preview_size" integer) RETURNS "jsonb"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  WITH grouped AS (
    SELECT place_label, count(*) AS c
    FROM public.public_listing_search
    WHERE family = p_family
    GROUP BY place_label
  ),
  ordered AS (
    SELECT place_label, c, row_number() OVER (ORDER BY c DESC, place_label) AS rn
    FROM grouped
  ),
  selected AS (
    SELECT * FROM ordered
    WHERE rn > GREATEST(p_group_offset, 0)
      AND rn <= GREATEST(p_group_offset, 0) + LEAST(GREATEST(p_group_limit, 1), 50)
  )
  SELECT jsonb_build_object(
    'total', (SELECT COALESCE(sum(c), 0) FROM grouped),
    'groupTotal', (SELECT count(*) FROM grouped),
    'groups', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'place', sel.place_label,
          'locationSlug', public.pls_location_slug(sel.place_label),
          'total', sel.c,
          'ids', (
            SELECT COALESCE(jsonb_agg(pv.id ORDER BY pv.created_at DESC, pv.id::text), '[]'::jsonb)
            FROM (
              SELECT s.id, s.created_at
              FROM public.public_listing_search s
              WHERE s.family = p_family AND s.place_label = sel.place_label
              ORDER BY s.created_at DESC, s.id::text
              LIMIT LEAST(GREATEST(p_preview_size, 1), 50)
            ) pv
          )
        )
        ORDER BY sel.rn
      )
      FROM selected sel
    ), '[]'::jsonb)
  );
$$;


ALTER FUNCTION "public"."public_listing_place_groups"("p_family" "text", "p_group_offset" integer, "p_group_limit" integer, "p_preview_size" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."publish_booking_reviews"("p_booking_id" "uuid", "p_force" boolean DEFAULT false) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  w public.booking_review_windows%ROWTYPE;
  g public.guest_reviews%ROWTYPE;
  h public.host_guest_reviews%ROWTYPE;
  now_ts TIMESTAMPTZ := now();
  guest_ready BOOLEAN;
  host_ready BOOLEAN;
  guest_now_published BOOLEAN := FALSE;
  host_now_published BOOLEAN := FALSE;
BEGIN
  SELECT * INTO w FROM public.booking_review_windows WHERE booking_id = p_booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'reason', 'window_not_found');
  END IF;

  IF w.published_at IS NOT NULL THEN
    RETURN jsonb_build_object(
      'ok', TRUE, 'alreadyResolved', TRUE, 'publishedAt', w.published_at, 'closedReason', w.closed_reason
    );
  END IF;

  SELECT * INTO g FROM public.guest_reviews WHERE booking_id = p_booking_id;
  SELECT * INTO h FROM public.host_guest_reviews WHERE booking_id = p_booking_id;

  guest_ready := (g.id IS NOT NULL AND g.status = 'submitted');
  host_ready := (h.id IS NOT NULL AND h.status = 'submitted');

  IF guest_ready AND host_ready THEN
    guest_now_published := TRUE;
    host_now_published := TRUE;
  ELSIF p_force THEN
    guest_now_published := guest_ready;
    host_now_published := host_ready;
  END IF;

  IF guest_now_published THEN
    UPDATE public.guest_reviews SET status = 'published', published_at = now_ts WHERE id = g.id;
  END IF;
  IF host_now_published THEN
    UPDATE public.host_guest_reviews SET status = 'published', published_at = now_ts WHERE id = h.id;
  END IF;

  IF guest_now_published OR host_now_published OR p_force THEN
    UPDATE public.booking_review_windows
    SET
      published_at = now_ts,
      closed_reason = CASE WHEN guest_now_published AND host_now_published THEN 'published' ELSE 'expired' END
    WHERE booking_id = p_booking_id;
  END IF;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'alreadyResolved', FALSE,
    'guestPublished', guest_now_published,
    'hostPublished', host_now_published,
    'guestPending', (g.id IS NOT NULL AND NOT guest_now_published),
    'hostPending', (h.id IS NOT NULL AND NOT host_now_published),
    'windowClosed', (guest_now_published OR host_now_published OR p_force)
  );
END;
$$;


ALTER FUNCTION "public"."publish_booking_reviews"("p_booking_id" "uuid", "p_force" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."publish_marketing_trend_run"("p_run_id" "uuid", "p_run_date" "date", "p_today" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_locked BOOLEAN;
  v_today_count INTEGER := 0;
  v_week_count INTEGER := 0;
  v_month_count INTEGER := 0;
BEGIN
  -- A transaction-scoped advisory lock. The Supabase JS client opens a new
  -- transaction per call, so this only works inside one function call.
  v_locked := pg_try_advisory_xact_lock(hashtext('marketing-trends'));
  IF NOT v_locked THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'another run is in progress');
  END IF;

  -- A rerun of the same day replaces the published list.
  UPDATE public.marketing_trend_runs
     SET status = 'skipped', finished_at = NOW()
   WHERE run_date = p_run_date
     AND status = 'published'
     AND id <> p_run_id;

  DELETE FROM public.marketing_trend_topics WHERE run_id = p_run_id;

  INSERT INTO public.marketing_trend_topics (
    run_id, run_date, "window", rank, topic_key, title, summary, category, stay_fit,
    score, momentum, days_trending, first_seen, sources, aliases, angles, caption_idea,
    hashtags, brand_guard, pinned, manual
  )
  SELECT
    p_run_id,
    p_run_date,
    'today',
    (row_number() OVER (ORDER BY (elem ->> 'score')::numeric DESC, elem ->> 'topic_key'))::int,
    elem ->> 'topic_key',
    left(coalesce(elem ->> 'title', ''), 120),
    left(coalesce(elem ->> 'summary', ''), 200),
    coalesce(elem ->> 'category', 'other'),
    coalesce((elem ->> 'stay_fit')::int, 0),
    coalesce((elem ->> 'score')::numeric, 0),
    coalesce(elem ->> 'momentum', 'steady'),
    coalesce((elem ->> 'days_trending')::int, 1),
    nullif(elem ->> 'first_seen', '')::date,
    coalesce(elem -> 'sources', '[]'::jsonb),
    coalesce(
      ARRAY(SELECT jsonb_array_elements_text(coalesce(elem -> 'aliases', '[]'::jsonb))),
      '{}'::text[]
    ),
    coalesce(elem -> 'angles', '[]'::jsonb),
    left(coalesce(elem ->> 'caption_idea', ''), 400),
    coalesce(
      ARRAY(SELECT jsonb_array_elements_text(coalesce(elem -> 'hashtags', '[]'::jsonb))),
      '{}'::text[]
    ),
    coalesce(
      ARRAY(SELECT jsonb_array_elements_text(coalesce(elem -> 'brand_guard', '[]'::jsonb))),
      '{}'::text[]
    ),
    coalesce((elem ->> 'pinned')::boolean, FALSE),
    coalesce((elem ->> 'manual')::boolean, FALSE)
  FROM jsonb_array_elements(coalesce(p_today, '[]'::jsonb)) AS elem
  WHERE coalesce(elem ->> 'topic_key', '') <> '';

  GET DIAGNOSTICS v_today_count = ROW_COUNT;

  -- Week and month windows: a decayed sum of the same key's daily scores.
  -- The window rows copy the metadata of the newest run that had the topic.
  WITH combined AS (
    SELECT t.topic_key, t.score::numeric AS score, (p_run_date - r.run_date) AS age_days
      FROM public.marketing_trend_topics t
      JOIN public.marketing_trend_runs r ON r.id = t.run_id
     WHERE t."window" = 'today'
       AND r.run_date <= p_run_date
       AND r.run_date > p_run_date - INTERVAL '30 days'
       AND (r.status = 'published' OR r.id = p_run_id)
  ), weekly AS (
    SELECT topic_key,
           SUM(score * POWER(0.85::numeric, age_days)) AS window_score
      FROM combined
     WHERE age_days < 7
     GROUP BY topic_key
  ), meta AS (
    SELECT DISTINCT ON (t.topic_key)
           t.topic_key, t.title, t.summary, t.category, t.stay_fit, t.momentum,
           t.days_trending, t.first_seen, t.sources, t.aliases, t.angles, t.caption_idea,
           t.hashtags, t.brand_guard, t.pinned, t.manual, r.run_date
      FROM public.marketing_trend_topics t
      JOIN public.marketing_trend_runs r ON r.id = t.run_id
     WHERE t."window" = 'today'
       AND r.run_date <= p_run_date
       AND (r.status = 'published' OR r.id = p_run_id)
     ORDER BY t.topic_key, r.run_date DESC
  )
  INSERT INTO public.marketing_trend_topics (
    run_id, run_date, "window", rank, topic_key, title, summary, category, stay_fit,
    score, momentum, days_trending, first_seen, sources, aliases, angles, caption_idea,
    hashtags, brand_guard, pinned, manual
  )
  SELECT
    p_run_id, p_run_date, 'week',
    (row_number() OVER (ORDER BY w.window_score DESC, w.topic_key))::int,
    w.topic_key, m.title, m.summary, m.category, m.stay_fit,
    w.window_score, m.momentum, m.days_trending, m.first_seen, m.sources, m.aliases,
    m.angles, m.caption_idea, m.hashtags, m.brand_guard, m.pinned, m.manual
    FROM weekly w
    JOIN meta m ON m.topic_key = w.topic_key
   ORDER BY w.window_score DESC, w.topic_key
   LIMIT 25;

  GET DIAGNOSTICS v_week_count = ROW_COUNT;

  WITH combined AS (
    SELECT t.topic_key, t.score::numeric AS score, (p_run_date - r.run_date) AS age_days
      FROM public.marketing_trend_topics t
      JOIN public.marketing_trend_runs r ON r.id = t.run_id
     WHERE t."window" = 'today'
       AND r.run_date <= p_run_date
       AND r.run_date > p_run_date - INTERVAL '30 days'
       AND (r.status = 'published' OR r.id = p_run_id)
  ), monthly AS (
    SELECT topic_key,
           SUM(score * POWER(0.93::numeric, age_days)) AS window_score
      FROM combined
     WHERE age_days < 30
     GROUP BY topic_key
  ), meta AS (
    SELECT DISTINCT ON (t.topic_key)
           t.topic_key, t.title, t.summary, t.category, t.stay_fit, t.momentum,
           t.days_trending, t.first_seen, t.sources, t.aliases, t.angles, t.caption_idea,
           t.hashtags, t.brand_guard, t.pinned, t.manual, r.run_date
      FROM public.marketing_trend_topics t
      JOIN public.marketing_trend_runs r ON r.id = t.run_id
     WHERE t."window" = 'today'
       AND r.run_date <= p_run_date
       AND (r.status = 'published' OR r.id = p_run_id)
     ORDER BY t.topic_key, r.run_date DESC
  )
  INSERT INTO public.marketing_trend_topics (
    run_id, run_date, "window", rank, topic_key, title, summary, category, stay_fit,
    score, momentum, days_trending, first_seen, sources, aliases, angles, caption_idea,
    hashtags, brand_guard, pinned, manual
  )
  SELECT
    p_run_id, p_run_date, 'month',
    (row_number() OVER (ORDER BY mo.window_score DESC, mo.topic_key))::int,
    mo.topic_key, m.title, m.summary, m.category, m.stay_fit,
    mo.window_score, m.momentum, m.days_trending, m.first_seen, m.sources, m.aliases,
    m.angles, m.caption_idea, m.hashtags, m.brand_guard, m.pinned, m.manual
    FROM monthly mo
    JOIN meta m ON m.topic_key = mo.topic_key
   ORDER BY mo.window_score DESC, mo.topic_key
   LIMIT 25;

  GET DIAGNOSTICS v_month_count = ROW_COUNT;

  UPDATE public.marketing_trend_runs
     SET status = 'published', topic_count = v_today_count, finished_at = NOW()
   WHERE id = p_run_id;

  -- Keep 35 days of history, whatever the run's status. The week and month windows
  -- look back 30 days, so nothing reads a run this old, and leaving published rows
  -- behind would grow the table forever. Topics cascade.
  DELETE FROM public.marketing_trend_runs
   WHERE run_date < p_run_date - INTERVAL '35 days';
  DELETE FROM public.marketing_trend_source_cache
   WHERE period_start < p_run_date - INTERVAL '35 days';

  RETURN jsonb_build_object(
    'ok', TRUE,
    'today', v_today_count,
    'week', v_week_count,
    'month', v_month_count
  );
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'publish_marketing_trend_run failed: ' || sqlerrm
    );
END;
$$;


ALTER FUNCTION "public"."publish_marketing_trend_run"("p_run_id" "uuid", "p_run_date" "date", "p_today" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."publish_marketing_trend_run"("p_run_id" "uuid", "p_run_date" "date", "p_today" "jsonb") IS 'Publishes one Marketing Trends run: today rows plus the precomputed week and month windows. One transaction with an advisory lock.';



CREATE OR REPLACE FUNCTION "public"."purge_activity_log"("p_retention_months" integer DEFAULT 24, "p_max_rows" integer DEFAULT 200000) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_months INT := GREATEST(COALESCE(p_retention_months, 24), 6);
  v_cutoff TIMESTAMPTZ := NOW() - make_interval(months => v_months);
  v_batch INT := 5000;
  v_total INT := 0;
  v_deleted INT;
BEGIN
  -- Opt this transaction past the append-only trigger.
  PERFORM set_config('activity_log.allow_purge', 'on', true);

  LOOP
    DELETE FROM public.activity_log
    WHERE ctid IN (
      SELECT ctid FROM public.activity_log
      WHERE created_at < v_cutoff
      LIMIT v_batch
    );
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    v_total := v_total + v_deleted;
    EXIT WHEN v_deleted = 0 OR v_total >= COALESCE(p_max_rows, 200000);
  END LOOP;

  RETURN v_total;
END;
$$;


ALTER FUNCTION "public"."purge_activity_log"("p_retention_months" integer, "p_max_rows" integer) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."purge_activity_log"("p_retention_months" integer, "p_max_rows" integer) IS 'Retention purge for activity_log — deletes rows older than p_retention_months (floor 6) in bounded batches, capped at p_max_rows per call. Sets activity_log.allow_purge so the append-only trigger permits the DELETE. Called only by the activity-log-retention-cron edge function.';



CREATE OR REPLACE FUNCTION "public"."purge_deleted_marketing_ai_sessions"() RETURNS integer
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  WITH gone AS (
    DELETE FROM public.marketing_ai_sessions
    WHERE deleted_at IS NOT NULL
      AND deleted_at < NOW() - INTERVAL '30 days'
    RETURNING 1
  )
  SELECT COUNT(*)::INTEGER FROM gone;
$$;


ALTER FUNCTION "public"."purge_deleted_marketing_ai_sessions"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."purge_deleted_marketing_templates"() RETURNS integer
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  WITH gone AS (
    DELETE FROM public.marketing_templates
    WHERE deleted_at IS NOT NULL
      AND deleted_at < NOW() - INTERVAL '30 days'
    RETURNING 1
  )
  SELECT COUNT(*)::INTEGER FROM gone;
$$;


ALTER FUNCTION "public"."purge_deleted_marketing_templates"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."record_calendar_export_read"("p_property_id" "uuid", "p_channel" "text", "p_ranges_hash" "text", "p_ranges" "jsonb") RETURNS "void"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  INSERT INTO public.calendar_export_reads (property_id, channel, ranges_hash, ranges)
  VALUES (p_property_id, p_channel, p_ranges_hash, p_ranges)
  ON CONFLICT (property_id, channel, ranges_hash)
  DO UPDATE SET
    last_read_at = now(),
    read_count = public.calendar_export_reads.read_count + 1;
$$;


ALTER FUNCTION "public"."record_calendar_export_read"("p_property_id" "uuid", "p_channel" "text", "p_ranges_hash" "text", "p_ranges" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."record_calendar_export_read"("p_property_id" "uuid", "p_channel" "text", "p_ranges_hash" "text", "p_ranges" "jsonb") IS 'Upserts one export read (date ranges only) for a property + channel. SECURITY DEFINER; service_role only.';



CREATE OR REPLACE FUNCTION "public"."record_listing_slug_change"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  family text := TG_ARGV[0];
  next_slug text := NEW.slug;
BEGIN
  IF TG_OP <> 'UPDATE' THEN
    RETURN NEW;
  END IF;
  IF OLD.slug IS NOT DISTINCT FROM next_slug THEN
    RETURN NEW;
  END IF;
  IF next_slug IS NULL OR btrim(next_slug) = '' THEN
    RETURN NEW;
  END IF;

  -- A slug can only point at one listing. Reclaiming a slug for this listing must clear any
  -- older redirect that claims it, otherwise the redirect would send guests to a stranger.
  DELETE FROM public.listing_slug_redirects
   WHERE family = family AND old_slug = next_slug;

  IF OLD.slug IS NOT NULL AND btrim(OLD.slug) <> '' THEN
    INSERT INTO public.listing_slug_redirects (family, old_slug, listing_id)
    VALUES (family, OLD.slug, NEW.id)
    ON CONFLICT (family, old_slug)
    DO UPDATE SET listing_id = EXCLUDED.listing_id, created_at = now();
  END IF;

  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."record_listing_slug_change"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."record_system_job_heartbeat"("p_job_name" "text", "p_ok" boolean, "p_started_at" timestamp with time zone, "p_duration_ms" integer, "p_error" "text") RETURNS "void"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  INSERT INTO public.system_job_heartbeats AS t (
    job_name, last_started_at, last_finished_at, last_success_at, last_failure_at,
    last_status, last_error, last_duration_ms, consecutive_failures, total_runs,
    total_failures, updated_at
  )
  VALUES (
    p_job_name, p_started_at, now(),
    CASE WHEN p_ok THEN now() END,
    CASE WHEN p_ok THEN NULL ELSE now() END,
    CASE WHEN p_ok THEN 'ok' ELSE 'error' END,
    CASE WHEN p_ok THEN NULL ELSE left(p_error, 500) END,
    p_duration_ms,
    CASE WHEN p_ok THEN 0 ELSE 1 END,
    1,
    CASE WHEN p_ok THEN 0 ELSE 1 END,
    now()
  )
  ON CONFLICT (job_name) DO UPDATE SET
    last_started_at      = EXCLUDED.last_started_at,
    last_finished_at     = now(),
    last_success_at      = CASE WHEN p_ok THEN now() ELSE t.last_success_at END,
    last_failure_at      = CASE WHEN p_ok THEN t.last_failure_at ELSE now() END,
    last_status          = EXCLUDED.last_status,
    last_error           = EXCLUDED.last_error,
    last_duration_ms     = EXCLUDED.last_duration_ms,
    consecutive_failures = CASE WHEN p_ok THEN 0 ELSE t.consecutive_failures + 1 END,
    total_runs           = t.total_runs + 1,
    total_failures       = t.total_failures + CASE WHEN p_ok THEN 0 ELSE 1 END,
    updated_at           = now();
$$;


ALTER FUNCTION "public"."record_system_job_heartbeat"("p_job_name" "text", "p_ok" boolean, "p_started_at" timestamp with time zone, "p_duration_ms" integer, "p_error" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."reserve_marketing_media_upload"("p_org_id" "uuid", "p_property_id" "uuid", "p_kind" "text", "p_bytes" bigint, "p_duration_ms" integer, "p_hash" "text", "p_limits" "jsonb", "p_storage_path" "text", "p_poster_path" "text" DEFAULT NULL::"text", "p_mime_type" "text" DEFAULT ''::"text", "p_file_name" "text" DEFAULT ''::"text", "p_source" "text" DEFAULT 'upload'::"text", "p_created_by" "uuid" DEFAULT NULL::"uuid", "p_asset_id" "uuid" DEFAULT NULL::"uuid") RETURNS TABLE("asset_id" "uuid", "error_code" "text")
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_used BIGINT;
  v_files BIGINT;
  v_today BIGINT;
  v_id UUID;
  v_storage BIGINT := COALESCE((p_limits->>'storageBytes')::BIGINT, 0);
  v_max_files BIGINT := COALESCE((p_limits->>'maxFiles')::BIGINT, 0);
  v_max_file BIGINT := COALESCE((p_limits->>'maxFileBytes')::BIGINT, 0);
  v_max_sec BIGINT := COALESCE((p_limits->>'maxVideoSec')::BIGINT, 0);
  v_daily BIGINT := COALESCE((p_limits->>'dailyUploads')::BIGINT, 0);
BEGIN
  IF p_kind NOT IN ('image', 'video', 'audio') THEN
    RAISE EXCEPTION 'invalid kind: %', p_kind;
  END IF;
  IF p_source NOT IN ('upload', 'music_upload') THEN
    RAISE EXCEPTION 'invalid source for reserve: %', p_source;
  END IF;
  IF p_bytes IS NULL OR p_bytes <= 0 THEN
    RAISE EXCEPTION 'bytes must be positive';
  END IF;

  -- Serialize reservations per property so parallel tabs cannot over-reserve.
  PERFORM pg_advisory_xact_lock(hashtext(p_property_id::text));

  IF p_bytes > v_max_file THEN
    RETURN QUERY SELECT NULL::UUID, 'file_too_large'::TEXT;
    RETURN;
  END IF;

  IF p_kind = 'video'
     AND p_duration_ms IS NOT NULL
     AND p_duration_ms > v_max_sec * 1000 THEN
    RETURN QUERY SELECT NULL::UUID, 'video_too_long'::TEXT;
    RETURN;
  END IF;

  SELECT u.used_bytes, u.files, u.uploads_today
  INTO v_used, v_files, v_today
  FROM public.marketing_media_usage(p_property_id) u;

  IF v_today >= v_daily THEN
    RETURN QUERY SELECT NULL::UUID, 'daily_limit'::TEXT;
    RETURN;
  END IF;
  IF v_files >= v_max_files THEN
    RETURN QUERY SELECT NULL::UUID, 'too_many_files'::TEXT;
    RETURN;
  END IF;
  IF v_used + p_bytes > v_storage THEN
    RETURN QUERY SELECT NULL::UUID, 'storage_full'::TEXT;
    RETURN;
  END IF;

  INSERT INTO public.marketing_media_assets (
    id, org_id, property_id, kind, status, source, storage_path, poster_path,
    file_name, mime_type, reserved_bytes, duration_ms, content_hash, created_by
  )
  VALUES (
    COALESCE(p_asset_id, gen_random_uuid()), p_org_id, p_property_id, p_kind, 'pending', p_source, p_storage_path, p_poster_path,
    COALESCE(p_file_name, ''), COALESCE(p_mime_type, ''), p_bytes, p_duration_ms, p_hash, p_created_by
  )
  RETURNING id INTO v_id;

  RETURN QUERY SELECT v_id, NULL::TEXT;
END;
$$;


ALTER FUNCTION "public"."reserve_marketing_media_upload"("p_org_id" "uuid", "p_property_id" "uuid", "p_kind" "text", "p_bytes" bigint, "p_duration_ms" integer, "p_hash" "text", "p_limits" "jsonb", "p_storage_path" "text", "p_poster_path" "text", "p_mime_type" "text", "p_file_name" "text", "p_source" "text", "p_created_by" "uuid", "p_asset_id" "uuid") OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."voice_receptionist_sessions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "property_id" "uuid" NOT NULL,
    "guest_user_id" "uuid" NOT NULL,
    "conversation_id" "uuid",
    "started_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "ended_at" timestamp with time zone,
    "duration_seconds" integer,
    "end_reason" "text",
    "estimated_cost_usd" numeric(10,4),
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "status" "text" DEFAULT 'reserved'::"text" NOT NULL,
    "reserved_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "connected_at" timestamp with time zone,
    "last_activity_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "failure_code" "text",
    "provider_model" "text",
    "protocol_version" "text",
    "transcript_status" "text" DEFAULT 'none'::"text" NOT NULL,
    "client_report_hash" "text",
    "transcript_processed_at" timestamp with time zone,
    "usage_recorded_at" timestamp with time zone,
    "safety_flags" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "handoff_at" timestamp with time zone,
    "client_setup_ms" integer,
    "client_first_audio_ms" integer,
    "reconnect_count" integer DEFAULT 0 NOT NULL,
    CONSTRAINT "voice_receptionist_sessions_client_setup_check" CHECK ((("client_setup_ms" IS NULL) OR (("client_setup_ms" >= 0) AND ("client_setup_ms" <= 600000)))),
    CONSTRAINT "voice_receptionist_sessions_end_reason_check" CHECK ((("end_reason" IS NULL) OR ("end_reason" = ANY (ARRAY['guest_ended'::"text", 'timeout'::"text", 'cap_reached'::"text", 'error'::"text", 'provider_go_away'::"text", 'provider_error'::"text", 'page_closed'::"text", 'idle_timeout'::"text", 'stale_reaper'::"text"])))),
    CONSTRAINT "voice_receptionist_sessions_first_audio_check" CHECK ((("client_first_audio_ms" IS NULL) OR (("client_first_audio_ms" >= 0) AND ("client_first_audio_ms" <= 600000)))),
    CONSTRAINT "voice_receptionist_sessions_reconnect_count_check" CHECK ((("reconnect_count" >= 0) AND ("reconnect_count" <= 100))),
    CONSTRAINT "voice_receptionist_sessions_status_check" CHECK (("status" = ANY (ARRAY['reserved'::"text", 'connecting'::"text", 'active'::"text", 'ending'::"text", 'ended'::"text", 'failed'::"text", 'abandoned'::"text", 'expired'::"text"]))),
    CONSTRAINT "voice_receptionist_sessions_transcript_status_check" CHECK (("transcript_status" = ANY (ARRAY['none'::"text", 'client_reported'::"text", 'stored_unverified'::"text", 'discarded'::"text", 'failed'::"text"])))
);


ALTER TABLE "public"."voice_receptionist_sessions" OWNER TO "postgres";


COMMENT ON TABLE "public"."voice_receptionist_sessions" IS 'Audit/usage log for voice receptionist sessions -- backs cap enforcement and cost visibility.';



COMMENT ON COLUMN "public"."voice_receptionist_sessions"."safety_flags" IS 'Non-PII safety categories derived from unverified client-reported captions.';



CREATE OR REPLACE FUNCTION "public"."reserve_voice_receptionist_session"("p_property_id" "uuid", "p_guest_user_id" "uuid", "p_conversation_id" "uuid", "p_max_daily" integer, "p_max_concurrent" integer, "p_provider_model" "text", "p_protocol_version" "text") RETURNS "public"."voice_receptionist_sessions"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_daily_count INT;
  v_concurrent_count INT;
  v_session public.voice_receptionist_sessions;
  v_today_start TIMESTAMPTZ :=
    (date_trunc('day', NOW() AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'Asia/Manila');
BEGIN
  IF p_max_daily < 1 OR p_max_concurrent < 1 THEN
    RAISE EXCEPTION 'invalid_voice_session_limit' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_property_id::TEXT, 0));
  PERFORM pg_advisory_xact_lock(
    hashtextextended(p_property_id::TEXT || ':' || p_guest_user_id::TEXT, 0)
  );

  UPDATE public.voice_receptionist_sessions
  SET
    status = 'expired',
    ended_at = COALESCE(ended_at, NOW()),
    end_reason = COALESCE(end_reason, 'stale_reaper'),
    failure_code = COALESCE(failure_code, 'connecting_lease_expired')
  WHERE property_id = p_property_id
    AND status IN ('reserved', 'connecting')
    AND last_activity_at < NOW() - INTERVAL '2 minutes';

  SELECT COUNT(*) INTO v_daily_count
  FROM public.voice_receptionist_sessions
  WHERE property_id = p_property_id
    AND guest_user_id = p_guest_user_id
    AND reserved_at >= v_today_start
    AND status IN ('active', 'ending', 'ended', 'abandoned');

  IF v_daily_count >= p_max_daily THEN
    RAISE EXCEPTION 'voice_guest_daily_cap' USING ERRCODE = 'P0001';
  END IF;

  SELECT COUNT(*) INTO v_concurrent_count
  FROM public.voice_receptionist_sessions
  WHERE property_id = p_property_id
    AND status IN ('reserved', 'connecting', 'active', 'ending');

  IF v_concurrent_count >= p_max_concurrent THEN
    RAISE EXCEPTION 'voice_concurrent_cap' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.voice_receptionist_sessions (
    property_id,
    guest_user_id,
    conversation_id,
    status,
    reserved_at,
    last_activity_at,
    provider_model,
    protocol_version
  )
  VALUES (
    p_property_id,
    p_guest_user_id,
    p_conversation_id,
    'connecting',
    NOW(),
    NOW(),
    p_provider_model,
    p_protocol_version
  )
  RETURNING * INTO v_session;

  RETURN v_session;
END;
$$;


ALTER FUNCTION "public"."reserve_voice_receptionist_session"("p_property_id" "uuid", "p_guest_user_id" "uuid", "p_conversation_id" "uuid", "p_max_daily" integer, "p_max_concurrent" integer, "p_provider_model" "text", "p_protocol_version" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."resolve_listing_slug_redirect"("p_family" "text", "p_slug" "text") RETURNS TABLE("slug" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  SELECT l.slug
    FROM public.listing_slug_redirects r
    JOIN public.public_listing_search l
      ON l.id = r.listing_id
     AND l.family = r.family
   WHERE r.family = p_family
     AND r.old_slug = p_slug
   LIMIT 1;
$$;


ALTER FUNCTION "public"."resolve_listing_slug_redirect"("p_family" "text", "p_slug" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."resolve_listing_slug_redirect"("p_family" "text", "p_slug" "text") IS 'Current slug for a renamed listing, or no row when the slug is not a known redirect.';



CREATE OR REPLACE FUNCTION "public"."resolve_property_access"("p_property_id" "uuid", "p_user_id" "uuid") RETURNS TABLE("property" "jsonb", "org" "jsonb", "org_member" "jsonb", "property_member" "jsonb")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
SELECT
  to_jsonb(p) AS property,
  to_jsonb(o) AS org,
  (
    SELECT to_jsonb(om)
    FROM public.organization_members om
    WHERE om.organization_id = p.organization_id
      AND om.user_id = p_user_id
    LIMIT 1
  ) AS org_member,
  (
    SELECT to_jsonb(pm)
    FROM public.property_members pm
    WHERE pm.property_id = p.id
      AND pm.user_id = p_user_id
    LIMIT 1
  ) AS property_member
FROM public.properties p
JOIN public.organizations o ON o.id = p.organization_id
WHERE p.id = p_property_id;
$$;


ALTER FUNCTION "public"."resolve_property_access"("p_property_id" "uuid", "p_user_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."resolve_property_access"("p_property_id" "uuid", "p_user_id" "uuid") IS 'Property, org, org_members row and property_members row for one caller in one read. Authorisation still decided in verifyPropertyAccess.';



CREATE OR REPLACE FUNCTION "public"."review_stats_by_property"("p_property_ids" "uuid"[]) RETURNS TABLE("property_id" "uuid", "review_count" bigint, "avg_overall" numeric, "response_rate" numeric)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT
    g.property_id,
    COUNT(*) AS review_count,
    ROUND(AVG(g.star_rating)::numeric, 2) AS avg_overall,
    ROUND((COUNT(*) FILTER (WHERE g.response_text IS NOT NULL))::numeric / COUNT(*), 2)
      AS response_rate
  FROM public.guest_reviews g
  WHERE g.property_id = ANY (COALESCE(p_property_ids, ARRAY[]::UUID[]))
    AND g.status = 'published'
  GROUP BY g.property_id;
$$;


ALTER FUNCTION "public"."review_stats_by_property"("p_property_ids" "uuid"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."review_summary_for_properties"("p_property_ids" "uuid"[]) RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'count', COUNT(*),
    'avgOverall', ROUND(AVG(star_rating)::numeric, 2),
    'distribution', jsonb_build_object(
      '1', COUNT(*) FILTER (WHERE star_rating = 1),
      '2', COUNT(*) FILTER (WHERE star_rating = 2),
      '3', COUNT(*) FILTER (WHERE star_rating = 3),
      '4', COUNT(*) FILTER (WHERE star_rating = 4),
      '5', COUNT(*) FILTER (WHERE star_rating = 5)
    ),
    'categoryAvgs', jsonb_build_object(
      'cleanliness', ROUND(AVG((category_ratings ->> 'cleanliness')::numeric), 2),
      'accuracy', ROUND(AVG((category_ratings ->> 'accuracy')::numeric), 2),
      'checkIn', ROUND(AVG((category_ratings ->> 'check_in')::numeric), 2),
      'communication', ROUND(AVG((category_ratings ->> 'communication')::numeric), 2),
      'location', ROUND(AVG((category_ratings ->> 'location')::numeric), 2),
      'value', ROUND(AVG((category_ratings ->> 'value')::numeric), 2)
    ),
    'categorySample', COUNT(*) FILTER (WHERE category_ratings ? 'cleanliness'),
    'responseRate', CASE
      WHEN COUNT(*) > 0 THEN ROUND(
        (COUNT(*) FILTER (WHERE response_text IS NOT NULL))::numeric / COUNT(*),
        2
      )
      ELSE 0
    END
  )
  INTO result
  FROM public.guest_reviews
  WHERE property_id = ANY (COALESCE(p_property_ids, ARRAY[]::UUID[]))
    AND status = 'published';

  RETURN result;
END;
$$;


ALTER FUNCTION "public"."review_summary_for_properties"("p_property_ids" "uuid"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."run_ai_data_retention"("p_tool_calls_days" integer DEFAULT 30) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_cache INTEGER;
  v_tool_calls INTEGER;
  v_pending INTEGER;
  v_plans INTEGER;
BEGIN
  DELETE FROM public.ai_platform_response_cache WHERE expires_at < NOW();
  GET DIAGNOSTICS v_cache = ROW_COUNT;

  UPDATE public.ai_dashboard_assistant_messages
     SET tool_calls = '[]'::jsonb
   WHERE created_at < NOW() - make_interval(days => GREATEST(p_tool_calls_days, 1))
     AND tool_calls IS NOT NULL
     AND tool_calls <> '[]'::jsonb;
  GET DIAGNOSTICS v_tool_calls = ROW_COUNT;

  DELETE FROM public.ai_dashboard_assistant_pending_actions
   WHERE status <> 'pending'
     AND created_at < NOW() - INTERVAL '30 days';
  GET DIAGNOSTICS v_pending = ROW_COUNT;

  DELETE FROM public.ai_dashboard_assistant_action_plans
   WHERE status NOT IN ('proposed', 'approved', 'running')
     AND created_at < NOW() - INTERVAL '30 days';
  GET DIAGNOSTICS v_plans = ROW_COUNT;

  RETURN jsonb_build_object(
    'responseCacheDeleted', v_cache,
    'toolCallsCleared', v_tool_calls,
    'pendingActionsDeleted', v_pending,
    'actionPlansDeleted', v_plans
  );
END;
$$;


ALTER FUNCTION "public"."run_ai_data_retention"("p_tool_calls_days" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."search_ai_assistant_knowledge_base"("p_query" "text", "p_limit" integer DEFAULT 5) RETURNS TABLE("id" "uuid", "question" "text", "answer" "text", "route_path" "text", "route_guide_path" "text", "rank" real)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  WITH q AS (
    SELECT
      websearch_to_tsquery('english', left(coalesce(p_query, ''), 500)) AS tsq_all,
      -- Same terms OR-ed: natural questions rarely contain every word of a matching answer.
      nullif(
        replace(websearch_to_tsquery('english', left(coalesce(p_query, ''), 500))::text, ' & ', ' | '),
        ''
      ) AS tsq_any_text,
      '%' || replace(replace(replace(left(coalesce(p_query, ''), 200), '\', '\\'), '%', '\%'), '_', '\_') || '%' AS pattern,
      greatest(1, least(coalesce(p_limit, 5), 10)) AS lim
  ),
  fts_all AS (
    SELECT kb.id, kb.question, kb.answer, kb.route_path, kb.route_guide_path,
           ts_rank(to_tsvector('english', kb.question || ' ' || kb.answer), q.tsq_all) AS rank
    FROM public.ai_dashboard_assistant_knowledge_base kb, q
    WHERE to_tsvector('english', kb.question || ' ' || kb.answer) @@ q.tsq_all
    ORDER BY rank DESC
    LIMIT (SELECT lim FROM q)
  ),
  fts_any AS (
    SELECT kb.id, kb.question, kb.answer, kb.route_path, kb.route_guide_path,
           ts_rank(to_tsvector('english', kb.question || ' ' || kb.answer), to_tsquery('english', q.tsq_any_text)) AS rank
    FROM public.ai_dashboard_assistant_knowledge_base kb, q
    WHERE NOT EXISTS (SELECT 1 FROM fts_all)
      AND q.tsq_any_text IS NOT NULL
      AND to_tsvector('english', kb.question || ' ' || kb.answer) @@ to_tsquery('english', q.tsq_any_text)
    ORDER BY rank DESC
    LIMIT (SELECT lim FROM q)
  ),
  fallback AS (
    SELECT kb.id, kb.question, kb.answer, kb.route_path, kb.route_guide_path, 0::REAL AS rank
    FROM public.ai_dashboard_assistant_knowledge_base kb, q
    WHERE NOT EXISTS (SELECT 1 FROM fts_all)
      AND NOT EXISTS (SELECT 1 FROM fts_any)
      AND length(trim(coalesce(p_query, ''))) > 0
      AND (kb.question ILIKE q.pattern OR kb.answer ILIKE q.pattern)
    LIMIT (SELECT lim FROM q)
  )
  SELECT * FROM fts_all
  UNION ALL
  SELECT * FROM fts_any
  UNION ALL
  SELECT * FROM fallback;
$$;


ALTER FUNCTION "public"."search_ai_assistant_knowledge_base"("p_query" "text", "p_limit" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."search_public_developments"("p" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_text_mode text := COALESCE(p ->> 'textMode', 'none');
  v_q text := lower(public.pls_trim(COALESCE(p ->> 'q', '')));
  v_pat text;
  v_terms text[] := ARRAY(
    SELECT DISTINCT lower(public.pls_trim(x))
    FROM unnest(public.pls_jsonb_text_array(p -> 'terms')) AS x
    WHERE public.pls_trim(x) <> ''
  );
  v_term_res text[];
  v_terms_any text;
  v_q_re text;
  v_concept_types text[] := ARRAY(SELECT upper(x) FROM unnest(public.pls_jsonb_text_array(p -> 'conceptTypes')) AS x);
  v_types text[] := ARRAY(SELECT upper(x) FROM unnest(public.pls_jsonb_text_array(p -> 'types')) AS x);
  v_cities text[] := ARRAY(SELECT lower(x) FROM unnest(public.pls_jsonb_text_array(p -> 'cities')) AS x);
  v_developers text[] := ARRAY(SELECT lower(x) FROM unnest(public.pls_jsonb_text_array(p -> 'developers')) AS x);
  v_slug text := NULLIF(lower(public.pls_trim(COALESCE(p ->> 'slug', ''))), '');
  v_min double precision := (p ->> 'minPrice')::double precision;
  v_max double precision := (p ->> 'maxPrice')::double precision;
  v_place text := NULLIF(lower(public.pls_trim(COALESCE(p ->> 'placeSlug', ''))), '');
  v_lat double precision := (p ->> 'lat')::double precision;
  v_lng double precision := (p ->> 'lng')::double precision;
  v_radius double precision := COALESCE((p ->> 'radiusKm')::double precision, 120);
  v_sw_lat double precision := (p ->> 'swLat')::double precision;
  v_sw_lng double precision := (p ->> 'swLng')::double precision;
  v_ne_lat double precision := (p ->> 'neLat')::double precision;
  v_ne_lng double precision := (p ->> 'neLng')::double precision;
  v_order text := COALESCE(p ->> 'order', 'recommended');
  v_limit integer := LEAST(GREATEST(COALESCE((p ->> 'limit')::integer, 24), 0), 500);
  v_offset integer := GREATEST(COALESCE((p ->> 'offset')::integer, 0), 0);
  v_facets boolean := COALESCE((p ->> 'facets')::boolean, false);
  v_has_geo boolean;
  v_has_bbox boolean;
  result jsonb;
BEGIN
  v_has_geo := v_lat IS NOT NULL AND v_lng IS NOT NULL;
  v_has_bbox := v_sw_lat IS NOT NULL AND v_sw_lng IS NOT NULL AND v_ne_lat IS NOT NULL AND v_ne_lng IS NOT NULL;
  IF v_text_mode IN ('ilike', 'literal') AND v_q <> '' THEN
    v_pat := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  END IF;
  v_q_re := public.pls_token_regex(v_q);
  v_term_res := ARRAY(SELECT public.pls_token_regex(t) FROM unnest(v_terms) WITH ORDINALITY AS u(t, ord) ORDER BY ord);
  -- One alternation regex = "any term is a substring of any field" (JS matchesExpandedTerms).
  v_terms_any := CASE WHEN cardinality(v_terms) > 0
    THEN '(' || array_to_string(ARRAY(SELECT public.pls_regex_escape(t) FROM unnest(v_terms) AS t), '|') || ')'
  END;

  WITH base AS MATERIALIZED (
    SELECT
      s.id,
      s.name,
      s.type_key,
      s.city,
      s.developer_name,
      s.price,
      s.price_max,
      s.created_at,
      CASE WHEN v_has_geo THEN public.pls_haversine_km(v_lat, v_lng, s.lat, s.lng) END AS distance_km,
      CASE
        WHEN v_text_mode = 'literal' AND v_q <> ''
          THEN GREATEST(
            public.pls_field_rank(v_q, v_q_re, s.name),
            public.pls_field_rank(v_q, v_q_re, s.city),
            public.pls_field_rank(v_q, v_q_re, s.location)
          )
        WHEN v_text_mode = 'concept'
          THEN (
            SELECT COALESCE(MAX(GREATEST(
              public.pls_field_rank(t.q, t.re, s.name),
              public.pls_field_rank(t.q, t.re, s.city),
              public.pls_field_rank(t.q, t.re, s.location)
            )), 0)
            FROM unnest(v_terms, v_term_res) AS t(q, re)
          )
        ELSE 0
      END AS text_rank
    FROM public.public_listing_search s
    WHERE s.family = 'development'
      AND (v_slug IS NULL OR lower(s.slug) = v_slug)
      AND (
        v_pat IS NULL
        OR s.name ILIKE v_pat OR s.city ILIKE v_pat OR s.location ILIKE v_pat
        OR (v_text_mode = 'ilike' AND s.developer_name ILIKE v_pat)
      )
      AND (
        v_text_mode <> 'concept'
        OR s.type_key = ANY (v_concept_types)
        OR (
          v_terms_any IS NOT NULL
          AND lower(concat_ws(chr(31), s.name, s.city, s.location)) ~ v_terms_any
        )
      )
      AND (v_place IS NULL OR s.place_slug = v_place)
      AND (
        NOT v_has_geo
        OR (
          s.lat IS NOT NULL AND s.lng IS NOT NULL
          AND s.lat BETWEEN v_lat - v_radius / 111.0 AND v_lat + v_radius / 111.0
          AND public.pls_haversine_km(v_lat, v_lng, s.lat, s.lng) <= v_radius
        )
      )
      AND (
        NOT v_has_bbox
        OR (
          s.lat IS NOT NULL AND s.lng IS NOT NULL
          AND s.lat BETWEEN v_sw_lat AND v_ne_lat
          AND CASE WHEN v_sw_lng <= v_ne_lng
            THEN s.lng BETWEEN v_sw_lng AND v_ne_lng
            ELSE s.lng >= v_sw_lng OR s.lng <= v_ne_lng
          END
        )
      )
  ),
  flags AS MATERIALIZED (
    SELECT
      b.*,
      (cardinality(v_types) = 0 OR b.type_key = ANY (v_types)) AS m_type,
      (cardinality(v_cities) = 0 OR lower(b.city) = ANY (v_cities)) AS m_city,
      (cardinality(v_developers) = 0 OR lower(b.developer_name) = ANY (v_developers)) AS m_developer,
      ((v_min IS NULL OR b.price_max >= v_min) AND (v_max IS NULL OR b.price <= v_max)) AS m_price
    FROM base b
  ),
  hits AS (
    SELECT * FROM flags WHERE m_type AND m_city AND m_developer AND m_price
  ),
  page AS (
    SELECT id, distance_km
    FROM hits
    ORDER BY
      CASE WHEN v_order = 'nearest' THEN distance_km END ASC NULLS LAST,
      CASE WHEN v_order = 'rank' THEN text_rank END DESC,
      CASE WHEN v_order IN ('recommended', 'newest') THEN created_at END DESC,
      CASE WHEN v_order IN ('recommended', 'name', 'rank', 'nearest') THEN lower(name) END ASC,
      distance_km ASC NULLS LAST,
      id
    LIMIT v_limit OFFSET v_offset
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM hits),
    'ids', COALESCE((SELECT jsonb_agg(id) FROM page), '[]'::jsonb),
    'facets', CASE WHEN v_facets THEN jsonb_build_object(
      'types', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('value', v, 'count', c) ORDER BY c DESC, v)
        FROM (
          SELECT public.pls_trim(type_key) AS v, count(*) AS c FROM flags
          WHERE m_city AND m_developer AND m_price AND public.pls_trim(type_key) <> ''
          GROUP BY public.pls_trim(type_key)
        ) x
      ), '[]'::jsonb),
      'cities', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('value', v, 'count', c) ORDER BY c DESC, v)
        FROM (
          SELECT public.pls_trim(city) AS v, count(*) AS c FROM flags
          WHERE m_type AND m_developer AND m_price AND public.pls_trim(COALESCE(city, '')) <> ''
          GROUP BY public.pls_trim(city)
        ) x
      ), '[]'::jsonb),
      'price', (
        SELECT jsonb_build_object('min', COALESCE(min(price), 0), 'max', COALESCE(max(price), 0))
        FROM flags WHERE m_type AND m_city AND m_developer
      ),
      'developers', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('value', v, 'count', c) ORDER BY c DESC, v)
        FROM (
          SELECT public.pls_trim(developer_name) AS v, count(*) AS c FROM flags
          WHERE m_type AND m_city AND m_price AND public.pls_trim(COALESCE(developer_name, '')) <> ''
          GROUP BY public.pls_trim(developer_name)
        ) x
      ), '[]'::jsonb)
    ) END,
    'distances', CASE WHEN v_has_geo THEN COALESCE((
      SELECT jsonb_object_agg(id::text, distance_km) FROM page
    ), '{}'::jsonb) END
  )
  INTO result;

  RETURN result;
END;
$$;


ALTER FUNCTION "public"."search_public_developments"("p" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."search_public_parkings"("p" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_text_mode text := COALESCE(p ->> 'textMode', 'none');
  v_q text := lower(public.pls_trim(COALESCE(p ->> 'q', '')));
  v_pat text;
  v_terms text[] := ARRAY(
    SELECT DISTINCT lower(public.pls_trim(x))
    FROM unnest(public.pls_jsonb_text_array(p -> 'terms')) AS x
    WHERE public.pls_trim(x) <> ''
  );
  v_term_res text[];
  v_terms_any text;
  v_q_re text;
  v_locations text[] := public.pls_jsonb_text_array(p -> 'locations');
  v_towers text[] := ARRAY(SELECT lower(x) FROM unnest(public.pls_jsonb_text_array(p -> 'towers')) AS x);
  v_dev_slug text := NULLIF(lower(public.pls_trim(COALESCE(p ->> 'developmentSlug', ''))), '');
  v_min double precision := (p ->> 'minPrice')::double precision;
  v_max double precision := (p ->> 'maxPrice')::double precision;
  v_place text := NULLIF(lower(public.pls_trim(COALESCE(p ->> 'placeSlug', ''))), '');
  v_lat double precision := (p ->> 'lat')::double precision;
  v_lng double precision := (p ->> 'lng')::double precision;
  v_radius double precision := COALESCE((p ->> 'radiusKm')::double precision, 120);
  v_sw_lat double precision := (p ->> 'swLat')::double precision;
  v_sw_lng double precision := (p ->> 'swLng')::double precision;
  v_ne_lat double precision := (p ->> 'neLat')::double precision;
  v_ne_lng double precision := (p ->> 'neLng')::double precision;
  v_check_in date := (p ->> 'checkIn')::date;
  v_check_out date := (p ->> 'checkOut')::date;
  -- Flexible dates: also match a stay of the same length shifted up to N days either way.
  v_flex integer := LEAST(GREATEST(COALESCE((p ->> 'flexDays')::integer, 0), 0), 14);
  v_today date := (now() AT TIME ZONE 'Asia/Manila')::date;
  v_order text := COALESCE(p ->> 'order', 'tower');
  v_limit integer := LEAST(GREATEST(COALESCE((p ->> 'limit')::integer, 24), 0), 500);
  v_offset integer := GREATEST(COALESCE((p ->> 'offset')::integer, 0), 0);
  v_facets boolean := COALESCE((p ->> 'facets')::boolean, false);
  v_has_geo boolean;
  v_has_bbox boolean;
  v_has_dates boolean;
  result jsonb;
BEGIN
  v_has_geo := v_lat IS NOT NULL AND v_lng IS NOT NULL;
  v_has_bbox := v_sw_lat IS NOT NULL AND v_sw_lng IS NOT NULL AND v_ne_lat IS NOT NULL AND v_ne_lng IS NOT NULL;
  v_has_dates := v_check_in IS NOT NULL AND v_check_out IS NOT NULL AND v_check_in < v_check_out;
  IF v_text_mode IN ('ilike', 'literal') AND v_q <> '' THEN
    v_pat := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  END IF;
  v_q_re := public.pls_token_regex(v_q);
  v_term_res := ARRAY(SELECT public.pls_token_regex(t) FROM unnest(v_terms) WITH ORDINALITY AS u(t, ord) ORDER BY ord);
  -- One alternation regex = "any term is a substring of any field" (JS matchesExpandedTerms).
  v_terms_any := CASE WHEN cardinality(v_terms) > 0
    THEN '(' || array_to_string(ARRAY(SELECT public.pls_regex_escape(t) FROM unnest(v_terms) AS t), '|') || ')'
  END;

  WITH base AS MATERIALIZED (
    SELECT
      s.id,
      s.name,
      s.type_key,
      s.tower,
      s.price,
      s.created_at,
      CASE WHEN v_has_geo THEN public.pls_haversine_km(v_lat, v_lng, s.lat, s.lng) END AS distance_km,
      CASE
        WHEN v_text_mode = 'literal' AND v_q <> ''
          THEN GREATEST(
            public.pls_field_rank(v_q, v_q_re, s.name),
            public.pls_field_rank(v_q, v_q_re, s.residence_name),
            public.pls_field_rank(v_q, v_q_re, s.tower),
            public.pls_field_rank(v_q, v_q_re, s.city)
          )
        WHEN v_text_mode = 'concept'
          THEN (
            SELECT COALESCE(MAX(GREATEST(
              public.pls_field_rank(t.q, t.re, s.name),
              public.pls_field_rank(t.q, t.re, s.residence_name),
              public.pls_field_rank(t.q, t.re, s.tower),
              public.pls_field_rank(t.q, t.re, s.city)
            )), 0)
            FROM unnest(v_terms, v_term_res) AS t(q, re)
          )
        ELSE 0
      END AS text_rank
    FROM public.public_listing_search s
    LEFT JOIN (
      SELECT DISTINCT ON (lower(public.pls_trim(d.name)))
        lower(public.pls_trim(d.name)) AS name_key, d.slug
      FROM public.developments d
      WHERE d.status = 'ACTIVE'
      ORDER BY lower(public.pls_trim(d.name)), d.id DESC
    ) dev ON dev.name_key = s.residence_key
    WHERE s.family = 'parking'
      AND (v_dev_slug IS NULL OR lower(COALESCE(dev.slug, s.residence_slug)) = v_dev_slug)
      AND (
        v_pat IS NULL
        OR s.name ILIKE v_pat OR s.residence_name ILIKE v_pat OR s.tower ILIKE v_pat
        OR (v_text_mode = 'ilike' AND s.slot_label ILIKE v_pat)
        OR (v_text_mode = 'literal' AND s.city ILIKE v_pat)
      )
      AND (
        v_text_mode <> 'concept'
        OR (
          v_terms_any IS NOT NULL
          AND lower(concat_ws(chr(31), s.name, s.residence_name, s.tower, s.city)) ~ v_terms_any
        )
      )
      AND (v_place IS NULL OR s.place_slug = v_place)
      AND (
        NOT v_has_geo
        OR (
          s.lat IS NOT NULL AND s.lng IS NOT NULL
          AND s.lat BETWEEN v_lat - v_radius / 111.0 AND v_lat + v_radius / 111.0
          AND public.pls_haversine_km(v_lat, v_lng, s.lat, s.lng) <= v_radius
        )
      )
      AND (
        NOT v_has_bbox
        OR (
          s.lat IS NOT NULL AND s.lng IS NOT NULL
          AND s.lat BETWEEN v_sw_lat AND v_ne_lat
          AND CASE WHEN v_sw_lng <= v_ne_lng
            THEN s.lng BETWEEN v_sw_lng AND v_ne_lng
            ELSE s.lng >= v_sw_lng OR s.lng <= v_ne_lng
          END
        )
      )
      AND (
        NOT v_has_dates
        OR EXISTS (
          SELECT 1
          FROM generate_series(-v_flex, v_flex) AS shift(d)
          WHERE (shift.d = 0 OR v_check_in + shift.d >= v_today)
            AND NOT EXISTS (
              SELECT 1 FROM public.guest_submissions g
              WHERE g.parking_id = s.id
                AND g.status <> 'CANCELLED'
                AND public.pls_flexible_date(g.parking_check_in_date) < v_check_out + shift.d
                AND public.pls_flexible_date(g.parking_check_out_date) > v_check_in + shift.d
            )
            AND NOT EXISTS (
              SELECT 1 FROM public.parking_blocked_dates b
              WHERE b.parking_id = s.id
                AND b.start_date < v_check_out + shift.d
                AND b.end_date > v_check_in + shift.d
            )
        )
      )
  ),
  flags AS MATERIALIZED (
    SELECT
      b.*,
      (cardinality(v_locations) = 0 OR b.type_key = ANY (v_locations)) AS m_location,
      (cardinality(v_towers) = 0 OR (b.tower IS NOT NULL AND lower(b.tower) = ANY (v_towers))) AS m_tower,
      ((v_min IS NULL OR b.price >= v_min) AND (v_max IS NULL OR b.price <= v_max)) AS m_price
    FROM base b
  ),
  hits AS (
    SELECT * FROM flags WHERE m_location AND m_tower AND m_price
  ),
  page AS (
    SELECT id, distance_km
    FROM hits
    ORDER BY
      CASE WHEN v_order = 'nearest' THEN distance_km END ASC NULLS LAST,
      CASE WHEN v_order = 'rank' THEN text_rank END DESC,
      CASE WHEN v_order = 'tower' THEN COALESCE(tower, '') END ASC,
      CASE WHEN v_order = 'tower' THEN price END ASC,
      lower(name) ASC,
      distance_km ASC NULLS LAST,
      id
    LIMIT v_limit OFFSET v_offset
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM hits),
    'ids', COALESCE((SELECT jsonb_agg(id) FROM page), '[]'::jsonb),
    'facets', CASE WHEN v_facets THEN jsonb_build_object(
      'locations', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('value', type_key, 'count', c) ORDER BY c DESC, type_key)
        FROM (
          SELECT type_key, count(*) AS c FROM flags
          WHERE m_tower AND m_price AND public.pls_trim(COALESCE(type_key, '')) <> ''
          GROUP BY type_key
        ) x
      ), '[]'::jsonb),
      'towers', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('value', v, 'count', c) ORDER BY c DESC, v)
        FROM (
          SELECT public.pls_trim(tower) AS v, count(*) AS c FROM flags
          WHERE m_location AND m_price AND type_key = 'inside_tower'
            AND public.pls_trim(COALESCE(tower, '')) <> ''
          GROUP BY public.pls_trim(tower)
        ) x
      ), '[]'::jsonb),
      'price', (
        SELECT jsonb_build_object('min', COALESCE(min(price), 0), 'max', COALESCE(max(price), 0))
        FROM flags WHERE m_location AND m_tower
      )
    ) END,
    'distances', CASE WHEN v_has_geo THEN COALESCE((
      SELECT jsonb_object_agg(id::text, distance_km) FROM page
    ), '{}'::jsonb) END
  )
  INTO result;

  RETURN result;
END;
$$;


ALTER FUNCTION "public"."search_public_parkings"("p" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."search_public_properties"("p" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_text_mode text := COALESCE(p ->> 'textMode', 'none');
  v_q text := lower(public.pls_trim(COALESCE(p ->> 'q', '')));
  v_pat text;
  v_terms text[] := ARRAY(
    SELECT DISTINCT lower(public.pls_trim(x))
    FROM unnest(public.pls_jsonb_text_array(p -> 'terms')) AS x
    WHERE public.pls_trim(x) <> ''
  );
  v_term_res text[];
  v_terms_any text;
  v_q_re text;
  v_concept_types text[] := ARRAY(SELECT upper(x) FROM unnest(public.pls_jsonb_text_array(p -> 'conceptTypes')) AS x);
  v_types text[] := ARRAY(SELECT lower(x) FROM unnest(public.pls_jsonb_text_array(p -> 'types')) AS x);
  v_amenities text[] := ARRAY(SELECT public.pls_trim(x) FROM unnest(public.pls_jsonb_text_array(p -> 'amenities')) AS x);
  v_devs text[] := ARRAY(SELECT lower(x) FROM unnest(public.pls_jsonb_text_array(p -> 'developments')) AS x);
  v_min double precision := (p ->> 'minPrice')::double precision;
  v_max double precision := (p ->> 'maxPrice')::double precision;
  v_bed double precision := (p ->> 'bedrooms')::double precision;
  v_guests integer := COALESCE((p ->> 'guests')::integer, 0);
  v_place text := NULLIF(lower(public.pls_trim(COALESCE(p ->> 'placeSlug', ''))), '');
  v_lat double precision := (p ->> 'lat')::double precision;
  v_lng double precision := (p ->> 'lng')::double precision;
  v_radius double precision := COALESCE((p ->> 'radiusKm')::double precision, 120);
  v_sw_lat double precision := (p ->> 'swLat')::double precision;
  v_sw_lng double precision := (p ->> 'swLng')::double precision;
  v_ne_lat double precision := (p ->> 'neLat')::double precision;
  v_ne_lng double precision := (p ->> 'neLng')::double precision;
  v_check_in date := (p ->> 'checkIn')::date;
  v_check_out date := (p ->> 'checkOut')::date;
  -- Flexible dates: also match a stay of the same length shifted up to N days either way.
  v_flex integer := LEAST(GREATEST(COALESCE((p ->> 'flexDays')::integer, 0), 0), 14);
  v_today date := (now() AT TIME ZONE 'Asia/Manila')::date;
  v_order text := COALESCE(p ->> 'order', 'recommended');
  v_limit integer := LEAST(GREATEST(COALESCE((p ->> 'limit')::integer, 24), 0), 500);
  v_offset integer := GREATEST(COALESCE((p ->> 'offset')::integer, 0), 0);
  v_facets boolean := COALESCE((p ->> 'facets')::boolean, false);
  v_has_geo boolean;
  v_has_bbox boolean;
  v_has_dates boolean;
  result jsonb;
BEGIN
  v_has_geo := v_lat IS NOT NULL AND v_lng IS NOT NULL;
  v_has_bbox := v_sw_lat IS NOT NULL AND v_sw_lng IS NOT NULL AND v_ne_lat IS NOT NULL AND v_ne_lng IS NOT NULL;
  v_has_dates := v_check_in IS NOT NULL AND v_check_out IS NOT NULL AND v_check_in < v_check_out;
  IF v_text_mode IN ('ilike', 'literal') AND v_q <> '' THEN
    v_pat := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  END IF;
  v_q_re := public.pls_token_regex(v_q);
  v_term_res := ARRAY(SELECT public.pls_token_regex(t) FROM unnest(v_terms) WITH ORDINALITY AS u(t, ord) ORDER BY ord);
  -- One alternation regex = "any term is a substring of any field" (JS matchesExpandedTerms).
  v_terms_any := CASE WHEN cardinality(v_terms) > 0
    THEN '(' || array_to_string(ARRAY(SELECT public.pls_regex_escape(t) FROM unnest(v_terms) AS t), '|') || ')'
  END;

  WITH base AS MATERIALIZED (
    SELECT
      s.id,
      s.name,
      s.type_key,
      s.price,
      s.bedrooms,
      s.amenity_ids,
      s.rating,
      s.review_count,
      s.created_at,
      dev.slug AS dev_slug,
      dev.name AS dev_name,
      CASE WHEN v_has_geo THEN public.pls_haversine_km(v_lat, v_lng, s.lat, s.lng) END AS distance_km,
      CASE
        WHEN v_text_mode = 'literal' AND v_q <> ''
          THEN GREATEST(
            public.pls_field_rank(v_q, v_q_re, s.name),
            public.pls_field_rank(v_q, v_q_re, s.city),
            public.pls_field_rank(v_q, v_q_re, s.residence_name)
          )
        WHEN v_text_mode = 'concept'
          THEN (
            SELECT COALESCE(MAX(GREATEST(
              public.pls_field_rank(t.q, t.re, s.name),
              public.pls_field_rank(t.q, t.re, s.city),
              public.pls_field_rank(t.q, t.re, s.residence_name),
              (SELECT COALESCE(MAX(public.pls_field_rank(t.q, t.re, a)), 0) FROM unnest(s.amenity_ids) AS a)
            )), 0)
            FROM unnest(v_terms, v_term_res) AS t(q, re)
          )
        ELSE 0
      END AS text_rank
    FROM public.public_listing_search s
    LEFT JOIN (
      SELECT DISTINCT ON (lower(public.pls_trim(d.name)))
        lower(public.pls_trim(d.name)) AS name_key, d.slug, d.name
      FROM public.developments d
      WHERE d.status = 'ACTIVE'
      ORDER BY lower(public.pls_trim(d.name)), d.id DESC
    ) dev ON dev.name_key = s.residence_key
    WHERE s.family = 'property'
      AND (v_pat IS NULL OR s.name ILIKE v_pat OR s.city ILIKE v_pat OR s.residence_name ILIKE v_pat)
      AND (
        v_text_mode <> 'concept'
        OR upper(s.type_key) = ANY (v_concept_types)
        OR (
          v_terms_any IS NOT NULL
          AND lower(concat_ws(chr(31), s.name, s.city, s.residence_name, array_to_string(s.amenity_ids, chr(31)))) ~ v_terms_any
        )
      )
      AND (v_place IS NULL OR s.place_slug = v_place)
      AND (v_guests <= 0 OR s.capacity IS NULL OR s.capacity >= v_guests)
      AND (
        NOT v_has_geo
        OR (
          s.lat IS NOT NULL AND s.lng IS NOT NULL
          AND s.lat BETWEEN v_lat - v_radius / 111.0 AND v_lat + v_radius / 111.0
          AND public.pls_haversine_km(v_lat, v_lng, s.lat, s.lng) <= v_radius
        )
      )
      AND (
        NOT v_has_bbox
        OR (
          s.lat IS NOT NULL AND s.lng IS NOT NULL
          AND s.lat BETWEEN v_sw_lat AND v_ne_lat
          AND CASE WHEN v_sw_lng <= v_ne_lng
            THEN s.lng BETWEEN v_sw_lng AND v_ne_lng
            ELSE s.lng >= v_sw_lng OR s.lng <= v_ne_lng
          END
        )
      )
      AND (
        NOT v_has_dates
        OR EXISTS (
          SELECT 1
          FROM generate_series(-v_flex, v_flex) AS shift(d)
          WHERE (shift.d = 0 OR v_check_in + shift.d >= v_today)
            AND NOT EXISTS (
              SELECT 1 FROM public.guest_submissions g
              WHERE g.property_id = s.id
                AND g.status <> 'CANCELLED'
                AND g.check_in_date_sql < v_check_out + shift.d
                AND g.check_out_date_sql > v_check_in + shift.d
            )
            AND NOT EXISTS (
              SELECT 1 FROM public.property_blocked_dates b
              WHERE b.property_id = s.id
                AND b.start_date < v_check_out + shift.d
                AND b.end_date > v_check_in + shift.d
            )
        )
      )
  ),
  flags AS MATERIALIZED (
    SELECT
      b.*,
      (cardinality(v_types) = 0 OR b.type_key = ANY (v_types)) AS m_type,
      ((v_min IS NULL OR b.price >= v_min) AND (v_max IS NULL OR b.price <= v_max)) AS m_price,
      (
        v_bed IS NULL
        OR (b.bedrooms IS NOT NULL AND CASE WHEN v_bed >= 5 THEN b.bedrooms >= 5 ELSE b.bedrooms = v_bed END)
      ) AS m_bed,
      (cardinality(v_amenities) = 0 OR b.amenity_ids @> v_amenities) AS m_amen,
      (cardinality(v_devs) = 0 OR lower(b.dev_slug) = ANY (v_devs)) AS m_dev
    FROM base b
  ),
  hits AS (
    SELECT * FROM flags WHERE m_type AND m_price AND m_bed AND m_amen AND m_dev
  ),
  page AS (
    SELECT id, distance_km
    FROM hits
    ORDER BY
      CASE WHEN v_order = 'nearest' THEN distance_km END ASC NULLS LAST,
      CASE WHEN v_order = 'rank' THEN text_rank END DESC,
      CASE WHEN v_order IN ('recommended', 'rating') THEN COALESCE(rating, 0) END DESC,
      CASE WHEN v_order IN ('recommended', 'rating', 'reviews') THEN review_count END DESC,
      CASE WHEN v_order = 'reviews' THEN COALESCE(rating, 0) END DESC,
      CASE WHEN v_order = 'newest' THEN created_at END DESC,
      CASE WHEN v_order IN ('recommended', 'name', 'rank', 'nearest') THEN lower(name) END ASC,
      distance_km ASC NULLS LAST,
      id
    LIMIT v_limit OFFSET v_offset
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM hits),
    'ids', COALESCE((SELECT jsonb_agg(id) FROM page), '[]'::jsonb),
    'facets', CASE WHEN v_facets THEN jsonb_build_object(
      'types', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('value', type_key, 'count', c) ORDER BY c DESC, type_key)
        FROM (
          SELECT type_key, count(*) AS c FROM flags
          WHERE m_price AND m_bed AND m_amen AND m_dev AND public.pls_trim(type_key) <> ''
          GROUP BY type_key
        ) x
      ), '[]'::jsonb),
      'price', (
        SELECT jsonb_build_object('min', COALESCE(min(price), 0), 'max', COALESCE(max(price), 0))
        FROM flags WHERE m_type AND m_bed AND m_amen AND m_dev
      ),
      'bedrooms', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('value', v, 'count', c) ORDER BY v)
        FROM (
          SELECT floor(bedrooms)::integer AS v, count(*) AS c FROM flags
          WHERE m_type AND m_price AND m_amen AND m_dev AND bedrooms IS NOT NULL
          GROUP BY floor(bedrooms)::integer
        ) x
      ), '[]'::jsonb),
      'amenities', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('id', a, 'count', c) ORDER BY c DESC, a)
        FROM (
          SELECT a, count(*) AS c FROM hits, unnest(amenity_ids) AS a GROUP BY a
        ) x
      ), '[]'::jsonb),
      'developments', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('slug', slug, 'name', name, 'count', c) ORDER BY c DESC, name)
        FROM (
          SELECT max(dev_slug) AS slug, max(dev_name) AS name, count(*) AS c FROM flags
          WHERE m_type AND m_price AND m_bed AND m_amen AND dev_slug IS NOT NULL
          GROUP BY lower(dev_slug)
        ) x
      ), '[]'::jsonb)
    ) END,
    'distances', CASE WHEN v_has_geo THEN COALESCE((
      SELECT jsonb_object_agg(id::text, distance_km) FROM page
    ), '{}'::jsonb) END
  )
  INTO result;

  RETURN result;
END;
$$;


ALTER FUNCTION "public"."search_public_properties"("p" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_booking_cancellation_requests_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  new.updated_at = now();
  RETURN new;
END;
$$;


ALTER FUNCTION "public"."set_booking_cancellation_requests_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_booking_refunds_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  new.updated_at = now();
  RETURN new;
END;
$$;


ALTER FUNCTION "public"."set_booking_refunds_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_org_setup_guide_state"("p_org_id" "uuid", "p_patch" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_settings jsonb;
  v_guide jsonb;
  v_patch jsonb;
BEGIN
  IF p_org_id IS NULL THEN
    RAISE EXCEPTION 'org id is required';
  END IF;

  v_patch := COALESCE(p_patch, '{}'::jsonb);
  IF jsonb_typeof(v_patch) <> 'object' THEN
    RAISE EXCEPTION 'patch must be a json object';
  END IF;

  SELECT COALESCE(settings, '{}'::jsonb)
  INTO v_settings
  FROM public.organizations
  WHERE id = p_org_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'organization not found';
  END IF;

  v_guide := COALESCE(v_settings->'setupGuide', '{}'::jsonb);
  IF jsonb_typeof(v_guide) <> 'object' THEN
    v_guide := '{}'::jsonb;
  END IF;

  -- Top-level key merge: arrays/scalars in the patch replace; sibling settings keys untouched.
  v_guide := v_guide || v_patch;
  v_settings := jsonb_set(v_settings, '{setupGuide}', v_guide, true);

  UPDATE public.organizations
  SET
    settings = v_settings,
    updated_at = now()
  WHERE id = p_org_id;

  RETURN v_guide;
END;
$$;


ALTER FUNCTION "public"."set_org_setup_guide_state"("p_org_id" "uuid", "p_patch" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."set_org_setup_guide_state"("p_org_id" "uuid", "p_patch" "jsonb") IS 'Atomically merges a patch into organizations.settings.setupGuide without clobbering sibling settings keys.';



CREATE OR REPLACE FUNCTION "public"."social_messages_touch_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."social_messages_touch_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."super_admin_ai_usage_by_plan"("p_since" timestamp with time zone, "p_month_start" "date") RETURNS TABLE("plan_id" "uuid", "org_count" bigint, "active_orgs" bigint, "calls" bigint, "credits" numeric, "cost_usd" numeric, "month_credits" numeric, "orgs_at_allowance" bigint)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  WITH default_plan AS (
    SELECT COALESCE(
      (SELECT p.id FROM public.pricing_plans p WHERE p.is_default AND p.is_active LIMIT 1),
      (SELECT p.id FROM public.pricing_plans p WHERE p.code = 'free' LIMIT 1)
    ) AS id
  ),
  org_plan AS (
    SELECT o.id AS organization_id, COALESCE(s.plan_id, (SELECT id FROM default_plan)) AS plan_id
    FROM public.organizations o
    LEFT JOIN LATERAL (
      SELECT s.plan_id
      FROM public.org_subscriptions s
      WHERE s.organization_id = o.id
        AND s.status IN ('active', 'trialing', 'past_due', 'suspended')
      ORDER BY (s.status = 'suspended'), s.created_at DESC
      LIMIT 1
    ) s ON TRUE
  ),
  ranged AS (
    SELECT
      e.organization_id,
      COUNT(*) AS calls,
      COALESCE(SUM(e.credits_consumed), 0) AS credits,
      COALESCE(SUM(e.estimated_cost_usd), 0) AS cost_usd
    FROM public.ai_platform_usage_events e
    WHERE e.created_at >= p_since
      AND e.organization_id IS NOT NULL
      AND e.status IS DISTINCT FROM 'error'
    GROUP BY e.organization_id
  ),
  month AS (
    SELECT d.organization_id, COALESCE(SUM(d.credits_consumed), 0) AS credits
    FROM public.ai_platform_usage_daily d
    WHERE d.usage_date >= p_month_start
    GROUP BY d.organization_id
  )
  SELECT
    op.plan_id,
    COUNT(*),
    COUNT(r.organization_id),
    COALESCE(SUM(r.calls), 0)::BIGINT,
    COALESCE(SUM(r.credits), 0),
    COALESCE(SUM(r.cost_usd), 0),
    COALESCE(SUM(m.credits), 0),
    COUNT(*) FILTER (
      WHERE COALESCE((p.features ->> 'aiMonthlyCreditAllowance')::NUMERIC, 0) > 0
        AND COALESCE(m.credits, 0) >= (p.features ->> 'aiMonthlyCreditAllowance')::NUMERIC
    )
  FROM org_plan op
  JOIN public.pricing_plans p ON p.id = op.plan_id
  LEFT JOIN ranged r ON r.organization_id = op.organization_id
  LEFT JOIN month m ON m.organization_id = op.organization_id
  GROUP BY op.plan_id;
$$;


ALTER FUNCTION "public"."super_admin_ai_usage_by_plan"("p_since" timestamp with time zone, "p_month_start" "date") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."super_admin_ai_usage_daily"("p_since" "date") RETURNS TABLE("usage_date" "date", "call_count" bigint, "cost_usd" numeric)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  SELECT d.usage_date, SUM(d.call_count)::BIGINT, COALESCE(SUM(d.estimated_cost_usd), 0)
  FROM public.ai_platform_usage_daily d
  WHERE d.usage_date >= p_since
  GROUP BY d.usage_date
  ORDER BY d.usage_date;
$$;


ALTER FUNCTION "public"."super_admin_ai_usage_daily"("p_since" "date") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."super_admin_ai_usage_features"("p_since" timestamp with time zone) RETURNS TABLE("feature" "text", "calls" bigint, "errors" bigint, "fallbacks" bigint, "cache_hits" bigint, "cost_usd" numeric, "credits" numeric, "latency_p50_ms" integer, "latency_p95_ms" integer)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  SELECT
    COALESCE(NULLIF(e.feature, ''), 'other'),
    COUNT(*) FILTER (WHERE e.status IS DISTINCT FROM 'error'),
    COUNT(*) FILTER (WHERE e.status = 'error'),
    COUNT(*) FILTER (WHERE e.status IS DISTINCT FROM 'error' AND e.fallback_used IS TRUE),
    COUNT(*) FILTER (WHERE e.status IS DISTINCT FROM 'error' AND e.cache_hit IS TRUE),
    COALESCE(SUM(e.estimated_cost_usd) FILTER (WHERE e.status IS DISTINCT FROM 'error'), 0),
    COALESCE(SUM(e.credits_consumed) FILTER (WHERE e.status IS DISTINCT FROM 'error'), 0),
    (percentile_disc(0.5) WITHIN GROUP (ORDER BY e.latency_ms)
      FILTER (WHERE e.status IS DISTINCT FROM 'error' AND e.latency_ms > 0))::INT,
    (percentile_disc(0.95) WITHIN GROUP (ORDER BY e.latency_ms)
      FILTER (WHERE e.status IS DISTINCT FROM 'error' AND e.latency_ms > 0))::INT
  FROM public.ai_platform_usage_events e
  WHERE e.created_at >= p_since
  GROUP BY 1;
$$;


ALTER FUNCTION "public"."super_admin_ai_usage_features"("p_since" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."super_admin_ai_usage_top_orgs"("p_since" timestamp with time zone, "p_month_start" "date", "p_today" "date", "p_limit" integer DEFAULT 25) RETURNS TABLE("organization_id" "uuid", "calls" bigint, "cost_usd" numeric, "credits" numeric, "month_calls" bigint, "today_calls" bigint)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  WITH ranged AS (
    SELECT
      e.organization_id,
      COUNT(*) AS calls,
      COALESCE(SUM(e.estimated_cost_usd), 0) AS cost_usd,
      COALESCE(SUM(e.credits_consumed), 0) AS credits
    FROM public.ai_platform_usage_events e
    WHERE e.created_at >= p_since
      AND e.organization_id IS NOT NULL
      AND e.status IS DISTINCT FROM 'error'
    GROUP BY e.organization_id
    ORDER BY cost_usd DESC
    LIMIT LEAST(GREATEST(p_limit, 1), 100)
  )
  SELECT
    r.organization_id,
    r.calls,
    r.cost_usd,
    r.credits,
    COALESCE(SUM(d.call_count) FILTER (WHERE d.usage_date >= p_month_start), 0)::BIGINT,
    COALESCE(SUM(d.call_count) FILTER (WHERE d.usage_date = p_today), 0)::BIGINT
  FROM ranged r
  LEFT JOIN public.ai_platform_usage_daily d
    ON d.organization_id = r.organization_id AND d.usage_date >= p_month_start
  GROUP BY r.organization_id, r.calls, r.cost_usd, r.credits
  ORDER BY r.cost_usd DESC;
$$;


ALTER FUNCTION "public"."super_admin_ai_usage_top_orgs"("p_since" timestamp with time zone, "p_month_start" "date", "p_today" "date", "p_limit" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."super_admin_assistant_latency"("p_since" timestamp with time zone) RETURNS TABLE("dimension" "text", "key" "text", "turns" bigint, "total_p50_ms" integer, "total_p95_ms" integer, "model_p50_ms" integer, "tools_p50_ms" integer, "synth_p50_ms" integer, "guard_p50_ms" integer)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  WITH turns AS (
    SELECT
      COALESCE(NULLIF(m.latency_breakdown->>'primary_module', ''), 'core') AS module,
      COALESCE(NULLIF(m.guard_mode, ''), 'unknown') AS guard_mode,
      NULLIF((m.latency_breakdown->>'total_ms')::NUMERIC, 0) AS total_ms,
      (
        SELECT COALESCE(SUM(v::NUMERIC), 0)
        FROM jsonb_array_elements_text(COALESCE(m.latency_breakdown->'model_ms', '[]'::jsonb)) AS v
      ) AS model_ms,
      (
        SELECT COALESCE(SUM((t->>'ms')::NUMERIC), 0)
        FROM jsonb_array_elements(COALESCE(m.latency_breakdown->'tools_ms', '[]'::jsonb)) AS t
      ) AS tools_ms,
      (m.latency_breakdown->>'synth_ms')::NUMERIC AS synth_ms,
      (m.latency_breakdown->>'guard_ms')::NUMERIC AS guard_ms
    FROM public.ai_dashboard_assistant_messages m
    WHERE m.role = 'assistant'
      AND m.latency_breakdown IS NOT NULL
      AND m.created_at >= p_since
  )
  SELECT
    'module'::TEXT,
    module,
    COUNT(*),
    (percentile_disc(0.5) WITHIN GROUP (ORDER BY total_ms) FILTER (WHERE total_ms IS NOT NULL))::INT,
    (percentile_disc(0.95) WITHIN GROUP (ORDER BY total_ms) FILTER (WHERE total_ms IS NOT NULL))::INT,
    (percentile_disc(0.5) WITHIN GROUP (ORDER BY model_ms))::INT,
    (percentile_disc(0.5) WITHIN GROUP (ORDER BY tools_ms))::INT,
    (percentile_disc(0.5) WITHIN GROUP (ORDER BY synth_ms) FILTER (WHERE synth_ms IS NOT NULL))::INT,
    (percentile_disc(0.5) WITHIN GROUP (ORDER BY guard_ms) FILTER (WHERE guard_ms IS NOT NULL))::INT
  FROM turns
  GROUP BY module
  UNION ALL
  SELECT
    'guard_mode'::TEXT,
    guard_mode,
    COUNT(*),
    (percentile_disc(0.5) WITHIN GROUP (ORDER BY total_ms) FILTER (WHERE total_ms IS NOT NULL))::INT,
    (percentile_disc(0.95) WITHIN GROUP (ORDER BY total_ms) FILTER (WHERE total_ms IS NOT NULL))::INT,
    (percentile_disc(0.5) WITHIN GROUP (ORDER BY model_ms))::INT,
    (percentile_disc(0.5) WITHIN GROUP (ORDER BY tools_ms))::INT,
    (percentile_disc(0.5) WITHIN GROUP (ORDER BY synth_ms) FILTER (WHERE synth_ms IS NOT NULL))::INT,
    (percentile_disc(0.5) WITHIN GROUP (ORDER BY guard_ms) FILTER (WHERE guard_ms IS NOT NULL))::INT
  FROM turns
  GROUP BY guard_mode;
$$;


ALTER FUNCTION "public"."super_admin_assistant_latency"("p_since" timestamp with time zone) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."super_admin_assistant_latency"("p_since" timestamp with time zone) IS 'AI Usage tab: assistant turn latency p50/p95 grouped by primary router module and by guard mode since p_since. Service role only.';



CREATE OR REPLACE FUNCTION "public"."super_admin_assistant_plan_outcomes"("p_since" timestamp with time zone) RETURNS TABLE("status" "text", "plans" bigint, "total_steps" bigint, "failed_steps" bigint)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  SELECT
    p.status,
    COUNT(DISTINCT p.id),
    COUNT(a.id) FILTER (WHERE a.status IN ('executed', 'failed')),
    COUNT(a.id) FILTER (WHERE a.status = 'failed')
  FROM public.ai_dashboard_assistant_action_plans p
  LEFT JOIN public.ai_dashboard_assistant_pending_actions a ON a.plan_id = p.id
  WHERE p.created_at >= p_since
  GROUP BY p.status;
$$;


ALTER FUNCTION "public"."super_admin_assistant_plan_outcomes"("p_since" timestamp with time zone) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."super_admin_assistant_plan_outcomes"("p_since" timestamp with time zone) IS 'AI Usage tab: Phase 3 action-plan outcomes since p_since, grouped by final status (proposed/approved/running/completed/partially_failed/cancelled/expired) — plan count plus step execution/failure counts per status. Service role only.';



CREATE OR REPLACE FUNCTION "public"."super_admin_assistant_turn_telemetry"("p_since" timestamp with time zone) RETURNS TABLE("turns" bigint, "avg_rounds" numeric, "p50_rounds" numeric, "p95_rounds" numeric, "turns_with_plan" bigint, "avg_plan_size" numeric, "completion_miss_turns" bigint, "avg_credits" numeric, "p50_credits" numeric, "p95_credits" numeric)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  WITH turns AS (
    SELECT
      (m.latency_breakdown->>'rounds')::NUMERIC AS rounds,
      (m.latency_breakdown->>'credits_consumed')::NUMERIC AS credits,
      (m.latency_breakdown->>'plan_size')::NUMERIC AS plan_size,
      COALESCE((m.latency_breakdown->>'completion_check_miss')::BOOLEAN, FALSE)
        AS completion_check_miss
    FROM public.ai_dashboard_assistant_messages m
    WHERE m.role = 'assistant'
      AND m.latency_breakdown IS NOT NULL
      AND m.created_at >= p_since
  )
  SELECT
    COUNT(*),
    AVG(rounds),
    (percentile_disc(0.5) WITHIN GROUP (ORDER BY rounds)),
    (percentile_disc(0.95) WITHIN GROUP (ORDER BY rounds)),
    COUNT(*) FILTER (WHERE plan_size IS NOT NULL),
    AVG(plan_size) FILTER (WHERE plan_size IS NOT NULL),
    COUNT(*) FILTER (WHERE completion_check_miss),
    AVG(credits),
    (percentile_disc(0.5) WITHIN GROUP (ORDER BY credits)),
    (percentile_disc(0.95) WITHIN GROUP (ORDER BY credits))
  FROM turns;
$$;


ALTER FUNCTION "public"."super_admin_assistant_turn_telemetry"("p_since" timestamp with time zone) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."super_admin_assistant_turn_telemetry"("p_since" timestamp with time zone) IS 'AI Usage tab: assistant turn-level telemetry since p_since — rounds and credits distribution, how many turns proposed a Phase 3 action plan and its average size, and how many turns hit the Phase 2 completion check (ran out of rounds/budget/deadline/credit ceiling with a declared goal still open). Service role only.';



CREATE OR REPLACE FUNCTION "public"."super_admin_marketing_generation_rollup"("p_since" timestamp with time zone, "p_unbilled_before" timestamp with time zone) RETURNS TABLE("media_type" "text", "quality_tier" "text", "resolution" "text", "job_status" "text", "error_code" "text", "jobs" bigint, "credits" numeric, "cost_usd" numeric, "render_p50_seconds" integer, "render_p95_seconds" integer, "unbilled" bigint)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  SELECT
    j.media_type,
    j.quality_tier,
    CASE WHEN j.media_type = 'video' THEN j.resolution END,
    j.job_status,
    j.error_code,
    COUNT(*),
    COALESCE(SUM(j.credits_consumed), 0),
    COALESCE(SUM(j.estimated_cost_usd), 0),
    (percentile_disc(0.5) WITHIN GROUP (
      ORDER BY EXTRACT(EPOCH FROM (j.completed_at - j.created_at))
    ) FILTER (WHERE j.completed_at IS NOT NULL))::INT,
    (percentile_disc(0.95) WITHIN GROUP (
      ORDER BY EXTRACT(EPOCH FROM (j.completed_at - j.created_at))
    ) FILTER (WHERE j.completed_at IS NOT NULL))::INT,
    COUNT(*) FILTER (
      WHERE j.job_status = 'completed'
        AND j.credits_consumed IS NULL
        AND j.completed_at < p_unbilled_before
    )
  FROM public.marketing_generation_jobs j
  WHERE j.created_at >= p_since
  GROUP BY 1, 2, 3, 4, 5;
$$;


ALTER FUNCTION "public"."super_admin_marketing_generation_rollup"("p_since" timestamp with time zone, "p_unbilled_before" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."super_admin_search_hosts"("search_query" "text" DEFAULT NULL::"text", "page_limit" integer DEFAULT 31, "page_offset" integer DEFAULT 0) RETURNS TABLE("owner_id" "uuid", "full_name" "text", "email" "text", "avatar_url" "text", "organization_count" bigint, "property_count" bigint, "parking_count" bigint, "member_since" timestamp with time zone, "total_count" bigint)
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  WITH escaped_search AS (
    -- Escape ILIKE wildcards (%, _) in the raw query so "50%" or "a_b" search
    -- literally instead of acting as pattern wildcards.
    SELECT
      CASE
        WHEN search_query IS NULL OR TRIM(search_query) = '' THEN NULL
        ELSE
          '%' || REPLACE(REPLACE(REPLACE(TRIM(search_query), '\', '\\'), '%', '\%'), '_', '\_') || '%'
      END AS pattern
  ),
  host_orgs AS (
    SELECT
      o.owner_id,
      COUNT(*) AS organization_count,
      MIN(o.created_at) AS member_since
    FROM public.organizations o
    GROUP BY o.owner_id
  ),
  host_properties AS (
    SELECT o.owner_id, COUNT(p.id) AS property_count
    FROM public.organizations o
    LEFT JOIN public.properties p ON p.organization_id = o.id
    GROUP BY o.owner_id
  ),
  host_parking AS (
    SELECT o.owner_id, COUNT(pk.id) AS parking_count
    FROM public.organizations o
    LEFT JOIN public.parkings pk ON pk.organization_id = o.id
    GROUP BY o.owner_id
  ),
  hosts AS (
    SELECT
      ho.owner_id,
      COALESCE(
        NULLIF(TRIM(u.raw_user_meta_data ->> 'full_name'), ''),
        NULLIF(TRIM(u.raw_user_meta_data ->> 'name'), ''),
        NULLIF(SPLIT_PART(u.email, '@', 1), ''),
        'Host'
      ) AS full_name,
      COALESCE(u.email, '') AS email,
      COALESCE(u.raw_user_meta_data ->> 'avatar_url', u.raw_user_meta_data ->> 'picture') AS avatar_url,
      ho.organization_count,
      COALESCE(hp.property_count, 0) AS property_count,
      COALESCE(hpk.parking_count, 0) AS parking_count,
      ho.member_since
    FROM host_orgs ho
    JOIN auth.users u ON u.id = ho.owner_id
    LEFT JOIN host_properties hp ON hp.owner_id = ho.owner_id
    LEFT JOIN host_parking hpk ON hpk.owner_id = ho.owner_id
  )
  SELECT
    h.owner_id,
    h.full_name,
    h.email,
    h.avatar_url,
    h.organization_count,
    h.property_count,
    h.parking_count,
    h.member_since,
    COUNT(*) OVER () AS total_count
  FROM hosts h, escaped_search
  WHERE
    escaped_search.pattern IS NULL
    OR h.full_name ILIKE escaped_search.pattern ESCAPE '\'
    OR h.email ILIKE escaped_search.pattern ESCAPE '\'
  ORDER BY LOWER(h.full_name) ASC, h.owner_id ASC
  LIMIT GREATEST(page_limit, 0)
  OFFSET GREATEST(page_offset, 0);
$$;


ALTER FUNCTION "public"."super_admin_search_hosts"("search_query" "text", "page_limit" integer, "page_offset" integer) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."super_admin_search_hosts"("search_query" "text", "page_limit" integer, "page_offset" integer) IS 'Super-admin only. Paginated, searchable host list — joins organizations (grouped by owner_id) with auth.users so name/email search can run in SQL instead of loading every host into the edge function.';



CREATE OR REPLACE FUNCTION "public"."sync_activity_log_retention_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  -- 18:00 UTC on the 1st = 02:00 Asia/Manila on the 2nd (offset from the
  -- page-views prune at 17:00 UTC so the two never collide).
  cron_expr text := '0 18 1 * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/activity-log-retention-cron',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'activity_log_retention_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Activity-Log-Retention-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'activity_log_retention_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'pg_cron extension not installed');
  END IF;

  FOR r IN
    SELECT jobname FROM cron.job WHERE jobname = 'activity-log-retention-monthly-manila'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('activity-log-retention-monthly-manila', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_activity_log_retention_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_activity_log_retention_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_activity_log_retention_cron_job"() IS 'Rebuilds the activity-log-retention-monthly-manila cron job. SECURITY DEFINER; service_role only. Requires Vault secrets project_url + anon_key; safe on environments without pg_cron/pg_net/Vault — returns {ok:false, error}.';



CREATE OR REPLACE FUNCTION "public"."sync_analytics_ai_review_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  -- 16:00 UTC Sunday = 00:00 Monday Asia/Manila.
  cron_expr text := '0 16 * * 0';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/analytics-ai-review-cron',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'analytics_ai_review_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Analytics-Ai-Review-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'analytics_ai_review_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'pg_cron extension not installed');
  END IF;

  FOR r IN
    SELECT jobname FROM cron.job WHERE jobname = 'analytics-ai-review-weekly-manila'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('analytics-ai-review-weekly-manila', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_analytics_ai_review_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_analytics_ai_review_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_analytics_ai_review_cron_job"() IS 'Rebuilds the analytics-ai-review-weekly-manila cron job. SECURITY DEFINER; service_role only. Requires Vault secrets project_url + anon_key (see scheduled-jobs-and-testing.md); safe to call on environments missing pg_cron/pg_net/Vault — returns {ok:false, error}.';



CREATE OR REPLACE FUNCTION "public"."sync_calendar_sync_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '*/10 * * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/calendar-sync-cron',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'calendar_sync_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Calendar-Sync-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'calendar_sync_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'pg_cron extension not installed');
  END IF;

  FOR r IN
    SELECT jobname
    FROM cron.job
    WHERE jobname IN ('calendar-sync-every-30m', 'calendar-sync-every-10m')
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('calendar-sync-every-10m', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_calendar_sync_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_calendar_sync_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_calendar_sync_cron_job"() IS 'Rebuilds the calendar-sync-every-10m cron job (was every-30m). SECURITY DEFINER; service_role only. Requires Vault secrets project_url + anon_key (see scheduled-jobs-and-testing.md); safe to call on environments missing pg_cron/pg_net/Vault — returns {ok:false, error}.';



CREATE OR REPLACE FUNCTION "public"."sync_cancellation_refund_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '0 1 * * *'; -- 09:00 Asia/Manila
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/cancellation-refund-cron',
  headers := (
    CASE
      WHEN EXISTS (
        SELECT 1 FROM vault.decrypted_secrets ds
        WHERE ds.name = 'cancellation_refund_cron_secret'
      )
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'x-cancellation-refund-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cancellation_refund_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  FOR r IN
    SELECT jobname FROM cron.job
    WHERE jobname IN ('cancellation-refund-cron-daily', 'cancellation-refund-cron-daily-managed')
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('cancellation-refund-cron-daily-managed', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_cancellation_refund_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_cancellation_refund_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_cancellation_refund_cron_job"() IS 'Rebuilds the daily cancellation-refund-cron job. SECURITY DEFINER; service_role only. Requires Vault secrets project_url, anon_key, and (optional) cancellation_refund_cron_secret.';



CREATE OR REPLACE FUNCTION "public"."sync_contract_expiry_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr TEXT := '0 1 * * *';
  v_cmd_body TEXT := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/contract-expiry-cron',
  headers := jsonb_build_object(
    'Content-Type', 'application/json',
    'Authorization', 'Bearer ' ||
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
    'X-Contract-Expiry-Cron-Secret',
      (SELECT decrypted_secret FROM vault.decrypted_secrets
       WHERE name = 'contract_expiry_cron_secret')
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'pg_cron extension not installed');
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM vault.decrypted_secrets
    WHERE name IN ('project_url', 'anon_key', 'contract_expiry_cron_secret')
    HAVING count(DISTINCT name) = 3
  ) THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'required Vault secrets are not configured'
    );
  END IF;

  FOR r IN
    SELECT jobname
    FROM cron.job
    WHERE jobname = 'contract-expiry-daily-manila'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('contract-expiry-daily-manila', cron_expr, v_cmd_body);
  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_contract_expiry_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_contract_expiry_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_contract_expiry_cron_job"() IS 'Rebuilds the daily Manila listing-contract expiry cron. SECURITY DEFINER; service_role only.';



CREATE OR REPLACE FUNCTION "public"."sync_dashboard_assistant_expire_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '*/5 * * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/dashboard-assistant-expire-pending-actions',
  headers := (
    CASE
      WHEN EXISTS (
        SELECT 1 FROM vault.decrypted_secrets ds
        WHERE ds.name = 'dashboard_assistant_expire_cron_secret'
      )
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Dashboard-Assistant-Expire-Cron-Secret', (
          SELECT decrypted_secret FROM vault.decrypted_secrets
          WHERE name = 'dashboard_assistant_expire_cron_secret'
        )
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'pg_cron extension not installed');
  END IF;

  FOR r IN
    SELECT jobname FROM cron.job WHERE jobname = 'dashboard-assistant-expire-pending-actions-every-5m'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule(
    'dashboard-assistant-expire-pending-actions-every-5m',
    cron_expr,
    v_cmd_body
  );

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_dashboard_assistant_expire_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_dashboard_assistant_expire_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_dashboard_assistant_expire_cron_job"() IS 'Rebuilds the dashboard-assistant-expire-pending-actions-every-5m cron job. SECURITY DEFINER; service_role only. Requires Vault secrets project_url + anon_key; optional dashboard_assistant_expire_cron_secret. Safe when pg_cron/pg_net/Vault are missing.';



CREATE OR REPLACE FUNCTION "public"."sync_identity_purge_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '20 3 * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/identity-captures-purge-cron',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'identity_purge_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Identity-Purge-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'identity_purge_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  FOR r IN
    SELECT jobname FROM cron.job
    WHERE jobname = 'identity-captures-purge-daily'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('identity-captures-purge-daily', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_identity_purge_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_identity_purge_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_identity_purge_cron_job"() IS 'Rebuilds identity-captures-purge-daily cron job. SECURITY DEFINER; service_role only. Requires Vault secrets project_url + anon_key; safe to call on environments without pg_cron/pg_net/Vault (returns {ok:false, error}).';



CREATE OR REPLACE FUNCTION "public"."sync_marketing_ai_sessions_purge_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'pg_temp'
    AS $$
DECLARE
  r RECORD;
  cron_expr text := '27 3 * * *';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'pg_cron extension not installed');
  END IF;

  FOR r IN
    SELECT jobname FROM cron.job WHERE jobname = 'marketing-ai-sessions-purge-daily'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule(
    'marketing-ai-sessions-purge-daily',
    cron_expr,
    'SELECT public.purge_deleted_marketing_ai_sessions();'
  );

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_marketing_ai_sessions_purge_cron_job failed: ' || sqlerrm
    );
END;
$$;


ALTER FUNCTION "public"."sync_marketing_ai_sessions_purge_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_marketing_ai_sessions_purge_cron_job"() IS 'Rebuilds the marketing-ai-sessions-purge-daily cron job (03:27 UTC). SECURITY DEFINER; service_role only. Safe when pg_cron is missing.';



CREATE OR REPLACE FUNCTION "public"."sync_marketing_generation_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '* * * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/marketing-generation-sweeper',
  headers := (
    CASE
      WHEN EXISTS (
        SELECT 1 FROM vault.decrypted_secrets ds
        WHERE ds.name = 'marketing_generation_cron_secret'
      )
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Marketing-Generation-Cron-Secret', (
          SELECT decrypted_secret FROM vault.decrypted_secrets
          WHERE name = 'marketing_generation_cron_secret'
        )
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'pg_cron extension not installed');
  END IF;

  FOR r IN
    SELECT jobname FROM cron.job WHERE jobname = 'marketing-generation-sweeper-every-1m'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule(
    'marketing-generation-sweeper-every-1m',
    cron_expr,
    v_cmd_body
  );

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_marketing_generation_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_marketing_generation_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_marketing_generation_cron_job"() IS 'Rebuilds the marketing-generation-sweeper-every-1m cron job. SECURITY DEFINER; service_role only. Requires Vault secrets project_url + anon_key; optional marketing_generation_cron_secret. Safe when pg_cron/pg_net/Vault are missing.';



CREATE OR REPLACE FUNCTION "public"."sync_marketing_media_sweeper_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '*/30 * * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/marketing-media-sweeper',
  headers := (
    CASE
      WHEN EXISTS (
        SELECT 1 FROM vault.decrypted_secrets ds
        WHERE ds.name = 'marketing_generation_cron_secret'
      )
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Marketing-Generation-Cron-Secret', (
          SELECT decrypted_secret FROM vault.decrypted_secrets
          WHERE name = 'marketing_generation_cron_secret'
        )
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'pg_cron extension not installed');
  END IF;

  FOR r IN
    SELECT jobname FROM cron.job WHERE jobname = 'marketing-media-sweeper-every-30m'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('marketing-media-sweeper-every-30m', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_marketing_media_sweeper_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_marketing_media_sweeper_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_marketing_media_sweeper_cron_job"() IS 'Rebuilds the marketing-media-sweeper-every-30m cron job. SECURITY DEFINER; service_role only. Requires Vault secrets project_url + anon_key; optional marketing_generation_cron_secret. Safe when pg_cron/pg_net/Vault are missing.';



CREATE OR REPLACE FUNCTION "public"."sync_marketing_planner_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '*/15 * * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/marketing-planner-cron',
  headers := (
    CASE
      WHEN EXISTS (
        SELECT 1 FROM vault.decrypted_secrets ds
        WHERE ds.name = 'marketing_planner_cron_secret'
      )
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'x-marketing-planner-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'marketing_planner_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  FOR r IN
    SELECT jobname FROM cron.job
    WHERE jobname IN ('marketing-planner-quarter-hour', 'marketing-planner-quarter-hour-managed')
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('marketing-planner-quarter-hour-managed', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_marketing_planner_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_marketing_planner_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_marketing_planner_cron_job"() IS 'Rebuilds the quarter-hourly marketing planner sweep. SECURITY DEFINER; service_role only.';



CREATE OR REPLACE FUNCTION "public"."sync_marketing_publish_scheduler_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '* * * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/marketing-publish-scheduler-cron',
  headers := (
    CASE
      WHEN EXISTS (
        SELECT 1 FROM vault.decrypted_secrets ds
        WHERE ds.name = 'marketing_publish_cron_secret'
      )
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'x-marketing-publish-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'marketing_publish_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  FOR r IN
    SELECT jobname FROM cron.job
    WHERE jobname IN ('marketing-publish-scheduler', 'marketing-publish-scheduler-managed')
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('marketing-publish-scheduler-managed', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_marketing_publish_scheduler_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_marketing_publish_scheduler_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_marketing_publish_scheduler_cron_job"() IS 'Rebuilds the every-minute marketing publish scheduler. SECURITY DEFINER; service_role only.';



CREATE OR REPLACE FUNCTION "public"."sync_marketing_templates_purge_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'pg_temp'
    AS $$
DECLARE
  r RECORD;
  cron_expr text := '17 3 * * *';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'pg_cron extension not installed');
  END IF;

  FOR r IN
    SELECT jobname FROM cron.job WHERE jobname = 'marketing-templates-purge-daily'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule(
    'marketing-templates-purge-daily',
    cron_expr,
    'SELECT public.purge_deleted_marketing_templates();'
  );

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_marketing_templates_purge_cron_job failed: ' || sqlerrm
    );
END;
$$;


ALTER FUNCTION "public"."sync_marketing_templates_purge_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_marketing_templates_purge_cron_job"() IS 'Rebuilds the marketing-templates-purge-daily cron job (03:17 UTC). SECURITY DEFINER; service_role only. Safe when pg_cron is missing.';



CREATE OR REPLACE FUNCTION "public"."sync_marketing_trends_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '30 21 * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/marketing-trends-cron',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'marketing_trends_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Marketing-Trends-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'marketing_trends_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'pg_cron extension not installed');
  END IF;

  FOR r IN
    SELECT jobname FROM cron.job WHERE jobname = 'marketing-trends-daily'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('marketing-trends-daily', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_marketing_trends_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_marketing_trends_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_marketing_trends_cron_job"() IS 'Rebuilds the marketing-trends-daily cron job (21:30 UTC = 05:30 Asia/Manila). SECURITY DEFINER; service_role only.';



CREATE OR REPLACE FUNCTION "public"."sync_marketing_trends_weekly_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '0 20 * * 2';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/marketing-trends-weekly-cron',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'marketing_trends_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Marketing-Trends-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'marketing_trends_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'pg_cron extension not installed');
  END IF;

  FOR r IN
    SELECT jobname FROM cron.job WHERE jobname = 'marketing-trends-netflix-weekly'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('marketing-trends-netflix-weekly', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_marketing_trends_weekly_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_marketing_trends_weekly_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_marketing_trends_weekly_cron_job"() IS 'Rebuilds the marketing-trends-netflix-weekly cron job (20:00 UTC Tuesday = 04:00 Asia/Manila Wednesday). SECURITY DEFINER; service_role only.';



CREATE OR REPLACE FUNCTION "public"."sync_meta_inbox_webhook_healthcheck_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '*/10 * * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/meta-inbox-webhook-healthcheck',
  headers := (
    CASE
      WHEN EXISTS (
        SELECT 1 FROM vault.decrypted_secrets ds
        WHERE ds.name = 'meta_inbox_webhook_healthcheck_cron_secret'
      )
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Meta-Inbox-Webhook-Healthcheck-Cron-Secret',
          (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'meta_inbox_webhook_healthcheck_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  FOR r IN
    SELECT jobname FROM cron.job
    WHERE jobname = 'meta-inbox-webhook-healthcheck-every-10m'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('meta-inbox-webhook-healthcheck-every-10m', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_meta_inbox_webhook_healthcheck_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_meta_inbox_webhook_healthcheck_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_meta_inbox_webhook_healthcheck_cron_job"() IS 'Rebuilds meta-inbox-webhook-healthcheck-every-10m cron job. SECURITY DEFINER; service_role only. Requires Vault secrets project_url + anon_key, plus optional meta_inbox_webhook_healthcheck_cron_secret. Safe to call on environments missing pg_cron/pg_net/Vault — returns {ok:false, error} instead of failing.';



CREATE OR REPLACE FUNCTION "public"."sync_meta_inbox_worker_cron"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $_$
DECLARE
  cron_expr text := '* * * * *';
  v_cmd text := $CMD$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/meta-inbox-worker',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'meta_inbox_worker_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Meta-Inbox-Worker-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'meta_inbox_worker_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
)
WHERE public.meta_inbox_outbox_due();
$CMD$;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'pg_cron is not installed');
  END IF;

  PERFORM cron.unschedule(jobname)
  FROM cron.job
  WHERE jobname = 'meta-inbox-worker-every-minute';

  PERFORM cron.schedule('meta-inbox-worker-every-minute', cron_expr, v_cmd);
  RETURN jsonb_build_object('ok', true, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'sync_meta_inbox_worker_cron failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_meta_inbox_worker_cron"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_meta_inbox_worker_cron"() IS 'Rebuilds the meta-inbox-worker cron. Gated on public.meta_inbox_outbox_due(), so idle minutes cost no invocations. Safe to call without pg_cron/Vault.';



CREATE OR REPLACE FUNCTION "public"."sync_ops_report_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  cron_expr text := '0 0 * * 1'; -- Monday 08:00 Manila (00:00 UTC)
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/ops-report-cron',
  headers := jsonb_build_object(
    'Content-Type', 'application/json',
    'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
    'X-Ops-Report-Cron-Secret', (
      SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'ops_report_cron_secret'
    )
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'pg_cron extension not installed');
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'ops-report-weekly-manila') THEN
    PERFORM cron.unschedule('ops-report-weekly-manila');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM vault.decrypted_secrets WHERE name = 'ops_report_cron_secret'
  ) THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'vault secret ops_report_cron_secret missing; job not scheduled'
    );
  END IF;

  PERFORM cron.schedule('ops-report-weekly-manila', cron_expr, v_cmd_body);
  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_ops_report_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_ops_report_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_ops_report_cron_job"() IS 'Rebuilds the Monday 08:00 Manila ops-report cron job. Requires Vault secrets project_url, anon_key, and ops_report_cron_secret. Safe when pg_cron/Vault are missing.';



CREATE OR REPLACE FUNCTION "public"."sync_parking_broadcast_expire_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '*/5 * * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/expire-parking-broadcasts',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'parking_broadcast_expire_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Parking-Broadcast-Expire-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'parking_broadcast_expire_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  FOR r IN
    SELECT jobname FROM cron.job
    WHERE jobname = 'parking-broadcast-expire-every-5m'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('parking-broadcast-expire-every-5m', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_parking_broadcast_expire_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_parking_broadcast_expire_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_parking_broadcast_expire_cron_job"() IS 'Rebuilds parking-broadcast-expire-every-5m cron job. SECURITY DEFINER; service_role only. Requires Vault secrets project_url + anon_key (see scheduled-jobs-and-testing.md §11.3); safe to call on environments missing pg_cron/pg_net/Vault — returns {ok:false, error} instead of failing.';



CREATE OR REPLACE FUNCTION "public"."sync_parking_completion_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '30 6 * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/complete-parking-bookings',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'parking_completion_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Parking-Completion-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'parking_completion_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  FOR r IN
    SELECT jobname FROM cron.job
    WHERE jobname = 'parking-complete-daily'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('parking-complete-daily', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_parking_completion_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_parking_completion_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_parking_completion_cron_job"() IS 'Rebuilds parking-complete-daily cron job. SECURITY DEFINER; service_role only. Requires Vault secrets project_url + anon_key; safe to call on environments without pg_cron/pg_net/Vault (returns {ok:false, error}).';



CREATE OR REPLACE FUNCTION "public"."sync_parking_reminder_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '0 6 * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/send-parking-reminders',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'parking_reminder_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Parking-Reminder-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'parking_reminder_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  FOR r IN
    SELECT jobname FROM cron.job
    WHERE jobname = 'parking-reminder-daily'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('parking-reminder-daily', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_parking_reminder_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_parking_reminder_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_parking_reminder_cron_job"() IS 'Rebuilds parking-reminder-daily cron job. SECURITY DEFINER; service_role only. Requires Vault secrets project_url + anon_key (see scheduled-jobs-and-testing.md §11.3); safe to call on environments missing pg_cron/pg_net/Vault — returns {ok:false, error} instead of failing.';



CREATE OR REPLACE FUNCTION "public"."sync_pending_review_expiry_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '45 * * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/pending-review-expiry',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'pending_review_expiry_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Pending-Review-Expiry-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'pending_review_expiry_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  FOR r IN SELECT jobname FROM cron.job WHERE jobname = 'pending-review-expiry-hourly'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('pending-review-expiry-hourly', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_pending_review_expiry_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_pending_review_expiry_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_pending_review_expiry_cron_job"() IS 'Rebuilds pending-review-expiry-hourly. SECURITY DEFINER; service_role only. Requires Vault secrets project_url + anon_key; PENDING_REVIEW_EXPIRY_CRON_SECRET optional. See docs/archive/operations/scheduled-jobs-and-testing.md.';



CREATE OR REPLACE FUNCTION "public"."sync_platform_billing_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '7 * * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/platform-billing-cron',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'platform_billing_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Platform-Billing-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'platform_billing_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  FOR r IN
    SELECT jobname FROM cron.job
    WHERE jobname IN ('platform-billing-daily', 'platform-billing-hourly')
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('platform-billing-hourly', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_platform_billing_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_platform_billing_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_platform_billing_cron_job"() IS 'Rebuilds platform-billing-hourly cron (minute 7 of every hour). SECURITY DEFINER; service_role only.';



CREATE OR REPLACE FUNCTION "public"."sync_pre_arrival_reminder_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '15 * * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/pre-arrival-reminders',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'pre_arrival_reminder_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Pre-Arrival-Reminder-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'pre_arrival_reminder_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  FOR r IN SELECT jobname FROM cron.job WHERE jobname = 'pre-arrival-reminders-hourly'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('pre-arrival-reminders-hourly', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_pre_arrival_reminder_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_pre_arrival_reminder_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_pre_arrival_reminder_cron_job"() IS 'Rebuilds pre-arrival-reminders-hourly. SECURITY DEFINER; service_role only. Requires Vault secrets project_url + anon_key; PRE_ARRIVAL_REMINDER_CRON_SECRET optional. See docs/archive/operations/scheduled-jobs-and-testing.md.';



CREATE OR REPLACE FUNCTION "public"."sync_property_city_from_settings"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $$
BEGIN
  NEW.city := NULLIF(trim(NEW.settings ->> 'city'), '');
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."sync_property_city_from_settings"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sync_property_page_views_prune_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  -- 17:00 UTC on the 1st of the month = 01:00 Asia/Manila on the 2nd.
  cron_expr text := '0 17 1 * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/property-page-views-prune-cron',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'property_page_views_prune_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Property-Page-Views-Prune-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'property_page_views_prune_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'pg_cron extension not installed');
  END IF;

  FOR r IN
    SELECT jobname FROM cron.job WHERE jobname = 'property-page-views-prune-monthly-manila'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('property-page-views-prune-monthly-manila', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_property_page_views_prune_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_property_page_views_prune_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_property_page_views_prune_cron_job"() IS 'Rebuilds the property-page-views-prune-monthly-manila cron job. SECURITY DEFINER; service_role only. Requires Vault secrets project_url + anon_key (see scheduled-jobs-and-testing.md); safe to call on environments missing pg_cron/pg_net/Vault — returns {ok:false, error}.';



CREATE OR REPLACE FUNCTION "public"."sync_query_cache_sweep_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '17 2 * * *'; -- 02:17 UTC = 10:17 Manila, off-peak, matches doc's nightly-cadence convention
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/query-cache-sweep-cron',
  headers := (
    CASE
      WHEN EXISTS (
        SELECT 1 FROM vault.decrypted_secrets ds
        WHERE ds.name = 'query_cache_sweep_cron_secret'
      )
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Query-Cache-Sweep-Cron-Secret', (
          SELECT decrypted_secret FROM vault.decrypted_secrets
          WHERE name = 'query_cache_sweep_cron_secret'
        )
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'pg_cron extension not installed');
  END IF;

  FOR r IN
    SELECT jobname FROM cron.job WHERE jobname = 'query-cache-sweep-nightly'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule(
    'query-cache-sweep-nightly',
    cron_expr,
    v_cmd_body
  );

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_query_cache_sweep_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_query_cache_sweep_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_query_cache_sweep_cron_job"() IS 'Rebuilds the query-cache-sweep-nightly cron job (deletes expired query_cache rows so the cache table itself does not become the next unbounded table). SECURITY DEFINER; service_role only. Requires Vault secrets project_url + anon_key; optional query_cache_sweep_cron_secret. Safe when pg_cron/pg_net/Vault are missing.';



CREATE OR REPLACE FUNCTION "public"."sync_review_lifecycle_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  -- Hourly, :17 so it does not collide with on-the-hour jobs.
  cron_expr text := '17 * * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/review-lifecycle-cron',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'review_lifecycle_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Review-Lifecycle-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'review_lifecycle_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'pg_cron extension not installed');
  END IF;

  FOR r IN
    SELECT jobname FROM cron.job WHERE jobname = 'review-lifecycle-hourly'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('review-lifecycle-hourly', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_review_lifecycle_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_review_lifecycle_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_review_lifecycle_cron_job"() IS 'Rebuilds the review-lifecycle-hourly cron job. SECURITY DEFINER; service_role only. Requires Vault secrets project_url + anon_key; safe on environments without pg_cron/pg_net/Vault — returns {ok:false, error}.';



CREATE OR REPLACE FUNCTION "public"."sync_sd_refund_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '*/5 * * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/sd-refund-cron',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'sd_refund_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Sd-Refund-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'sd_refund_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  -- Clean up both the legacy manually-created job name and any prior run of this function,
  -- so we never end up with two jobs firing sd-refund-cron every 5 minutes.
  FOR r IN
    SELECT jobname FROM cron.job
    WHERE jobname IN ('sd-refund-cron-every-5m', 'sd-refund-cron-every-5m-managed')
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('sd-refund-cron-every-5m-managed', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_sd_refund_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_sd_refund_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_sd_refund_cron_job"() IS 'Rebuilds sd-refund-cron-every-5m-managed cron job (replaces the legacy manually-created sd-refund-cron-every-5m job). SECURITY DEFINER; service_role only. Requires Vault secrets project_url + anon_key; optional sd_refund_cron_secret enables the X-Sd-Refund-Cron-Secret header automatically once set. Safe to call on environments missing pg_cron/pg_net/Vault — returns {ok:false, error} instead of failing.';



CREATE OR REPLACE FUNCTION "public"."sync_smart_pricing_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '30 17 * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/smart-pricing-cron',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'smart_pricing_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Smart-Pricing-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'smart_pricing_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'pg_cron extension not installed');
  END IF;

  FOR r IN
    SELECT jobname FROM cron.job WHERE jobname = 'smart-pricing-autopilot-nightly'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('smart-pricing-autopilot-nightly', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_smart_pricing_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_smart_pricing_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_smart_pricing_cron_job"() IS 'Rebuilds the smart-pricing-autopilot-nightly cron job. SECURITY DEFINER; service_role only. Requires Vault secrets project_url + anon_key (see scheduled-jobs-and-testing.md); safe on environments missing pg_cron/pg_net/Vault — returns {ok:false, error}.';



CREATE OR REPLACE FUNCTION "public"."sync_superhost_assessment_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '0 16 * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/superhost-assessment-cron',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'superhost_assessment_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Superhost-Assessment-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'superhost_assessment_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'pg_cron extension not installed');
  END IF;

  FOR r IN
    SELECT jobname FROM cron.job WHERE jobname = 'superhost-assessment-quarterly-manila'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('superhost-assessment-quarterly-manila', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_superhost_assessment_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_superhost_assessment_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_superhost_assessment_cron_job"() IS 'Rebuilds the superhost-assessment-quarterly-manila cron job. SECURITY DEFINER; service_role only. Requires Vault secrets project_url + anon_key (see scheduled-jobs-and-testing.md); safe to call on environments missing pg_cron/pg_net/Vault — returns {ok:false, error}.';



CREATE OR REPLACE FUNCTION "public"."sync_telegram_admin_hourly_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '0 * * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/telegram-admin-cron',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'telegram_admin_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Telegram-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'telegram_admin_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  FOR r IN
    SELECT jobname FROM cron.job
    WHERE jobname = 'telegram-admin-hourly'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('telegram-admin-hourly', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_telegram_admin_hourly_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_telegram_admin_hourly_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_telegram_admin_hourly_cron_job"() IS 'Rebuilds telegram-admin-hourly cron (every hour at :00 UTC). SECURITY DEFINER; service_role only.';



CREATE OR REPLACE FUNCTION "public"."sync_telegram_finance_daily_cron_job"("p_slot" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '0 * * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/telegram-finance-cron',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'telegram_finance_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Telegram-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'telegram_finance_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  FOR r IN
    SELECT jobname FROM cron.job
    WHERE jobname IN ('telegram-finance-daily', 'telegram-finance-hourly')
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('telegram-finance-hourly', cron_expr, v_cmd_body);

  RETURN jsonb_build_object(
    'ok', TRUE,
    'cronExpr', cron_expr,
    'schedule', 'hourly'
  );
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_telegram_finance_daily_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_telegram_finance_daily_cron_job"("p_slot" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_telegram_finance_daily_cron_job"("p_slot" "jsonb") IS 'Rebuilds telegram-finance-hourly cron job (every hour UTC). p_slot retained for API compat; schedule is fixed hourly.';



CREATE OR REPLACE FUNCTION "public"."sync_telegram_maintenance_hourly_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr text := '0 * * * *';
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/telegram-maintenance-cron',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'telegram_maintenance_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Telegram-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'telegram_maintenance_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  FOR r IN
    SELECT jobname FROM cron.job
    WHERE jobname = 'telegram-maintenance-hourly'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('telegram-maintenance-hourly', cron_expr, v_cmd_body);

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_telegram_maintenance_hourly_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_telegram_maintenance_hourly_cron_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_telegram_maintenance_hourly_cron_job"() IS 'Rebuilds telegram-maintenance-hourly cron job (hourly). SECURITY DEFINER; service_role only.';



CREATE OR REPLACE FUNCTION "public"."sync_telegram_marketing_daily_cron_jobs"("p_slots" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  i int;
  v_len int;
  v_hour int;
  v_minute int;
  v_key int;
  v_seen int[] := '{}';
  v_dup boolean;
  utc_total int;
  utc_h int;
  utc_m int;
  cron_expr text;
  job_name text;
  sk int;
  v_scheduled int := 0;
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/telegram-marketing-cron',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'telegram_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Telegram-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'telegram_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  IF p_slots IS NULL OR jsonb_typeof(p_slots) <> 'array' OR jsonb_array_length(p_slots) < 1 THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'p_slots must be a non-empty JSON array');
  END IF;

  IF jsonb_array_length(p_slots) > 8 THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'at most 8 daily times');
  END IF;

  FOR r IN
    SELECT jobname FROM cron.job
    WHERE jobname = 'telegram-marketing-daily-manila'
       OR jobname LIKE 'telegram-marketing-daily-slot-%'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  v_len := jsonb_array_length(p_slots);
  FOR i IN 0 .. (v_len - 1) LOOP
    IF jsonb_typeof(p_slots -> i) <> 'object' THEN
      RETURN jsonb_build_object('ok', FALSE, 'error', 'each slot must be an object');
    END IF;

    v_hour := (p_slots -> i ->> 'hour')::int;
    v_minute := (p_slots -> i ->> 'minute')::int;

    IF v_hour IS NULL OR v_hour < 0 OR v_hour > 23 OR v_minute IS NULL OR v_minute < 0 OR v_minute > 59 THEN
      RETURN jsonb_build_object(
        'ok', FALSE,
        'error',
        format('invalid slot[%s]: need hour 0–23 and minute 0–59', i)
      );
    END IF;

    v_key := v_hour * 60 + v_minute;
    v_dup := FALSE;
    FOREACH sk IN ARRAY v_seen
    LOOP
      IF sk = v_key THEN v_dup := TRUE; EXIT; END IF;
    END LOOP;
    IF v_dup THEN CONTINUE; END IF;
    v_seen := array_append(v_seen, v_key);

    -- Manila +08 → UTC minute-of-day; offset +2880 keeps MOD positive (two-day wrap).
    utc_total := (v_hour * 60 + v_minute - 480 + 2880) % 1440;
    utc_h := utc_total / 60;
    utc_m := utc_total % 60;
    cron_expr := utc_m::text || ' ' || utc_h::text || ' * * *';
    job_name := 'telegram-marketing-daily-slot-' || v_scheduled::text;

    PERFORM cron.schedule(job_name, cron_expr, v_cmd_body);

    v_scheduled := v_scheduled + 1;
  END LOOP;

  IF v_scheduled < 1 THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error',
      'no unique slots remained after duplicate removal'
    );
  END IF;

  RETURN jsonb_build_object(
    'ok',
    TRUE,
    'scheduled',
    v_scheduled,
    'jobNamePrefix',
    'telegram-marketing-daily-slot-'
  );
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok',
      FALSE,
      'error',
      'sync_telegram_marketing_daily_cron_jobs failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_telegram_marketing_daily_cron_jobs"("p_slots" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_telegram_marketing_daily_cron_jobs"("p_slots" "jsonb") IS 'Rebuilds telegram-marketing-daily-slot-* cron jobs from Manila clock slots. SECURITY DEFINER; service_role only.';



CREATE OR REPLACE FUNCTION "public"."sync_telegram_message_log_prune_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'pg_temp'
    AS $$
DECLARE
  r RECORD;
  cron_expr TEXT := '15 3 * * *'; -- 11:15 Asia/Manila
BEGIN
  FOR r IN
    SELECT jobname FROM cron.job
    WHERE jobname IN ('telegram-message-log-prune', 'telegram-message-log-prune-managed')
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('telegram-message-log-prune-managed', cron_expr, 'SELECT public.telegram_message_log_prune();');

  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'sync_telegram_message_log_prune_job failed: ' || sqlerrm);
END;
$$;


ALTER FUNCTION "public"."sync_telegram_message_log_prune_job"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_telegram_message_log_prune_job"() IS 'Schedules the daily Telegram message log prune. Safe to call repeatedly.';



CREATE OR REPLACE FUNCTION "public"."sync_telegram_staff_daily_cron_job"("p_slot" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  v_hour int;
  v_minute int;
  utc_total int;
  utc_h int;
  utc_m int;
  cron_expr text;
  v_cmd_body text := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/telegram-staff-cron',
  headers := (
    CASE
      WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets ds WHERE ds.name = 'telegram_staff_cron_secret')
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'),
        'X-Telegram-Cron-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'telegram_staff_cron_secret')
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key')
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  IF p_slot IS NULL OR jsonb_typeof(p_slot) <> 'object' THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'p_slot must be a JSON object with hour and minute');
  END IF;

  v_hour := (p_slot ->> 'hour')::int;
  v_minute := (p_slot ->> 'minute')::int;

  IF v_hour IS NULL OR v_hour < 0 OR v_hour > 23 OR v_minute IS NULL OR v_minute < 0 OR v_minute > 59 THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'need hour 0-23 and minute 0-59');
  END IF;

  -- Remove old job if exists
  FOR r IN
    SELECT jobname FROM cron.job
    WHERE jobname = 'telegram-staff-daily'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  -- Manila +08 → UTC
  utc_total := (v_hour * 60 + v_minute - 480 + 2880) % 1440;
  utc_h := utc_total / 60;
  utc_m := utc_total % 60;
  cron_expr := utc_m::text || ' ' || utc_h::text || ' * * *';

  PERFORM cron.schedule('telegram-staff-daily', cron_expr, v_cmd_body);

  RETURN jsonb_build_object(
    'ok', TRUE,
    'cronExpr', cron_expr,
    'manilaHour', v_hour,
    'manilaMinute', v_minute
  );
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_telegram_staff_daily_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_telegram_staff_daily_cron_job"("p_slot" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sync_telegram_staff_daily_cron_job"("p_slot" "jsonb") IS 'Rebuilds telegram-staff-daily cron job from Manila clock slot. SECURITY DEFINER; service_role only.';



CREATE OR REPLACE FUNCTION "public"."sync_test_tenant_flag"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  SELECT o.is_test INTO NEW.is_test
  FROM public.organizations o
  WHERE o.id = NEW.organization_id;

  NEW.is_test := COALESCE(NEW.is_test, false);
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."sync_test_tenant_flag"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sync_voice_receptionist_canary_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr TEXT := '0 2 * * 1';
  v_cmd_body TEXT := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/voice-receptionist-canary',
  headers := jsonb_build_object(
    'Content-Type', 'application/json',
    'Authorization', 'Bearer ' || (
      SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'
    ),
    'X-Voice-Receptionist-Canary-Secret', COALESCE(
      (
        SELECT decrypted_secret FROM vault.decrypted_secrets
        WHERE name = 'voice_receptionist_canary_secret'
      ),
      ''
    )
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'pg_cron extension not installed');
  END IF;

  FOR r IN
    SELECT jobname FROM cron.job WHERE jobname = 'voice-receptionist-canary-weekly'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('voice-receptionist-canary-weekly', cron_expr, v_cmd_body);
  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_voice_receptionist_canary_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_voice_receptionist_canary_cron_job"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sync_voice_receptionist_reaper_cron_job"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'cron', 'vault', 'pg_temp'
    AS $_$
DECLARE
  r RECORD;
  cron_expr TEXT := '* * * * *';
  v_cmd_body TEXT := $BODY$
SELECT net.http_post(
  url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
         || '/functions/v1/voice-receptionist-reaper',
  headers := (
    CASE
      WHEN EXISTS (
        SELECT 1 FROM vault.decrypted_secrets
        WHERE name = 'voice_receptionist_reaper_secret'
      )
      THEN jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (
          SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'
        ),
        'X-Voice-Receptionist-Reaper-Secret', (
          SELECT decrypted_secret FROM vault.decrypted_secrets
          WHERE name = 'voice_receptionist_reaper_secret'
        )
      )
      ELSE jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (
          SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'anon_key'
        )
      )
    END
  ),
  body := '{}'::jsonb
);
$BODY$;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'pg_cron extension not installed');
  END IF;

  FOR r IN
    SELECT jobname FROM cron.job WHERE jobname = 'voice-receptionist-reaper-every-minute'
  LOOP
    PERFORM cron.unschedule(r.jobname);
  END LOOP;

  PERFORM cron.schedule('voice-receptionist-reaper-every-minute', cron_expr, v_cmd_body);
  RETURN jsonb_build_object('ok', TRUE, 'cronExpr', cron_expr);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'sync_voice_receptionist_reaper_cron_job failed: ' || sqlerrm
    );
END;
$_$;


ALTER FUNCTION "public"."sync_voice_receptionist_reaper_cron_job"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."telegram_message_log_prune"("p_retain_days" integer DEFAULT 15) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  removed INTEGER;
BEGIN
  DELETE FROM public.telegram_message_log
  WHERE created_at < NOW() - make_interval(days => GREATEST(p_retain_days, 1));
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END;
$$;


ALTER FUNCTION "public"."telegram_message_log_prune"("p_retain_days" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."unblock_parking_blocked_dates"("p_parking_id" "uuid", "p_date_keys" "date"[]) RETURNS integer
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $$
DECLARE
  v_range RECORD;
  v_night date;
  v_last_night date;
  v_segment_start date;
  v_prev date;
  v_affected integer := 0;
  v_ids_to_delete uuid[] := ARRAY[]::uuid[];
BEGIN
  IF p_date_keys IS NULL OR array_length(p_date_keys, 1) IS NULL THEN
    RETURN 0;
  END IF;

  FOR v_range IN
    SELECT id, start_date, end_date, note, created_by
    FROM public.parking_blocked_dates
    WHERE parking_id = p_parking_id
    ORDER BY start_date
    FOR UPDATE
  LOOP
    v_last_night := v_range.end_date - 1;

    IF NOT EXISTS (
      SELECT 1 FROM unnest(p_date_keys) AS dk
      WHERE dk BETWEEN v_range.start_date AND v_last_night
    ) THEN
      CONTINUE;
    END IF;

    v_ids_to_delete := array_append(v_ids_to_delete, v_range.id);
    v_affected := v_affected + 1;

    v_segment_start := NULL;
    v_prev := NULL;
    v_night := v_range.start_date;
    WHILE v_night <= v_last_night LOOP
      IF v_night = ANY(p_date_keys) THEN
        IF v_segment_start IS NOT NULL THEN
          INSERT INTO public.parking_blocked_dates
            (parking_id, start_date, end_date, note, created_by)
          VALUES
            (p_parking_id, v_segment_start, v_prev + 1, v_range.note, v_range.created_by);
          v_segment_start := NULL;
          v_prev := NULL;
        END IF;
      ELSE
        IF v_segment_start IS NULL THEN
          v_segment_start := v_night;
        END IF;
        v_prev := v_night;
      END IF;
      v_night := v_night + 1;
    END LOOP;

    IF v_segment_start IS NOT NULL THEN
      INSERT INTO public.parking_blocked_dates
        (parking_id, start_date, end_date, note, created_by)
      VALUES
        (p_parking_id, v_segment_start, v_prev + 1, v_range.note, v_range.created_by);
    END IF;
  END LOOP;

  IF array_length(v_ids_to_delete, 1) IS NOT NULL THEN
    DELETE FROM public.parking_blocked_dates WHERE id = ANY(v_ids_to_delete);
  END IF;

  RETURN v_affected;
END;
$$;


ALTER FUNCTION "public"."unblock_parking_blocked_dates"("p_parking_id" "uuid", "p_date_keys" "date"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."unblock_property_blocked_dates"("p_property_id" "uuid", "p_date_keys" "date"[], "p_source_filter" "text" DEFAULT 'manual'::"text") RETURNS integer
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $$
DECLARE
  v_range RECORD;
  v_night date;
  v_last_night date;
  v_segment_start date;
  v_prev date;
  v_affected integer := 0;
  v_ids_to_delete uuid[] := ARRAY[]::uuid[];
BEGIN
  IF p_date_keys IS NULL OR array_length(p_date_keys, 1) IS NULL THEN
    RETURN 0;
  END IF;

  FOR v_range IN
    SELECT id, start_date, end_date, note, created_by, source
    FROM public.property_blocked_dates
    WHERE property_id = p_property_id
      AND (p_source_filter IS NULL OR source = p_source_filter)
    ORDER BY start_date
    FOR UPDATE
  LOOP
    v_last_night := v_range.end_date - 1;

    IF NOT EXISTS (
      SELECT 1 FROM unnest(p_date_keys) AS dk
      WHERE dk BETWEEN v_range.start_date AND v_last_night
    ) THEN
      CONTINUE;
    END IF;

    v_ids_to_delete := array_append(v_ids_to_delete, v_range.id);
    v_affected := v_affected + 1;

    v_segment_start := NULL;
    v_prev := NULL;
    v_night := v_range.start_date;
    WHILE v_night <= v_last_night LOOP
      IF v_night = ANY(p_date_keys) THEN
        IF v_segment_start IS NOT NULL THEN
          INSERT INTO public.property_blocked_dates
            (property_id, start_date, end_date, note, created_by, source)
          VALUES
            (p_property_id, v_segment_start, v_prev + 1, v_range.note, v_range.created_by, v_range.source);
          v_segment_start := NULL;
          v_prev := NULL;
        END IF;
      ELSE
        IF v_segment_start IS NULL THEN
          v_segment_start := v_night;
        END IF;
        v_prev := v_night;
      END IF;
      v_night := v_night + 1;
    END LOOP;

    IF v_segment_start IS NOT NULL THEN
      INSERT INTO public.property_blocked_dates
        (property_id, start_date, end_date, note, created_by, source)
      VALUES
        (p_property_id, v_segment_start, v_prev + 1, v_range.note, v_range.created_by, v_range.source);
    END IF;
  END LOOP;

  IF array_length(v_ids_to_delete, 1) IS NOT NULL THEN
    DELETE FROM public.property_blocked_dates WHERE id = ANY(v_ids_to_delete);
  END IF;

  RETURN v_affected;
END;
$$;


ALTER FUNCTION "public"."unblock_property_blocked_dates"("p_property_id" "uuid", "p_date_keys" "date"[], "p_source_filter" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_updated_at_column"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_updated_at_column"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."user_can_read_inbox_broadcast"("p_topic" "text") RETURNS boolean
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $_$
DECLARE
  v_raw TEXT := substring(p_topic FROM '^inbox:org:(.+)$');
  v_org UUID;
BEGIN
  IF v_raw IS NULL
     OR v_raw !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN FALSE;
  END IF;
  v_org := v_raw::uuid;

  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.organizations o
    WHERE o.id = v_org AND o.owner_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.organization_members om
    WHERE om.organization_id = v_org
      AND om.user_id = auth.uid()
      AND om.status = 'active'
  )
  OR EXISTS (
    SELECT 1 FROM public.property_members pm
    JOIN public.properties p ON p.id = pm.property_id
    WHERE p.organization_id = v_org
      AND pm.user_id = auth.uid()
      AND pm.status = 'active'
  )
  OR EXISTS (
    SELECT 1 FROM public.parking_members pm
    JOIN public.parkings pk ON pk.id = pm.parking_id
    WHERE pk.organization_id = v_org
      AND pm.user_id = auth.uid()
      AND pm.status = 'active'
  );
EXCEPTION
  WHEN OTHERS THEN
    RETURN FALSE;
END;
$_$;


ALTER FUNCTION "public"."user_can_read_inbox_broadcast"("p_topic" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."user_can_read_inbox_broadcast"("p_topic" "text") IS 'RLS helper for realtime.messages — true when the current user belongs to the org in inbox:org:<uuid>, including property- and parking-level members.';



CREATE TABLE IF NOT EXISTS "public"."activity_log" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "property_id" "uuid",
    "parking_id" "uuid",
    "scope" "text" NOT NULL,
    "actor_type" "text" NOT NULL,
    "actor_user_id" "uuid",
    "actor_email" "text",
    "actor_display_name" "text",
    "actor_role" "text",
    "actor_member_id" "uuid",
    "action" "text" NOT NULL,
    "category" "text" NOT NULL,
    "severity" "text" DEFAULT 'info'::"text" NOT NULL,
    "target_type" "text",
    "target_id" "text",
    "target_label" "text",
    "summary" "text" NOT NULL,
    "changes" "jsonb",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "request_id" "text",
    "ip_prefix" "text",
    "user_agent" "text",
    "source" "text" DEFAULT 'dashboard'::"text" NOT NULL,
    CONSTRAINT "activity_log_actor_type_check" CHECK (("actor_type" = ANY (ARRAY['org_owner'::"text", 'team_member'::"text", 'super_admin'::"text", 'ai_assistant'::"text", 'guest'::"text", 'public'::"text", 'system'::"text", 'cron'::"text", 'webhook'::"text", 'integration'::"text", 'email_inbound'::"text"]))),
    CONSTRAINT "activity_log_changes_size_chk" CHECK ((("changes" IS NULL) OR ("pg_column_size"("changes") <= 262144))),
    CONSTRAINT "activity_log_metadata_size_chk" CHECK (("pg_column_size"("metadata") <= 262144)),
    CONSTRAINT "activity_log_scope_check" CHECK (("scope" = ANY (ARRAY['org'::"text", 'property'::"text", 'parking'::"text"]))),
    CONSTRAINT "activity_log_scope_target_chk" CHECK (((("scope" = 'property'::"text") AND ("property_id" IS NOT NULL)) OR (("scope" = 'parking'::"text") AND ("parking_id" IS NOT NULL)) OR ("scope" = 'org'::"text"))),
    CONSTRAINT "activity_log_severity_check" CHECK (("severity" = ANY (ARRAY['info'::"text", 'notice'::"text", 'warning'::"text", 'destructive'::"text"]))),
    CONSTRAINT "activity_log_source_check" CHECK (("source" = ANY (ARRAY['dashboard'::"text", 'public_form'::"text", 'ai_assistant'::"text", 'cron'::"text", 'webhook'::"text", 'telegram'::"text", 'email_inbound'::"text", 'db_trigger'::"text"])))
);


ALTER TABLE "public"."activity_log" OWNER TO "postgres";


COMMENT ON TABLE "public"."activity_log" IS 'Append-only org activity / audit timeline. Written fire-and-forget by _shared/activityLog.ts; read only via list-activity-log / activity-log-export. No RLS read path. Loose references (no FKs) so history survives parent deletes.';



COMMENT ON COLUMN "public"."activity_log"."changes" IS 'Redacted field-level diff [{ field, from, to }], size-capped at write.';



COMMENT ON COLUMN "public"."activity_log"."metadata" IS 'Structured extras (amounts, counts, ids, related_event_ref, assistant_conversation_id).';



COMMENT ON COLUMN "public"."activity_log"."ip_prefix" IS 'Client IP truncated to /24 (v4) or /48 (v6) — never the full address.';



CREATE TABLE IF NOT EXISTS "public"."ai_assistant_eval_runs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "routed" boolean DEFAULT false NOT NULL,
    "passed" integer NOT NULL,
    "total" integer NOT NULL,
    "avg_tools_sent" numeric(6,1),
    "prompt_version" "text",
    "modules" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "failed_case_ids" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    CONSTRAINT "ai_assistant_eval_runs_check" CHECK ((("total" > 0) AND ("passed" <= "total"))),
    CONSTRAINT "ai_assistant_eval_runs_passed_check" CHECK (("passed" >= 0))
);


ALTER TABLE "public"."ai_assistant_eval_runs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."ai_dashboard_assistant_action_audit" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "property_id" "uuid",
    "booking_id" "uuid",
    "user_id" "uuid" NOT NULL,
    "conversation_id" "uuid",
    "message_id" "uuid",
    "tool_name" "text" NOT NULL,
    "risk_tier" "text" NOT NULL,
    "input_payload" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "result_status" "text" NOT NULL,
    "result_summary" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "ai_dashboard_assistant_action_audit_result_status_check" CHECK (("result_status" = ANY (ARRAY['success'::"text", 'failed'::"text", 'denied'::"text"]))),
    CONSTRAINT "ai_dashboard_assistant_action_audit_risk_tier_check" CHECK (("risk_tier" = ANY (ARRAY['tier1_auto'::"text", 'tier2_confirmed'::"text"])))
);


ALTER TABLE "public"."ai_dashboard_assistant_action_audit" OWNER TO "postgres";


COMMENT ON TABLE "public"."ai_dashboard_assistant_action_audit" IS 'Every executed tool call (Tier 1 auto or Tier 2 confirmed) — the source for the booking-detail "Actions taken by AI assistant" viewer.';



CREATE TABLE IF NOT EXISTS "public"."ai_dashboard_assistant_action_plans" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "conversation_id" "uuid" NOT NULL,
    "message_id" "uuid" NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "property_id" "uuid",
    "parking_id" "uuid",
    "user_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'proposed'::"text" NOT NULL,
    "ledger" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "expires_at" timestamp with time zone DEFAULT ("now"() + '00:15:00'::interval) NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "ai_dashboard_assistant_action_plans_status_check" CHECK (("status" = ANY (ARRAY['proposed'::"text", 'approved'::"text", 'running'::"text", 'completed'::"text", 'partially_failed'::"text", 'cancelled'::"text", 'expired'::"text"])))
);


ALTER TABLE "public"."ai_dashboard_assistant_action_plans" OWNER TO "postgres";


COMMENT ON TABLE "public"."ai_dashboard_assistant_action_plans" IS 'A turn''s collected Tier-2 (plus any plan-joined Tier-1) write proposals, approved and run as one unit. ledger is a point-in-time copy of the proposed steps (tool name, summary, risk tier) for host-facing rendering; the live per-step state lives on ai_dashboard_assistant_pending_actions rows via plan_id.';



CREATE TABLE IF NOT EXISTS "public"."ai_dashboard_assistant_conversations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "property_id" "uuid",
    "title" "text",
    "last_message_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "pinned_at" timestamp with time zone,
    "archived_at" timestamp with time zone
);


ALTER TABLE "public"."ai_dashboard_assistant_conversations" OWNER TO "postgres";


COMMENT ON TABLE "public"."ai_dashboard_assistant_conversations" IS 'Private per-user chat threads with the AI dashboard assistant — never shared/team-visible.';



CREATE TABLE IF NOT EXISTS "public"."ai_dashboard_assistant_feedback" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "conversation_id" "uuid" NOT NULL,
    "message_id" "uuid" NOT NULL,
    "rating" smallint NOT NULL,
    "reason" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "ai_dashboard_assistant_feedback_rating_check" CHECK (("rating" = ANY (ARRAY['-1'::integer, 1]))),
    CONSTRAINT "ai_dashboard_assistant_feedback_reason_length" CHECK (("char_length"("reason") <= 500))
);


ALTER TABLE "public"."ai_dashboard_assistant_feedback" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."ai_dashboard_assistant_global_settings" (
    "id" boolean DEFAULT true NOT NULL,
    "enabled" boolean DEFAULT false NOT NULL,
    "updated_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "ai_mode_enabled" boolean DEFAULT false NOT NULL,
    "agentic_mode_enabled" boolean DEFAULT true NOT NULL,
    "plan_approval_enabled" boolean DEFAULT true NOT NULL,
    "guest_actions_enabled" boolean DEFAULT true NOT NULL,
    CONSTRAINT "ai_dashboard_assistant_global_settings_singleton" CHECK (("id" = true))
);


ALTER TABLE "public"."ai_dashboard_assistant_global_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."ai_dashboard_assistant_global_settings" IS 'Singleton platform-wide kill switch for the AI dashboard assistant — independent of ai_platform_global_settings.';



COMMENT ON COLUMN "public"."ai_dashboard_assistant_global_settings"."agentic_mode_enabled" IS 'Platform-wide kill switch. Off caps a turn to a single tool-calling round (no multi-round agent loop) instead of disabling the assistant outright.';



COMMENT ON COLUMN "public"."ai_dashboard_assistant_global_settings"."plan_approval_enabled" IS 'Platform-wide kill switch for the Phase 3 action-plan card. Off makes 2+ write proposals fall back to the pre-Phase-3 single-card-plus-held-back-notes behavior.';



COMMENT ON COLUMN "public"."ai_dashboard_assistant_global_settings"."guest_actions_enabled" IS 'Platform-wide kill switch for guest-write tools (report_maintenance_issue, request_booking_inquiry, request_early_checkin_late_checkout). Off strips them from the guest receptionist tool list entirely.';



CREATE TABLE IF NOT EXISTS "public"."ai_dashboard_assistant_knowledge_base" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "route_guide_path" "text" NOT NULL,
    "route_path" "text",
    "question" "text" NOT NULL,
    "answer" "text" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "route_guide_title" "text"
);


ALTER TABLE "public"."ai_dashboard_assistant_knowledge_base" OWNER TO "postgres";


COMMENT ON TABLE "public"."ai_dashboard_assistant_knowledge_base" IS 'Ingested from docs/guides/routes/**/*.md "Host-facing knowledge" Q&A sections by scripts/sync-ai-knowledge-base.ts. Searched via Postgres FTS by the search_knowledge_base tool.';



CREATE TABLE IF NOT EXISTS "public"."ai_dashboard_assistant_messages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "conversation_id" "uuid" NOT NULL,
    "role" "text" NOT NULL,
    "content_text" "text",
    "blocks" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "tool_calls" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "attachments" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "latency_breakdown" "jsonb",
    "guard_mode" "text",
    "entity_refs" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    CONSTRAINT "ai_dashboard_assistant_messages_guard_mode_check" CHECK ((("guard_mode" IS NULL) OR ("guard_mode" = ANY (ARRAY['llm'::"text", 'deterministic'::"text", 'blocked'::"text", 'none'::"text"])))),
    CONSTRAINT "ai_dashboard_assistant_messages_role_check" CHECK (("role" = ANY (ARRAY['user'::"text", 'assistant'::"text"])))
);


ALTER TABLE "public"."ai_dashboard_assistant_messages" OWNER TO "postgres";


COMMENT ON TABLE "public"."ai_dashboard_assistant_messages" IS 'Chat turns. blocks = rendered ChatBlock[] sent to the client; tool_calls = redacted request/response pairs for debugging + audit.';



COMMENT ON COLUMN "public"."ai_dashboard_assistant_messages"."attachments" IS 'Host-uploaded files for this turn: [{ name, mimeType, size, path }]. Bytes live in Storage, not this column.';



COMMENT ON COLUMN "public"."ai_dashboard_assistant_messages"."latency_breakdown" IS 'Assistant rows: phase timings for the turn (preload/model/tools/synth/guard/commit, total_ms, primary_module). See _shared/dashboardAssistantTurnTiming.ts.';



COMMENT ON COLUMN "public"."ai_dashboard_assistant_messages"."guard_mode" IS 'Assistant rows: which safety guard produced the reply — llm (reviewer call), deterministic (grounding + quick scan only), blocked (quick scan rejected), none (no model-written text).';



COMMENT ON COLUMN "public"."ai_dashboard_assistant_messages"."entity_refs" IS 'Entity references (kind, id, label, digest) this turn''s tool calls touched — replayed as working-memory facts on later turns in the same conversation. See _shared/dashboardAssistantEntityRefs.ts.';



CREATE TABLE IF NOT EXISTS "public"."ai_dashboard_assistant_org_settings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "enabled" boolean DEFAULT false NOT NULL,
    "disabled_property_ids" "uuid"[] DEFAULT '{}'::"uuid"[] NOT NULL,
    "daily_message_limit" integer,
    "monthly_message_limit" integer,
    "daily_write_action_limit" integer,
    "updated_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "override_reason" "text",
    "overridden_by" "uuid",
    "assistant_max_tool_rounds" integer,
    "assistant_max_plan_steps" integer,
    "guest_request_daily_limit" integer,
    "assistant_turn_credit_ceiling" numeric(12,3),
    "agentic_mode_enabled" boolean,
    "plan_approval_enabled" boolean,
    "guest_actions_enabled" boolean,
    CONSTRAINT "ai_dashboard_assistant_org_settings_daily_message_limit_check" CHECK (("daily_message_limit" > 0)),
    CONSTRAINT "ai_dashboard_assistant_org_settings_daily_write_limit_check" CHECK (("daily_write_action_limit" > 0)),
    CONSTRAINT "ai_dashboard_assistant_org_settings_guest_request_daily_check" CHECK ((("guest_request_daily_limit" IS NULL) OR (("guest_request_daily_limit" >= 1) AND ("guest_request_daily_limit" <= 20)))),
    CONSTRAINT "ai_dashboard_assistant_org_settings_max_plan_steps_check" CHECK ((("assistant_max_plan_steps" IS NULL) OR (("assistant_max_plan_steps" >= 1) AND ("assistant_max_plan_steps" <= 30)))),
    CONSTRAINT "ai_dashboard_assistant_org_settings_max_rounds_check" CHECK ((("assistant_max_tool_rounds" IS NULL) OR (("assistant_max_tool_rounds" >= 1) AND ("assistant_max_tool_rounds" <= 20)))),
    CONSTRAINT "ai_dashboard_assistant_org_settings_monthly_message_limit_check" CHECK (("monthly_message_limit" > 0)),
    CONSTRAINT "ai_dashboard_assistant_org_settings_turn_credit_ceiling_check" CHECK ((("assistant_turn_credit_ceiling" IS NULL) OR ("assistant_turn_credit_ceiling" > (0)::numeric)))
);


ALTER TABLE "public"."ai_dashboard_assistant_org_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."ai_dashboard_assistant_org_settings" IS 'Org-level opt-in (default disabled) + per-property opt-out list + message/write-action quotas.';



COMMENT ON COLUMN "public"."ai_dashboard_assistant_org_settings"."agentic_mode_enabled" IS 'Per-org override of the global agentic_mode kill switch. NULL inherits the global value.';



COMMENT ON COLUMN "public"."ai_dashboard_assistant_org_settings"."plan_approval_enabled" IS 'Per-org override of the global plan_approval kill switch. NULL inherits the global value.';



COMMENT ON COLUMN "public"."ai_dashboard_assistant_org_settings"."guest_actions_enabled" IS 'Per-org override of the global guest_actions kill switch. NULL inherits the global value.';



CREATE TABLE IF NOT EXISTS "public"."ai_dashboard_assistant_pending_actions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "conversation_id" "uuid" NOT NULL,
    "message_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "tool_name" "text" NOT NULL,
    "input_payload" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "risk_tier" "text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "expires_at" timestamp with time zone DEFAULT ("now"() + '00:15:00'::interval) NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "plan_id" "uuid",
    "step_index" integer,
    "depends_on" integer[] DEFAULT '{}'::integer[] NOT NULL,
    "selected" boolean DEFAULT true NOT NULL,
    "result" "jsonb",
    CONSTRAINT "ai_dashboard_assistant_pending_actions_risk_tier_check" CHECK (("risk_tier" = ANY (ARRAY['tier1_auto'::"text", 'tier2_confirmed'::"text"]))),
    CONSTRAINT "ai_dashboard_assistant_pending_actions_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'confirmed'::"text", 'executed'::"text", 'failed'::"text", 'denied'::"text", 'expired'::"text"])))
);


ALTER TABLE "public"."ai_dashboard_assistant_pending_actions" OWNER TO "postgres";


COMMENT ON TABLE "public"."ai_dashboard_assistant_pending_actions" IS 'Tier-2 action proposals awaiting an explicit confirm-click. Only the proposing user_id may confirm. Expires 15 minutes after proposal.';



COMMENT ON COLUMN "public"."ai_dashboard_assistant_pending_actions"."plan_id" IS 'Set when this row is one step of a multi-step plan (ai_dashboard_assistant_action_plans) rather than a standalone single-action proposal.';



COMMENT ON COLUMN "public"."ai_dashboard_assistant_pending_actions"."step_index" IS '0-based order within the plan. NULL for a standalone (non-plan) pending action.';



COMMENT ON COLUMN "public"."ai_dashboard_assistant_pending_actions"."depends_on" IS 'step_index values of earlier steps this one reads a placeholder from (e.g. {{step1.bookingId}}). Skipped, not run, if any dependency failed.';



COMMENT ON COLUMN "public"."ai_dashboard_assistant_pending_actions"."selected" IS 'Host tick state on the plan card. A plan-joined Tier-1 step defaults TRUE (pre-ticked, low risk); confirm only runs selected steps.';



COMMENT ON COLUMN "public"."ai_dashboard_assistant_pending_actions"."result" IS 'Per-step execution result ({ ok, data?, error? }) once run, for the continuation turn and for re-rendering the plan card after a reload.';



CREATE TABLE IF NOT EXISTS "public"."ai_dashboard_assistant_usage_daily" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "usage_date" "date" NOT NULL,
    "message_count" integer DEFAULT 0 NOT NULL,
    "write_action_count" integer DEFAULT 0 NOT NULL,
    "credits_consumed" numeric(12,3) DEFAULT 0 NOT NULL
);


ALTER TABLE "public"."ai_dashboard_assistant_usage_daily" OWNER TO "postgres";


COMMENT ON TABLE "public"."ai_dashboard_assistant_usage_daily" IS 'Per-org daily message/write-action counters — the future-paid-tier foundation, incremented via ON CONFLICT DO UPDATE.';



CREATE TABLE IF NOT EXISTS "public"."ai_limit_assignments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "scope" "text" NOT NULL,
    "scope_id" "uuid" NOT NULL,
    "profile_id" "uuid" NOT NULL,
    "assigned_by" "uuid",
    "assigned_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "note" "text",
    CONSTRAINT "ai_limit_assignments_scope_check" CHECK (("scope" = ANY (ARRAY['organization'::"text", 'property'::"text", 'development'::"text"])))
);


ALTER TABLE "public"."ai_limit_assignments" OWNER TO "postgres";


COMMENT ON TABLE "public"."ai_limit_assignments" IS 'Binds a profile to one organization, property or development. scope_id is polymorphic (no FK); dangling rows are inert.';



CREATE TABLE IF NOT EXISTS "public"."ai_limit_profiles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "code" "text" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "is_default" boolean DEFAULT false NOT NULL,
    "daily_call_limit" integer,
    "monthly_call_limit" integer,
    "daily_cost_usd_limit" numeric(12,6),
    "daily_credit_limit" numeric(12,3),
    "monthly_credit_limit" numeric(12,3),
    "assistant_daily_message_limit" integer,
    "assistant_monthly_message_limit" integer,
    "assistant_daily_write_action_limit" integer,
    "voice_max_session_seconds" integer,
    "voice_max_sessions_per_guest_per_day" integer,
    "voice_max_concurrent_sessions" integer,
    "image_monthly_credit_cap" integer,
    "video_monthly_credit_cap" integer,
    "updated_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "assistant_max_tool_rounds" integer,
    "assistant_max_plan_steps" integer,
    "guest_request_daily_limit" integer,
    "assistant_turn_credit_ceiling" numeric(12,3),
    CONSTRAINT "ai_limit_profiles_assistant_daily_check" CHECK ((("assistant_daily_message_limit" IS NULL) OR ("assistant_daily_message_limit" > 0))),
    CONSTRAINT "ai_limit_profiles_assistant_max_plan_steps_check" CHECK ((("assistant_max_plan_steps" IS NULL) OR (("assistant_max_plan_steps" >= 1) AND ("assistant_max_plan_steps" <= 30)))),
    CONSTRAINT "ai_limit_profiles_assistant_max_rounds_check" CHECK ((("assistant_max_tool_rounds" IS NULL) OR (("assistant_max_tool_rounds" >= 1) AND ("assistant_max_tool_rounds" <= 20)))),
    CONSTRAINT "ai_limit_profiles_assistant_monthly_check" CHECK ((("assistant_monthly_message_limit" IS NULL) OR ("assistant_monthly_message_limit" > 0))),
    CONSTRAINT "ai_limit_profiles_assistant_write_check" CHECK ((("assistant_daily_write_action_limit" IS NULL) OR ("assistant_daily_write_action_limit" > 0))),
    CONSTRAINT "ai_limit_profiles_code_check" CHECK (("code" ~ '^[a-z0-9][a-z0-9_-]{0,39}$'::"text")),
    CONSTRAINT "ai_limit_profiles_daily_call_check" CHECK ((("daily_call_limit" IS NULL) OR ("daily_call_limit" > 0))),
    CONSTRAINT "ai_limit_profiles_daily_cost_check" CHECK ((("daily_cost_usd_limit" IS NULL) OR ("daily_cost_usd_limit" > (0)::numeric))),
    CONSTRAINT "ai_limit_profiles_daily_credit_check" CHECK ((("daily_credit_limit" IS NULL) OR ("daily_credit_limit" >= (0)::numeric))),
    CONSTRAINT "ai_limit_profiles_guest_request_daily_check" CHECK ((("guest_request_daily_limit" IS NULL) OR (("guest_request_daily_limit" >= 1) AND ("guest_request_daily_limit" <= 20)))),
    CONSTRAINT "ai_limit_profiles_image_cap_check" CHECK ((("image_monthly_credit_cap" IS NULL) OR ("image_monthly_credit_cap" > 0))),
    CONSTRAINT "ai_limit_profiles_monthly_call_check" CHECK ((("monthly_call_limit" IS NULL) OR ("monthly_call_limit" > 0))),
    CONSTRAINT "ai_limit_profiles_monthly_credit_check" CHECK ((("monthly_credit_limit" IS NULL) OR ("monthly_credit_limit" >= (0)::numeric))),
    CONSTRAINT "ai_limit_profiles_turn_credit_ceiling_check" CHECK ((("assistant_turn_credit_ceiling" IS NULL) OR ("assistant_turn_credit_ceiling" > (0)::numeric))),
    CONSTRAINT "ai_limit_profiles_video_cap_check" CHECK ((("video_monthly_credit_cap" IS NULL) OR ("video_monthly_credit_cap" > 0))),
    CONSTRAINT "ai_limit_profiles_voice_concurrent_check" CHECK ((("voice_max_concurrent_sessions" IS NULL) OR (("voice_max_concurrent_sessions" >= 1) AND ("voice_max_concurrent_sessions" <= 50)))),
    CONSTRAINT "ai_limit_profiles_voice_daily_check" CHECK ((("voice_max_sessions_per_guest_per_day" IS NULL) OR (("voice_max_sessions_per_guest_per_day" >= 1) AND ("voice_max_sessions_per_guest_per_day" <= 999)))),
    CONSTRAINT "ai_limit_profiles_voice_seconds_check" CHECK ((("voice_max_session_seconds" IS NULL) OR (("voice_max_session_seconds" >= 60) AND ("voice_max_session_seconds" <= 3600))))
);


ALTER TABLE "public"."ai_limit_profiles" OWNER TO "postgres";


COMMENT ON TABLE "public"."ai_limit_profiles" IS 'Named, reusable AI limit sets owned by super admins. NULL column = inherit the next layer (see aiLimitResolver.ts).';



COMMENT ON COLUMN "public"."ai_limit_profiles"."assistant_max_tool_rounds" IS 'Max tool-calling rounds per dashboard-assistant turn. NULL falls through to AI_LIMIT_CONSTANT_DEFAULTS (8, matching the pre-Phase-6 hardcoded MAX_TOOL_ROUNDS).';



COMMENT ON COLUMN "public"."ai_limit_profiles"."assistant_max_plan_steps" IS 'Max steps in a Phase 3 action plan. NULL falls through to AI_LIMIT_CONSTANT_DEFAULTS (10, matching the pre-Phase-6 hardcoded PLAN_STEP_CAP).';



COMMENT ON COLUMN "public"."ai_limit_profiles"."guest_request_daily_limit" IS 'Max guest-write-tool calls (report_maintenance_issue, request_booking_inquiry, request_early_checkin_late_checkout) per guest per day. NULL falls through to AI_LIMIT_CONSTANT_DEFAULTS (3, matching the pre-Phase-6 hardcoded GUEST_REQUEST_DAILY_LIMIT).';



COMMENT ON COLUMN "public"."ai_limit_profiles"."assistant_turn_credit_ceiling" IS 'Max AI credits one dashboard-assistant turn may consume before it stops cleanly with a partial answer. NULL falls through to AI_LIMIT_CONSTANT_DEFAULTS (100 — several multiples of a typical 8-round turn''s observed 5-24 credit cost).';



CREATE TABLE IF NOT EXISTS "public"."ai_platform_global_settings" (
    "id" integer DEFAULT 1 NOT NULL,
    "enabled" boolean DEFAULT false NOT NULL,
    "enforce_quotas" boolean DEFAULT true NOT NULL,
    "allowed_features" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "default_daily_call_limit" integer DEFAULT 200 NOT NULL,
    "default_monthly_call_limit" integer DEFAULT 5000 NOT NULL,
    "default_daily_cost_usd_limit" numeric(12,6) DEFAULT 10 NOT NULL,
    "updated_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "credit_unit_usd" numeric(12,6) DEFAULT 0.001 NOT NULL,
    "voice_receptionist_cost_per_minute_usd" numeric(12,6) DEFAULT 0.023 NOT NULL,
    "default_daily_credit_limit" numeric(12,3) DEFAULT 100000 NOT NULL,
    "default_monthly_credit_limit" numeric(12,3) DEFAULT 1000000 NOT NULL,
    "voice_receptionist_transcript_retention_days" integer DEFAULT 30 NOT NULL,
    "voice_receptionist_health_status" "text" DEFAULT 'unknown'::"text" NOT NULL,
    "voice_receptionist_health_checked_at" timestamp with time zone,
    "voice_receptionist_health_failure_code" "text",
    "voice_receptionist_health_token_mint_ms" integer,
    "voice_receptionist_health_setup_ms" integer,
    "voice_receptionist_health_model" "text",
    "voice_receptionist_health_protocol_version" "text",
    "voice_receptionist_rollout_percentage" integer DEFAULT 0 NOT NULL,
    "voice_receptionist_rollout_property_ids" "uuid"[] DEFAULT '{}'::"uuid"[] NOT NULL,
    CONSTRAINT "ai_platform_global_settings_id_check" CHECK (("id" = 1)),
    CONSTRAINT "ai_platform_global_voice_health_status_check" CHECK (("voice_receptionist_health_status" = ANY (ARRAY['unknown'::"text", 'healthy'::"text", 'unhealthy'::"text"]))),
    CONSTRAINT "ai_platform_global_voice_rollout_percentage_check" CHECK ((("voice_receptionist_rollout_percentage" >= 0) AND ("voice_receptionist_rollout_percentage" <= 100))),
    CONSTRAINT "ai_platform_global_voice_transcript_retention_check" CHECK ((("voice_receptionist_transcript_retention_days" >= 1) AND ("voice_receptionist_transcript_retention_days" <= 90)))
);


ALTER TABLE "public"."ai_platform_global_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."ai_platform_global_settings" IS 'Singleton platform kill switch + quota enforcement for shared Gemini/Groq AI features.';



COMMENT ON COLUMN "public"."ai_platform_global_settings"."allowed_features" IS 'Feature ids allowed platform-wide. Empty array = all existing AI_FEATURES allowed for backward compatibility during transition.';



COMMENT ON COLUMN "public"."ai_platform_global_settings"."default_daily_call_limit" IS 'Default daily AI call cap for organizations that have no org-level override.';



COMMENT ON COLUMN "public"."ai_platform_global_settings"."default_monthly_call_limit" IS 'Default monthly AI call cap for organizations that have no org-level override.';



COMMENT ON COLUMN "public"."ai_platform_global_settings"."default_daily_cost_usd_limit" IS 'Default daily estimated-cost USD cap for organizations that have no org-level override.';



COMMENT ON COLUMN "public"."ai_platform_global_settings"."credit_unit_usd" IS 'USD value of 1 credit. credits_consumed = ceil(estimated_cost_usd / credit_unit_usd), min 1 per non-cached call. Working default only — sets gross margin on every paid tier, must be confirmed by pricing owner before Phase 3 enforcement ships (see plan doc Open Decisions).';



COMMENT ON COLUMN "public"."ai_platform_global_settings"."voice_receptionist_cost_per_minute_usd" IS 'Configurable replacement for the previously hardcoded per-minute Gemini Live cost estimate used by voice_receptionist session billing.';



COMMENT ON COLUMN "public"."ai_platform_global_settings"."default_daily_credit_limit" IS 'Default daily credit cap for orgs with no override. Working default only — deliberately set high (see migration header) so this gate is inert until pricing confirms real numbers.';



COMMENT ON COLUMN "public"."ai_platform_global_settings"."default_monthly_credit_limit" IS 'Default monthly credit cap for orgs with no override. Working default only — see default_daily_credit_limit comment.';



CREATE TABLE IF NOT EXISTS "public"."ai_platform_org_credit_ledger" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "entry_type" "text" NOT NULL,
    "credits_delta" numeric(12,3) NOT NULL,
    "related_usage_event_id" "uuid",
    "description" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "ai_platform_org_credit_ledger_entry_type_check" CHECK (("entry_type" = ANY (ARRAY['usage_debit'::"text", 'purchase_credit'::"text", 'manual_adjustment'::"text"])))
);


ALTER TABLE "public"."ai_platform_org_credit_ledger" OWNER TO "postgres";


COMMENT ON TABLE "public"."ai_platform_org_credit_ledger" IS 'Append-only credit wallet audit log (usage_debit / purchase_credit / manual_adjustment). Mirrors ai_platform_usage_events'' append-only convention.';



CREATE TABLE IF NOT EXISTS "public"."ai_platform_org_credit_wallet" (
    "organization_id" "uuid" NOT NULL,
    "balance_credits" numeric(12,3) DEFAULT 0 NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "ai_platform_org_credit_wallet_balance_credits_check" CHECK (("balance_credits" >= (0)::numeric))
);


ALTER TABLE "public"."ai_platform_org_credit_wallet" OWNER TO "postgres";


COMMENT ON TABLE "public"."ai_platform_org_credit_wallet" IS 'Purchased top-up credit balance per org (Level 5 "extra AI token" SKU). Created empty for every org — inert until Phase 3 enforcement + Phase 4 payment wiring.';



CREATE TABLE IF NOT EXISTS "public"."ai_platform_org_settings" (
    "organization_id" "uuid" NOT NULL,
    "enabled" boolean DEFAULT true NOT NULL,
    "daily_call_limit" integer,
    "monthly_call_limit" integer,
    "plan_tier" "text" DEFAULT 'included'::"text" NOT NULL,
    "updated_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "daily_cost_usd_limit" numeric(12,6),
    "daily_credit_limit" numeric(12,3),
    "monthly_credit_limit" numeric(12,3),
    "plan_credit_allowance" numeric(12,3),
    "override_reason" "text",
    "overridden_by" "uuid",
    CONSTRAINT "ai_platform_org_settings_daily_limit_check" CHECK (("daily_call_limit" > 0)),
    CONSTRAINT "ai_platform_org_settings_monthly_limit_check" CHECK (("monthly_call_limit" > 0))
);


ALTER TABLE "public"."ai_platform_org_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."ai_platform_org_settings" IS 'Per-org AI allowance (calls/day + calls/month). Missing row = platform defaults + enabled.';



COMMENT ON COLUMN "public"."ai_platform_org_settings"."daily_cost_usd_limit" IS 'Org-level daily estimated-cost USD cap override. NULL = inherit from ai_platform_global_settings.default_daily_cost_usd_limit.';



COMMENT ON COLUMN "public"."ai_platform_org_settings"."daily_credit_limit" IS 'Org-level daily credit cap override. NULL = inherit ai_platform_global_settings.default_daily_credit_limit.';



COMMENT ON COLUMN "public"."ai_platform_org_settings"."monthly_credit_limit" IS 'Org-level monthly credit allowance override. NULL = inherit ai_platform_global_settings.default_monthly_credit_limit. Once exceeded, calls draw from ai_platform_org_credit_wallet instead of being blocked (if the wallet has a positive balance).';



COMMENT ON COLUMN "public"."ai_platform_org_settings"."plan_credit_allowance" IS 'Monthly credit allowance synced from the org plan (syncAiCreditsFromPlan). Not an override.';



COMMENT ON COLUMN "public"."ai_platform_org_settings"."override_reason" IS 'Why a non-NULL limit column on this row exists. Set by super admin (or the migration for legacy host-set values).';



CREATE TABLE IF NOT EXISTS "public"."ai_platform_property_settings" (
    "property_id" "uuid" NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "enabled" boolean DEFAULT true NOT NULL,
    "daily_call_limit" integer,
    "monthly_call_limit" integer,
    "daily_cost_usd_limit" numeric(12,6),
    "updated_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "daily_credit_limit" numeric(12,3),
    "monthly_credit_limit" numeric(12,3),
    "feature_configs" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "override_reason" "text",
    "overridden_by" "uuid",
    CONSTRAINT "ai_platform_property_settings_daily_limit_check" CHECK ((("daily_call_limit" IS NULL) OR ("daily_call_limit" > 0))),
    CONSTRAINT "ai_platform_property_settings_monthly_limit_check" CHECK ((("monthly_call_limit" IS NULL) OR ("monthly_call_limit" > 0)))
);


ALTER TABLE "public"."ai_platform_property_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."ai_platform_property_settings" IS 'Per-property AI overrides. NULL limits = inherit from organization settings.';



COMMENT ON COLUMN "public"."ai_platform_property_settings"."daily_credit_limit" IS 'Per-property daily credit cap override. NULL = inherit from organization settings.';



COMMENT ON COLUMN "public"."ai_platform_property_settings"."monthly_credit_limit" IS 'Per-property monthly credit cap override. NULL = inherit from organization settings.';



COMMENT ON COLUMN "public"."ai_platform_property_settings"."feature_configs" IS 'Per-feature JSON config blobs keyed by feature id (e.g. voice_receptionist).';



CREATE TABLE IF NOT EXISTS "public"."ai_platform_property_usage_daily" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "property_id" "uuid" NOT NULL,
    "usage_date" "date" NOT NULL,
    "call_count" integer DEFAULT 0 NOT NULL,
    "input_tokens" bigint DEFAULT 0 NOT NULL,
    "output_tokens" bigint DEFAULT 0 NOT NULL,
    "estimated_cost_usd" numeric(12,6) DEFAULT 0 NOT NULL,
    "credits_consumed" numeric(12,3) DEFAULT 0 NOT NULL
);


ALTER TABLE "public"."ai_platform_property_usage_daily" OWNER TO "postgres";


COMMENT ON TABLE "public"."ai_platform_property_usage_daily" IS 'Rolling daily counters for AI usage per property — backs property-level quota checks and cost visibility.';



CREATE TABLE IF NOT EXISTS "public"."ai_platform_response_cache" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "feature" "text" NOT NULL,
    "fingerprint" "text" NOT NULL,
    "provider" "text" NOT NULL,
    "model" "text" NOT NULL,
    "response_text" "text" NOT NULL,
    "input_tokens" integer,
    "output_tokens" integer,
    "estimated_cost_usd" numeric(12,6),
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expires_at" timestamp with time zone DEFAULT ("now"() + '01:00:00'::interval) NOT NULL
);


ALTER TABLE "public"."ai_platform_response_cache" OWNER TO "postgres";


COMMENT ON TABLE "public"."ai_platform_response_cache" IS 'Short-term deterministic cache for AI responses keyed by feature + prompt fingerprint.';



CREATE TABLE IF NOT EXISTS "public"."ai_platform_usage_daily" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "usage_date" "date" NOT NULL,
    "call_count" integer DEFAULT 0 NOT NULL,
    "input_tokens" bigint DEFAULT 0 NOT NULL,
    "output_tokens" bigint DEFAULT 0 NOT NULL,
    "estimated_cost_usd" numeric(12,6) DEFAULT 0 NOT NULL,
    "credits_consumed" numeric(12,3) DEFAULT 0 NOT NULL
);


ALTER TABLE "public"."ai_platform_usage_daily" OWNER TO "postgres";


COMMENT ON TABLE "public"."ai_platform_usage_daily" IS 'Rolling daily counters for org AI usage — backs quota checks and admin visibility.';



CREATE TABLE IF NOT EXISTS "public"."ai_platform_usage_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "property_id" "uuid",
    "feature" "text" NOT NULL,
    "provider" "text" NOT NULL,
    "model" "text" NOT NULL,
    "input_tokens" integer,
    "output_tokens" integer,
    "estimated_cost_usd" numeric(12,6),
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "actor_user_id" "uuid",
    "actor_type" "text",
    "duration_seconds" numeric,
    "cost_basis" "text" DEFAULT 'tokens'::"text" NOT NULL,
    "credits_consumed" numeric(12,3),
    "prompt_id" "text",
    "prompt_version" "text",
    "latency_ms" integer,
    "status" "text" DEFAULT 'success'::"text" NOT NULL,
    "error_code" "text",
    "request_id" "text",
    "cache_hit" boolean DEFAULT false NOT NULL,
    "fallback_used" boolean DEFAULT false NOT NULL,
    CONSTRAINT "ai_platform_usage_events_actor_type_check" CHECK ((("actor_type" IS NULL) OR ("actor_type" = ANY (ARRAY['staff'::"text", 'guest'::"text", 'system'::"text"])))),
    CONSTRAINT "ai_platform_usage_events_cost_basis_check" CHECK (("cost_basis" = ANY (ARRAY['tokens'::"text", 'duration'::"text"]))),
    CONSTRAINT "ai_platform_usage_events_status_check" CHECK (("status" = ANY (ARRAY['success'::"text", 'error'::"text"])))
);


ALTER TABLE "public"."ai_platform_usage_events" OWNER TO "postgres";


COMMENT ON TABLE "public"."ai_platform_usage_events" IS 'Append-only AI call audit log (feature, model, token counts, estimated USD).';



COMMENT ON COLUMN "public"."ai_platform_usage_events"."actor_user_id" IS 'Who triggered this call (staff/guest auth.users id), when known. Attribution only — not a quota axis (org/property remain the only enforcement axes).';



COMMENT ON COLUMN "public"."ai_platform_usage_events"."actor_type" IS 'staff = admin/org/property member action; guest = authenticated guest portal action; system = automated (cron, webhook, auto-reply).';



COMMENT ON COLUMN "public"."ai_platform_usage_events"."cost_basis" IS 'tokens = estimated via aiModelRouter input/output rates; duration = per-minute estimate (voice_receptionist only).';



COMMENT ON COLUMN "public"."ai_platform_usage_events"."credits_consumed" IS 'Derived from estimated_cost_usd via ai_platform_global_settings.credit_unit_usd. 0 on cache hits. NULL for events recorded before this column existed.';



COMMENT ON COLUMN "public"."ai_platform_usage_events"."prompt_version" IS 'Version of the prompt module (_shared/ai/prompts) that produced this call, so quality regressions are attributable.';



COMMENT ON COLUMN "public"."ai_platform_usage_events"."status" IS 'success = billed call; error = failed provider call (zero cost, not counted against quotas).';



CREATE TABLE IF NOT EXISTS "public"."ai_voice_receptionist_org_settings" (
    "organization_id" "uuid" NOT NULL,
    "enabled" boolean DEFAULT false NOT NULL,
    "voice_id" "text" DEFAULT 'Kore'::"text" NOT NULL,
    "persona_prompt" "text",
    "disabled_property_ids" "uuid"[] DEFAULT '{}'::"uuid"[] NOT NULL,
    "updated_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "ai_voice_receptionist_org_settings_persona_length_check" CHECK ((("persona_prompt" IS NULL) OR ("char_length"("persona_prompt") <= 300)))
);


ALTER TABLE "public"."ai_voice_receptionist_org_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."ai_voice_receptionist_org_settings" IS 'Org-level voice receptionist opt-in, voice, persona, and per-property opt-out list.';



CREATE SEQUENCE IF NOT EXISTS "public"."app_settings_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."app_settings_id_seq" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."app_settings" (
    "id" integer DEFAULT "nextval"('"public"."app_settings_id_seq"'::"regclass") NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "email_to" "text",
    "email_reply_to" "text",
    "parking_owner_emails" "text",
    "sd_refund_cron_email_lead_minutes" integer,
    "sd_refund_cron_max_checkout_age_days" integer,
    "public_guest_app_origin" "text",
    "facebook_reviews_url" "text",
    "email_logo_url" "text",
    "default_parking_rate_guest" numeric(12,2),
    "gcash_name" "text",
    "gcash_number" "text",
    "gcash_qr_image_url" "text",
    "gaf_unit_owner" "text",
    "gaf_tower_and_unit_number" "text",
    "gaf_guests_onsite_contact_person" "text",
    "gaf_owner_contact_number" "text",
    "gaf_unit_owner_signature_url" "text",
    "payment_methods" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "external_reviews" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "property_id" "uuid",
    "payment_provider" "text" DEFAULT 'GCash'::"text",
    "automation_toggles" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "brand_color" "text",
    "airbnb_url" "text",
    "instagram_url" "text",
    "tiktok_url" "text",
    "weekday_nightly_rate" numeric(12,2),
    "weekend_nightly_rate" numeric(12,2),
    "default_down_payment" numeric(12,2),
    "default_security_deposit" numeric(12,2),
    "default_pet_fee" numeric(12,2),
    "default_guest_additional_fee" numeric(12,2),
    "pricing_holiday_rules" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "telegram_global_bot_token_encrypted" "text",
    "document_requirements_override" "jsonb",
    "vouchers_enabled" boolean DEFAULT false NOT NULL,
    "voucher_prizes" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "voucher_reveal_style" "text" DEFAULT 'reel'::"text" NOT NULL,
    CONSTRAINT "app_settings_default_down_payment_check" CHECK ((("default_down_payment" IS NULL) OR ("default_down_payment" >= (0)::numeric))),
    CONSTRAINT "app_settings_default_guest_additional_fee_check" CHECK ((("default_guest_additional_fee" IS NULL) OR ("default_guest_additional_fee" >= (0)::numeric))),
    CONSTRAINT "app_settings_default_parking_rate_guest_check" CHECK ((("default_parking_rate_guest" IS NULL) OR ("default_parking_rate_guest" > (0)::numeric))),
    CONSTRAINT "app_settings_default_pet_fee_check" CHECK ((("default_pet_fee" IS NULL) OR ("default_pet_fee" >= (0)::numeric))),
    CONSTRAINT "app_settings_default_security_deposit_check" CHECK ((("default_security_deposit" IS NULL) OR ("default_security_deposit" >= (0)::numeric))),
    CONSTRAINT "app_settings_external_reviews_is_array" CHECK (("jsonb_typeof"("external_reviews") = 'array'::"text")),
    CONSTRAINT "app_settings_sd_refund_cron_email_lead_minutes_check" CHECK ((("sd_refund_cron_email_lead_minutes" IS NULL) OR (("sd_refund_cron_email_lead_minutes" >= 0) AND ("sd_refund_cron_email_lead_minutes" <= 10080)))),
    CONSTRAINT "app_settings_sd_refund_cron_max_checkout_age_days_check" CHECK ((("sd_refund_cron_max_checkout_age_days" IS NULL) OR (("sd_refund_cron_max_checkout_age_days" >= 0) AND ("sd_refund_cron_max_checkout_age_days" <= 365)))),
    CONSTRAINT "app_settings_voucher_reveal_style_check" CHECK (("voucher_reveal_style" = ANY (ARRAY['reel'::"text", 'wheel'::"text", 'flip'::"text"]))),
    CONSTRAINT "app_settings_weekday_nightly_rate_check" CHECK ((("weekday_nightly_rate" IS NULL) OR ("weekday_nightly_rate" >= (0)::numeric))),
    CONSTRAINT "app_settings_weekend_nightly_rate_check" CHECK ((("weekend_nightly_rate" IS NULL) OR ("weekend_nightly_rate" >= (0)::numeric)))
);


ALTER TABLE "public"."app_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."app_settings" IS 'Single-row operator config editable from Admin → Settings. NULL columns fall back to Edge env vars.';



COMMENT ON COLUMN "public"."app_settings"."facebook_reviews_url" IS 'Property Facebook page URL. Falls back to org_settings.facebook_reviews_url when unset.';



COMMENT ON COLUMN "public"."app_settings"."gcash_name" IS 'GCash account display name on guest form Payment step. NULL → env GCASH_NAME → default.';



COMMENT ON COLUMN "public"."app_settings"."gcash_number" IS 'GCash mobile number on guest form Payment step. NULL → env GCASH_NUMBER → default.';



COMMENT ON COLUMN "public"."app_settings"."gcash_qr_image_url" IS 'Public URL of the GCash/InstaPay QR image shown on the guest form Payment step and ready-for-check-in email. When null, falls back to {public_guest_app_origin}/images/kame-home-gcash-qr-payment.jpg.';



COMMENT ON COLUMN "public"."app_settings"."gaf_unit_owner" IS 'Unit owner name printed on Guest Advise Form (GAF) PDF.';



COMMENT ON COLUMN "public"."app_settings"."gaf_tower_and_unit_number" IS 'Tower and unit label on GAF PDF (e.g. Monaco 2604).';



COMMENT ON COLUMN "public"."app_settings"."gaf_guests_onsite_contact_person" IS 'Guests'' on-site contact person on the GAF Unit Owner / SPA Details row.';



COMMENT ON COLUMN "public"."app_settings"."gaf_owner_contact_number" IS 'Owner contact phone on GAF PDF.';



COMMENT ON COLUMN "public"."app_settings"."gaf_unit_owner_signature_url" IS 'Public URL for Unit Owner/SPA signature drawn on GAF PDF; NULL uses template default.';



COMMENT ON COLUMN "public"."app_settings"."payment_methods" IS 'Array of { id, provider, accountName, accountNumber, qrImageUrl, isPrimary }. Primary syncs to legacy gcash_* columns.';



COMMENT ON COLUMN "public"."app_settings"."external_reviews" IS 'Up to 5 owner-submitted Facebook/Airbnb reviews with proof; moderation_status pending until super-admin approval.';



COMMENT ON COLUMN "public"."app_settings"."payment_provider" IS 'Bank or e-wallet shown on guest form + check-in email (e.g. GCash, Maya, BDO). Account details stay in gcash_name / gcash_number / gcash_qr_image_url.';



COMMENT ON COLUMN "public"."app_settings"."automation_toggles" IS 'Per-property master switches for automated emails (emailNewBookingRequest, emailGafRequest, …).';



COMMENT ON COLUMN "public"."app_settings"."brand_color" IS 'Property brand hex (#RRGGBB). Falls back to organizations.settings.brandColor when unset.';



COMMENT ON COLUMN "public"."app_settings"."airbnb_url" IS 'Property Airbnb listing URL. Falls back to org_settings.airbnb_url when unset.';



COMMENT ON COLUMN "public"."app_settings"."instagram_url" IS 'Property Instagram profile URL. Falls back to org_settings.instagram_url when unset.';



COMMENT ON COLUMN "public"."app_settings"."tiktok_url" IS 'Property TikTok profile URL. Falls back to org_settings.tiktok_url when unset.';



COMMENT ON COLUMN "public"."app_settings"."weekday_nightly_rate" IS 'Default Mon–Thu nightly rate (property Pricing page / ReviewPricingForm).';



COMMENT ON COLUMN "public"."app_settings"."weekend_nightly_rate" IS 'Default Fri–Sun nightly rate.';



COMMENT ON COLUMN "public"."app_settings"."default_down_payment" IS 'Default down payment for new booking pricing review.';



COMMENT ON COLUMN "public"."app_settings"."default_security_deposit" IS 'Default security deposit for new booking pricing review.';



COMMENT ON COLUMN "public"."app_settings"."default_pet_fee" IS 'Default pet fee when booking has pets.';



COMMENT ON COLUMN "public"."app_settings"."default_guest_additional_fee" IS 'Default extra guest fee per pax.';



COMMENT ON COLUMN "public"."app_settings"."pricing_holiday_rules" IS 'Array of { id, name, startDate, endDate, percentage } — PH holiday premiums for pricing calendar and ReviewPricingForm.';



COMMENT ON COLUMN "public"."app_settings"."telegram_global_bot_token_encrypted" IS 'Optional shared Telegram bot token (AES-256-GCM). Pre-fills notification modules when module token is unset.';



COMMENT ON COLUMN "public"."app_settings"."document_requirements_override" IS 'When set, replaces developments.settings.workflowDefaults.documentRequirements wholesale';



COMMENT ON COLUMN "public"."app_settings"."vouchers_enabled" IS 'When true, offer a next-stay voucher after the guest review (SD form / guest-review). Default false; hosts opt in.';



COMMENT ON COLUMN "public"."app_settings"."voucher_prizes" IS 'Host-configured next-stay prizes [{code, percentOff, chancePercent}]. Empty array = platform % defaults. Legacy amount/weight rows are ignored.';



COMMENT ON COLUMN "public"."app_settings"."voucher_reveal_style" IS 'Guest voucher award animation: reel (slot scroll), wheel (spin), flip (card).';



CREATE TABLE IF NOT EXISTS "public"."booking_ai_reviews" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "booking_id" "uuid" NOT NULL,
    "property_id" "uuid",
    "job_status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "stay_details_status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "guests_status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "parking_status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "pets_status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "pricing_status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "stay_details_result" "jsonb",
    "guests_result" "jsonb",
    "parking_result" "jsonb",
    "pets_result" "jsonb",
    "pricing_result" "jsonb",
    "flag_count" integer DEFAULT 0 NOT NULL,
    "has_blocking_flag" boolean DEFAULT false NOT NULL,
    "triggered_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "booking_ai_reviews_guests_status_check" CHECK (("guests_status" = ANY (ARRAY['pending'::"text", 'processing'::"text", 'completed'::"text", 'failed'::"text", 'skipped'::"text"]))),
    CONSTRAINT "booking_ai_reviews_job_status_check" CHECK (("job_status" = ANY (ARRAY['pending'::"text", 'processing'::"text", 'completed'::"text", 'failed'::"text"]))),
    CONSTRAINT "booking_ai_reviews_parking_status_check" CHECK (("parking_status" = ANY (ARRAY['pending'::"text", 'processing'::"text", 'completed'::"text", 'failed'::"text", 'skipped'::"text"]))),
    CONSTRAINT "booking_ai_reviews_pets_status_check" CHECK (("pets_status" = ANY (ARRAY['pending'::"text", 'processing'::"text", 'completed'::"text", 'failed'::"text", 'skipped'::"text"]))),
    CONSTRAINT "booking_ai_reviews_pricing_status_check" CHECK (("pricing_status" = ANY (ARRAY['pending'::"text", 'processing'::"text", 'completed'::"text", 'failed'::"text", 'skipped'::"text"]))),
    CONSTRAINT "booking_ai_reviews_section_status_check" CHECK (("stay_details_status" = ANY (ARRAY['pending'::"text", 'processing'::"text", 'completed'::"text", 'failed'::"text", 'skipped'::"text"])))
);


ALTER TABLE "public"."booking_ai_reviews" OWNER TO "postgres";


COMMENT ON TABLE "public"."booking_ai_reviews" IS 'Per-booking AI summary & validation job results, section by section.';



COMMENT ON COLUMN "public"."booking_ai_reviews"."job_status" IS 'Overall job status: pending, processing, completed, failed.';



COMMENT ON COLUMN "public"."booking_ai_reviews"."stay_details_result" IS 'JSONB {summary, flags[], fingerprint, reused, updated_at}.';



COMMENT ON COLUMN "public"."booking_ai_reviews"."guests_result" IS 'JSONB {summary, flags[], fingerprint, reused, updated_at}.';



COMMENT ON COLUMN "public"."booking_ai_reviews"."parking_result" IS 'JSONB {summary, flags[], fingerprint, reused, updated_at}.';



COMMENT ON COLUMN "public"."booking_ai_reviews"."pets_result" IS 'JSONB {summary, flags[], fingerprint, reused, updated_at}.';



COMMENT ON COLUMN "public"."booking_ai_reviews"."pricing_result" IS 'JSONB {summary, flags[], fingerprint, reused, updated_at}.';



COMMENT ON COLUMN "public"."booking_ai_reviews"."flag_count" IS 'Total number of flags across all sections.';



COMMENT ON COLUMN "public"."booking_ai_reviews"."has_blocking_flag" IS 'True when at least one section has a blocking flag.';



CREATE TABLE IF NOT EXISTS "public"."booking_cancellation_requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "booking_id" "uuid" NOT NULL,
    "property_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'open'::"text" NOT NULL,
    "reason_code" "text" NOT NULL,
    "reason_note" "text",
    "host_message" "text",
    "requested_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "resolved_at" timestamp with time zone,
    "resolved_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "booking_cancellation_requests_status_check" CHECK (("status" = ANY (ARRAY['open'::"text", 'approved'::"text", 'declined'::"text", 'withdrawn'::"text", 'expired'::"text"])))
);


ALTER TABLE "public"."booking_cancellation_requests" OWNER TO "postgres";


COMMENT ON TABLE "public"."booking_cancellation_requests" IS 'Guest cancellation requests when the policy is request-mode. One open request per booking.';



CREATE TABLE IF NOT EXISTS "public"."booking_refunds" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "booking_id" "uuid" NOT NULL,
    "property_id" "uuid" NOT NULL,
    "organization_id" "uuid",
    "kind" "text" DEFAULT 'cancellation'::"text" NOT NULL,
    "amount_due_php" numeric(12,2) DEFAULT 0 NOT NULL,
    "amount_paid_php" numeric(12,2),
    "breakdown" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "method" "text",
    "bank" "text",
    "account_name" "text",
    "account_number" "text",
    "phone" "text",
    "proof_url" "text",
    "sent_at" timestamp with time zone,
    "created_by" "uuid",
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "booking_refunds_kind_check" CHECK (("kind" = ANY (ARRAY['cancellation'::"text", 'goodwill'::"text"]))),
    CONSTRAINT "booking_refunds_status_check" CHECK (("status" = ANY (ARRAY['not_due'::"text", 'awaiting_guest_details'::"text", 'pending'::"text", 'sent'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "public"."booking_refunds" OWNER TO "postgres";


COMMENT ON TABLE "public"."booking_refunds" IS 'Refund owed to a guest after a cancellation or goodwill adjustment. Host sends the money manually and marks it sent.';



CREATE TABLE IF NOT EXISTS "public"."booking_review_windows" (
    "booking_id" "uuid" NOT NULL,
    "property_id" "uuid" NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "opens_at" timestamp with time zone NOT NULL,
    "closes_at" timestamp with time zone NOT NULL,
    "published_at" timestamp with time zone,
    "guest_request_sent_at" timestamp with time zone,
    "guest_reminder_sent_at" timestamp with time zone,
    "host_reminder_notified_at" timestamp with time zone,
    "closed_reason" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "auto_review_paused" boolean DEFAULT false NOT NULL,
    "auto_review_skipped_reason" "text",
    CONSTRAINT "booking_review_windows_closed_reason_check" CHECK (("closed_reason" = ANY (ARRAY['published'::"text", 'expired'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "public"."booking_review_windows" OWNER TO "postgres";


COMMENT ON TABLE "public"."booking_review_windows" IS 'One row per booking eligible for two-way reviews — anchors the 14-day double-blind window (opens_at/closes_at) and tracks idempotent email/notification sends.';



COMMENT ON COLUMN "public"."booking_review_windows"."auto_review_paused" IS 'Host paused auto-review for this booking. Cron skips until cleared.';



COMMENT ON COLUMN "public"."booking_review_windows"."auto_review_skipped_reason" IS 'Set by review-lifecycle-cron when auto-review decides not to review this booking; the host reviews manually.';



CREATE TABLE IF NOT EXISTS "public"."calendar_export_reads" (
    "id" bigint NOT NULL,
    "property_id" "uuid" NOT NULL,
    "channel" "text" NOT NULL,
    "ranges_hash" "text" NOT NULL,
    "ranges" "jsonb" NOT NULL,
    "first_read_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "last_read_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "read_count" integer DEFAULT 1 NOT NULL,
    CONSTRAINT "calendar_export_reads_channel_check" CHECK (("channel" = ANY (ARRAY['all'::"text", 'airbnb'::"text", 'agoda'::"text", 'booking_com'::"text"])))
);


ALTER TABLE "public"."calendar_export_reads" OWNER TO "postgres";


COMMENT ON TABLE "public"."calendar_export_reads" IS 'Served export ranges per property and channel (200 and 304). Drives per-channel read health and echo detection. Date ranges only, never guest data.';



ALTER TABLE "public"."calendar_export_reads" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."calendar_export_reads_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."calendar_sync_events" (
    "id" bigint NOT NULL,
    "feed_id" "uuid" NOT NULL,
    "run_id" "uuid" NOT NULL,
    "external_uid" "text",
    "action" "text" NOT NULL,
    "start_date" "date",
    "end_date" "date",
    "summary" "text",
    "blocked_date_id" "uuid",
    "booking_id" "uuid",
    "detail" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "calendar_sync_events_action_check" CHECK (("action" = ANY (ARRAY['block_created'::"text", 'block_updated'::"text", 'block_removed'::"text", 'booking_created'::"text", 'booking_cancelled'::"text", 'booking_rescheduled'::"text", 'booking_linked'::"text", 'conflict_detected'::"text", 'skipped'::"text", 'error'::"text"])))
);


ALTER TABLE "public"."calendar_sync_events" OWNER TO "postgres";


ALTER TABLE "public"."calendar_sync_events" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."calendar_sync_events_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."calendar_sync_runs" (
    "id" bigint NOT NULL,
    "feed_id" "uuid" NOT NULL,
    "property_id" "uuid" NOT NULL,
    "provider" "text" NOT NULL,
    "status" "text" NOT NULL,
    "error_code" "text",
    "duration_ms" integer NOT NULL,
    "started_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."calendar_sync_runs" OWNER TO "postgres";


COMMENT ON TABLE "public"."calendar_sync_runs" IS 'One row per feed run (synced | not_modified | unchanged | skipped | error). Source for cadence, p95 duration and per-channel failure rate.';



ALTER TABLE "public"."calendar_sync_runs" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."calendar_sync_runs_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."custom_pages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "property_id" "uuid" NOT NULL,
    "page_type" "text" NOT NULL,
    "template_key" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "custom_pages_page_type_check" CHECK (("page_type" = ANY (ARRAY['stay_guide'::"text", 'property_showcase'::"text"])))
);


ALTER TABLE "public"."custom_pages" OWNER TO "postgres";


COMMENT ON TABLE "public"."custom_pages" IS 'Per-property template selection for stay_guide and property_showcase (template_key allowlisted in edge).';



CREATE TABLE IF NOT EXISTS "public"."developments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "slug" "text" NOT NULL,
    "name" "text" NOT NULL,
    "developer_name" "text",
    "type" "text" DEFAULT 'CONDOMINIUM'::"text" NOT NULL,
    "status" "text" DEFAULT 'ACTIVE'::"text" NOT NULL,
    "location" "text",
    "city" "text",
    "description" "text",
    "cover_image_url" "text",
    "settings" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "developments_status_check" CHECK (("status" = ANY (ARRAY['ACTIVE'::"text", 'INACTIVE'::"text"]))),
    CONSTRAINT "developments_type_check" CHECK (("type" = ANY (ARRAY['CONDOMINIUM'::"text", 'SUBDIVISION'::"text", 'MIXED_USE'::"text", 'TOWNHOUSE'::"text", 'COMMERCIAL'::"text"])))
);


ALTER TABLE "public"."developments" OWNER TO "postgres";


COMMENT ON TABLE "public"."developments" IS 'RLS enabled with no policy (doc 22 Phase 22.1) — edge-function/service-role access only, no direct browser reads.';



CREATE TABLE IF NOT EXISTS "public"."email_suppressions" (
    "email" "text" NOT NULL,
    "reason" "text" NOT NULL,
    "event_type" "text" NOT NULL,
    "message_id" "text",
    "detail" "text",
    "suppressed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "email_suppressions_reason_check" CHECK (("reason" = ANY (ARRAY['bounced'::"text", 'complained'::"text"])))
);


ALTER TABLE "public"."email_suppressions" OWNER TO "postgres";


COMMENT ON TABLE "public"."email_suppressions" IS 'Resend bounce/complaint suppression list. Checked by every send path whose recipient is an external guest/host address (booking acknowledgement, ready-for-check-in, SD refund form request, support-ticket reply notify, support-ticket status notify) before calling the Resend API. Sends to operator-controlled inboxes (ops EMAIL_TO/EMAIL_REPLY_TO, parking_owner_emails, SUPPORT_TEAM_EMAIL) are intentionally not gated — those addresses are configured by the property/platform operator, not a bounce-prone third party. Edge-only, no direct browser access.';



COMMENT ON COLUMN "public"."email_suppressions"."email" IS 'Lowercased recipient address (primary key — one row per address, most recent event wins via upsert).';



COMMENT ON COLUMN "public"."email_suppressions"."reason" IS 'bounced = hard/soft bounce; complained = spam complaint. Both stop future sends.';



COMMENT ON COLUMN "public"."email_suppressions"."event_type" IS 'Raw Resend event type (email.bounced, email.complained) for debugging.';



COMMENT ON COLUMN "public"."email_suppressions"."message_id" IS 'Resend message id from the triggering event, for cross-referencing the Resend dashboard.';



COMMENT ON COLUMN "public"."email_suppressions"."detail" IS 'Bounce/complaint subtype or reason text from the webhook payload, if present.';



COMMENT ON COLUMN "public"."email_suppressions"."suppressed_at" IS 'When this address was last (re-)suppressed. Upserted on repeat events.';



CREATE TABLE IF NOT EXISTS "public"."feature_availability_overrides" (
    "feature_key" "text" NOT NULL,
    "is_enabled" boolean DEFAULT true NOT NULL,
    "reason" "text",
    "message" "text",
    "expected_back_at" timestamp with time zone,
    "auto_restore" boolean DEFAULT false NOT NULL,
    "show_banner" boolean DEFAULT false NOT NULL,
    "super_admin_bypass" boolean DEFAULT true NOT NULL,
    "disabled_at" timestamp with time zone,
    "updated_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "feature_availability_auto_restore_needs_time" CHECK (((NOT "auto_restore") OR ("expected_back_at" IS NOT NULL))),
    CONSTRAINT "feature_availability_other_needs_message" CHECK ((("reason" IS DISTINCT FROM 'other'::"text") OR ("message" IS NOT NULL))),
    CONSTRAINT "feature_availability_overrides_feature_key_check" CHECK (("feature_key" ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$'::"text")),
    CONSTRAINT "feature_availability_overrides_message_check" CHECK ((("message" IS NULL) OR ("char_length"("message") <= 280))),
    CONSTRAINT "feature_availability_overrides_reason_check" CHECK (("reason" = ANY (ARRAY['maintenance'::"text", 'provider_issue'::"text", 'coming_soon'::"text", 'under_review'::"text", 'paused'::"text", 'other'::"text"]))),
    CONSTRAINT "feature_availability_reason_when_off" CHECK (("is_enabled" OR ("reason" IS NOT NULL)))
);


ALTER TABLE "public"."feature_availability_overrides" OWNER TO "postgres";


COMMENT ON TABLE "public"."feature_availability_overrides" IS 'Super-admin manual on/off switch per catalog key (see _shared/featureAvailabilityCatalog.ts). Row kept on re-enable so the admin list shows last-changed history; catalog is code, this table only stores overrides. No RLS policies: service-role only via feature-availability / get-feature-availability edge functions.';



COMMENT ON COLUMN "public"."feature_availability_overrides"."feature_key" IS 'Dot-path catalog key, e.g. inbox.meta.reply. Validated against the catalog by the feature-availability edge function; an unknown key with a lingering row is surfaced as Unused in super admin.';



COMMENT ON COLUMN "public"."feature_availability_overrides"."auto_restore" IS 'When true and expected_back_at has passed, the resolver treats the feature as available again at read time — no cron needed.';



COMMENT ON COLUMN "public"."feature_availability_overrides"."super_admin_bypass" IS 'When true, a super admin viewing the surface still sees it as available (background jobs never bypass).';



CREATE TABLE IF NOT EXISTS "public"."finance_line_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "kind" "text" NOT NULL,
    "label" "text" NOT NULL,
    "amount" numeric(12,2) NOT NULL,
    "category" "text",
    "occurred_on" "date" NOT NULL,
    "notes" "text",
    "receipt_path" "text",
    "created_by" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "recurrence_series_id" "uuid",
    "recurrence_interval" "text",
    "property_id" "uuid",
    "telegram_reminder_enabled" boolean DEFAULT false NOT NULL,
    "telegram_due_date" "date",
    "telegram_days_before" integer DEFAULT 3 NOT NULL,
    "telegram_reminder_interval" "text" DEFAULT 'daily_noon'::"text" NOT NULL,
    "telegram_message_template" "text",
    "paid_at" timestamp with time zone,
    "parking_id" "uuid",
    CONSTRAINT "finance_line_items_amount_check" CHECK (("amount" >= (0)::numeric)),
    CONSTRAINT "finance_line_items_asset_scope_check" CHECK ((((("property_id" IS NOT NULL))::integer + (("parking_id" IS NOT NULL))::integer) = 1)),
    CONSTRAINT "finance_line_items_kind_check" CHECK (("kind" = ANY (ARRAY['expense'::"text", 'income'::"text"]))),
    CONSTRAINT "finance_line_items_recurrence_interval_check" CHECK ((("recurrence_interval" IS NULL) OR ("recurrence_interval" = ANY (ARRAY['daily'::"text", 'weekly'::"text", 'monthly'::"text", 'every_2_months'::"text", 'quarterly'::"text", 'yearly'::"text"])))),
    CONSTRAINT "finance_line_items_telegram_days_before_check" CHECK ((("telegram_days_before" >= 0) AND ("telegram_days_before" <= 90))),
    CONSTRAINT "finance_line_items_telegram_reminder_interval_check" CHECK (("telegram_reminder_interval" = ANY (ARRAY['hourly'::"text", 'every_2_hours'::"text", 'every_4_hours'::"text", 'every_12_hours'::"text", 'daily_noon'::"text"])))
);


ALTER TABLE "public"."finance_line_items" OWNER TO "postgres";


COMMENT ON TABLE "public"."finance_line_items" IS 'Property-wide finance lines (rent, utilities, etc.) — admin-only via edge functions.';



COMMENT ON COLUMN "public"."finance_line_items"."kind" IS 'expense | income';



COMMENT ON COLUMN "public"."finance_line_items"."occurred_on" IS 'Manila calendar date for reporting period filters.';



COMMENT ON COLUMN "public"."finance_line_items"."recurrence_series_id" IS 'Shared id for materialized occurrences of the same recurring transaction.';



COMMENT ON COLUMN "public"."finance_line_items"."recurrence_interval" IS 'daily | weekly | monthly | every_2_months | quarterly | yearly; NULL for one-off lines.';



COMMENT ON COLUMN "public"."finance_line_items"."telegram_due_date" IS 'Reminder due date; NULL uses occurred_on. For recurring rows, each occurrence should match occurred_on unless scope=this override.';



COMMENT ON COLUMN "public"."finance_line_items"."telegram_days_before" IS 'Start sending this many Manila calendar days before the due date.';



COMMENT ON COLUMN "public"."finance_line_items"."telegram_reminder_interval" IS 'hourly | every_2_hours | every_4_hours | every_12_hours | daily_noon. Reminders stop when paid_at is set.';



COMMENT ON COLUMN "public"."finance_line_items"."paid_at" IS 'When set, finance Telegram reminders stop for every reminder interval.';



COMMENT ON COLUMN "public"."finance_line_items"."parking_id" IS 'Parking-scoped operating finance line. Mutually exclusive with property_id.';



CREATE TABLE IF NOT EXISTS "public"."finance_telegram_reminder_log" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "line_item_id" "uuid" NOT NULL,
    "sent_on_date" "date" NOT NULL,
    "sent_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."finance_telegram_reminder_log" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."guest_chat_ai_feedback" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "conversation_id" "uuid" NOT NULL,
    "message_id" "uuid" NOT NULL,
    "rating" smallint NOT NULL,
    "reason" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "guest_chat_ai_feedback_rating_check" CHECK (("rating" = ANY (ARRAY['-1'::integer, 1]))),
    CONSTRAINT "guest_chat_ai_feedback_reason_length" CHECK (("char_length"("reason") <= 500))
);


ALTER TABLE "public"."guest_chat_ai_feedback" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."guest_profiles" (
    "user_id" "uuid" NOT NULL,
    "display_name" "text",
    "bio" "text",
    "avatar_url" "text",
    "phone" "text",
    "location_label" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "identity_verified_at" timestamp with time zone,
    CONSTRAINT "guest_profiles_bio_len" CHECK ((("bio" IS NULL) OR ("char_length"("bio") <= 500))),
    CONSTRAINT "guest_profiles_display_name_len" CHECK ((("display_name" IS NULL) OR ("char_length"("display_name") <= 80))),
    CONSTRAINT "guest_profiles_location_len" CHECK ((("location_label" IS NULL) OR ("char_length"("location_label") <= 120)))
);


ALTER TABLE "public"."guest_profiles" OWNER TO "postgres";


COMMENT ON TABLE "public"."guest_profiles" IS 'Guest-facing profile fields for signed-in explore users.';



CREATE TABLE IF NOT EXISTS "public"."guest_requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "property_id" "uuid" NOT NULL,
    "conversation_id" "uuid",
    "guest_user_id" "uuid" NOT NULL,
    "booking_id" "uuid",
    "kind" "text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "payload" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "resolved_at" timestamp with time zone,
    "resolved_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "guest_requests_kind_check" CHECK (("kind" = ANY (ARRAY['booking_inquiry'::"text", 'early_checkin_late_checkout'::"text"]))),
    CONSTRAINT "guest_requests_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'approved'::"text", 'declined'::"text"])))
);


ALTER TABLE "public"."guest_requests" OWNER TO "postgres";


COMMENT ON TABLE "public"."guest_requests" IS 'Guest-submitted, host-reviewed requests from the AI receptionist. Approve/decline only records the decision — never auto-creates or edits a booking.';



CREATE TABLE IF NOT EXISTS "public"."guest_reviews" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "property_id" "uuid" NOT NULL,
    "booking_id" "uuid" NOT NULL,
    "star_rating" smallint NOT NULL,
    "review_text" "text",
    "media_urls" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "guest_display_name" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "feedback_tags" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "guest_user_id" "uuid",
    "category_ratings" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "private_note" "text",
    "source" "text" DEFAULT 'legacy'::"text" NOT NULL,
    "status" "text" DEFAULT 'submitted'::"text" NOT NULL,
    "submitted_at" timestamp with time zone,
    "edited_at" timestamp with time zone,
    "published_at" timestamp with time zone,
    "response_text" "text",
    "response_at" timestamp with time zone,
    "response_by" "uuid",
    "removed_at" timestamp with time zone,
    "removed_by" "uuid",
    "removed_reason" "text",
    CONSTRAINT "guest_reviews_category_ratings_object" CHECK (("jsonb_typeof"("category_ratings") = 'object'::"text")),
    CONSTRAINT "guest_reviews_media_array" CHECK (("jsonb_typeof"("media_urls") = 'array'::"text")),
    CONSTRAINT "guest_reviews_private_note_len" CHECK ((("private_note" IS NULL) OR ("char_length"("private_note") <= 1000))),
    CONSTRAINT "guest_reviews_source_check" CHECK (("source" = ANY (ARRAY['legacy'::"text", 'sd_form'::"text", 'guest_review'::"text", 'trip'::"text", 'account'::"text", 'email_link'::"text"]))),
    CONSTRAINT "guest_reviews_star_rating_check" CHECK ((("star_rating" >= 1) AND ("star_rating" <= 5))),
    CONSTRAINT "guest_reviews_status_check" CHECK (("status" = ANY (ARRAY['submitted'::"text", 'published'::"text", 'removed'::"text"])))
);


ALTER TABLE "public"."guest_reviews" OWNER TO "postgres";


COMMENT ON TABLE "public"."guest_reviews" IS 'Guest-submitted reviews of a stay. One per booking. Editable until published (double-blind with host_guest_reviews, see booking_review_windows); immutable after.';



COMMENT ON COLUMN "public"."guest_reviews"."feedback_tags" IS 'Guest-selected feedback pill ids (positive when star_rating >= 4, constructive otherwise).';



COMMENT ON COLUMN "public"."guest_reviews"."category_ratings" IS 'Keys: cleanliness, accuracy, check_in, communication, location, value — each 1-5.';



CREATE TABLE IF NOT EXISTS "public"."guest_saved_properties" (
    "user_id" "uuid" NOT NULL,
    "property_slug" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "guest_saved_properties_slug_format" CHECK (("property_slug" ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'::"text"))
);


ALTER TABLE "public"."guest_saved_properties" OWNER TO "postgres";


COMMENT ON TABLE "public"."guest_saved_properties" IS 'Guest wishlist rows keyed by public property slug. Scoped to auth.uid() via RLS.';



CREATE TABLE IF NOT EXISTS "public"."help_center_faqs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "category" "text" NOT NULL,
    "question" "text" NOT NULL,
    "answer" "text" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "is_published" boolean DEFAULT true NOT NULL,
    "source_route_guide_path" "text",
    "created_by" "text",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "origin" "text" DEFAULT 'manual'::"text" NOT NULL,
    "audience" "text" DEFAULT 'host'::"text" NOT NULL,
    "content_key" "text",
    CONSTRAINT "help_center_faqs_audience_check" CHECK (("audience" = ANY (ARRAY['host'::"text", 'guest'::"text", 'public'::"text"]))),
    CONSTRAINT "help_center_faqs_origin_check" CHECK (("origin" = ANY (ARRAY['synced'::"text", 'manual'::"text"])))
);


ALTER TABLE "public"."help_center_faqs" OWNER TO "postgres";


COMMENT ON TABLE "public"."help_center_faqs" IS 'Curated cross-cutting Help Center FAQs. origin = synced is owned by the docs sync (docs/guides/support/faqs.md); origin = manual is super-admin authored and never touched by the sync.';



COMMENT ON COLUMN "public"."help_center_faqs"."origin" IS 'synced = owned by the docs sync; manual = super-admin authored and never touched by the sync.';



COMMENT ON COLUMN "public"."help_center_faqs"."audience" IS 'Who may see the FAQ: host, guest, or public (both host and guest surfaces).';



COMMENT ON COLUMN "public"."help_center_faqs"."content_key" IS 'Stable sync key derived from category + question. Null on manual rows.';



CREATE TABLE IF NOT EXISTS "public"."host_guest_reviews" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "booking_id" "uuid" NOT NULL,
    "property_id" "uuid" NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "guest_user_id" "uuid",
    "guest_identity_key" "text" NOT NULL,
    "overall_rating" smallint NOT NULL,
    "cleanliness_rating" smallint NOT NULL,
    "communication_rating" smallint NOT NULL,
    "house_rules_rating" smallint NOT NULL,
    "would_host_again" boolean NOT NULL,
    "strength_tags" "text"[] DEFAULT ARRAY[]::"text"[] NOT NULL,
    "issue_tags" "text"[] DEFAULT ARRAY[]::"text"[] NOT NULL,
    "review_text" "text",
    "private_note" "text",
    "internal_note" "text",
    "author_user_id" "uuid",
    "status" "text" DEFAULT 'submitted'::"text" NOT NULL,
    "submitted_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "edited_at" timestamp with time zone,
    "published_at" timestamp with time zone,
    "response_text" "text",
    "response_at" timestamp with time zone,
    "removed_at" timestamp with time zone,
    "removed_by" "uuid",
    "removed_reason" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "host_guest_reviews_cleanliness_rating_check" CHECK ((("cleanliness_rating" >= 1) AND ("cleanliness_rating" <= 5))),
    CONSTRAINT "host_guest_reviews_communication_rating_check" CHECK ((("communication_rating" >= 1) AND ("communication_rating" <= 5))),
    CONSTRAINT "host_guest_reviews_house_rules_rating_check" CHECK ((("house_rules_rating" >= 1) AND ("house_rules_rating" <= 5))),
    CONSTRAINT "host_guest_reviews_internal_note_len" CHECK ((("internal_note" IS NULL) OR ("char_length"("internal_note") <= 1000))),
    CONSTRAINT "host_guest_reviews_overall_rating_check" CHECK ((("overall_rating" >= 1) AND ("overall_rating" <= 5))),
    CONSTRAINT "host_guest_reviews_private_note_len" CHECK ((("private_note" IS NULL) OR ("char_length"("private_note") <= 1000))),
    CONSTRAINT "host_guest_reviews_response_text_len" CHECK ((("response_text" IS NULL) OR ("char_length"("response_text") <= 1000))),
    CONSTRAINT "host_guest_reviews_review_text_len" CHECK ((("review_text" IS NULL) OR ("char_length"("review_text") <= 2000))),
    CONSTRAINT "host_guest_reviews_status_check" CHECK (("status" = ANY (ARRAY['submitted'::"text", 'published'::"text", 'removed'::"text"])))
);


ALTER TABLE "public"."host_guest_reviews" OWNER TO "postgres";


COMMENT ON TABLE "public"."host_guest_reviews" IS 'Host-submitted review of a guest after a stay. One per booking. Double-blind with guest_reviews until both publish or the window closes (booking_review_windows).';



COMMENT ON COLUMN "public"."host_guest_reviews"."guest_identity_key" IS 'sha256(lower(trim(guest_email)) + REVIEW_IDENTITY_PEPPER), or booking:<id> placeholder when no email exists. Used for cross-org guest reputation lookups.';



COMMENT ON COLUMN "public"."host_guest_reviews"."internal_note" IS 'Visible only to the authoring organization''s team — never returned to other orgs or the guest.';



CREATE TABLE IF NOT EXISTS "public"."host_playbook_articles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "slug" "text" NOT NULL,
    "category" "text" NOT NULL,
    "title" "text" NOT NULL,
    "body_md" "text" NOT NULL,
    "applies_when" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."host_playbook_articles" OWNER TO "postgres";


COMMENT ON TABLE "public"."host_playbook_articles" IS 'Curated tips/tutorials matched against the analytics bundle (applies_when) and linked from AI Performance Review improvements[].';



CREATE TABLE IF NOT EXISTS "public"."identity_verification_sessions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "token_hash" "text" NOT NULL,
    "subject_kind" "text" NOT NULL,
    "guest_user_id" "uuid",
    "organization_id" "uuid",
    "booking_id" "uuid",
    "guest_slot" smallint,
    "subject_email_hash" "text",
    "property_id" "uuid",
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "step" "text",
    "origin_device" "text",
    "failure_reason" "text",
    "attempt_count" smallint DEFAULT 0 NOT NULL,
    "claimed_at" timestamp with time zone,
    "result_id" "uuid",
    "expires_at" timestamp with time zone NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "owner_user_id" "uuid",
    CONSTRAINT "identity_verification_sessions_guest_slot_check" CHECK ((("guest_slot" IS NULL) OR (("guest_slot" >= 1) AND ("guest_slot" <= 5)))),
    CONSTRAINT "identity_verification_sessions_origin_device_check" CHECK (("origin_device" = ANY (ARRAY['desktop'::"text", 'mobile'::"text"]))),
    CONSTRAINT "identity_verification_sessions_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'in_progress'::"text", 'captured'::"text", 'submitted'::"text", 'completed'::"text", 'failed'::"text", 'expired'::"text"]))),
    CONSTRAINT "identity_verification_sessions_subject_kind_check" CHECK (("subject_kind" = ANY (ARRAY['guest'::"text", 'org_owner'::"text"])))
);


ALTER TABLE "public"."identity_verification_sessions" OWNER TO "postgres";


COMMENT ON TABLE "public"."identity_verification_sessions" IS 'Ephemeral handoff sessions. token_hash only; the raw token is never persisted or logged.';



CREATE TABLE IF NOT EXISTS "public"."identity_verifications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "subject_kind" "text" NOT NULL,
    "guest_user_id" "uuid",
    "organization_id" "uuid",
    "booking_id" "uuid",
    "guest_slot" smallint,
    "subject_email_hash" "text",
    "verdict" "text" NOT NULL,
    "method" "text" NOT NULL,
    "provider" "text",
    "provider_ref" "text",
    "document_type" "text",
    "document_number_hash" "text",
    "document_expiry" "date",
    "full_name" "text",
    "date_of_birth" "date",
    "sex" "text",
    "nationality" "text",
    "signature_valid" boolean DEFAULT false NOT NULL,
    "liveness_passed" boolean,
    "liveness_grade" "text",
    "face_match_verdict" "text",
    "face_match_source" "text",
    "quality_score" numeric(3,2),
    "flags" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "document_front_path" "text",
    "selfie_path" "text",
    "reviewed_by" "uuid",
    "reviewed_at" timestamp with time zone,
    "review_note" "text",
    "verified_at" timestamp with time zone,
    "expires_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "owner_user_id" "uuid",
    CONSTRAINT "identity_verifications_face_match_verdict_check" CHECK (("face_match_verdict" = ANY (ARRAY['match'::"text", 'likely_match'::"text", 'unclear'::"text", 'mismatch'::"text", 'skipped'::"text"]))),
    CONSTRAINT "identity_verifications_flags_check" CHECK (("jsonb_typeof"("flags") = 'array'::"text")),
    CONSTRAINT "identity_verifications_guest_slot_check" CHECK ((("guest_slot" IS NULL) OR (("guest_slot" >= 1) AND ("guest_slot" <= 5)))),
    CONSTRAINT "identity_verifications_liveness_grade_check" CHECK (("liveness_grade" = ANY (ARRAY['clientside'::"text", 'certified'::"text"]))),
    CONSTRAINT "identity_verifications_method_check" CHECK (("method" = ANY (ARRAY['philsys_qr'::"text", 'mrz'::"text", 'document_ai'::"text", 'provider'::"text"]))),
    CONSTRAINT "identity_verifications_quality_score_check" CHECK ((("quality_score" IS NULL) OR (("quality_score" >= (0)::numeric) AND ("quality_score" <= (1)::numeric)))),
    CONSTRAINT "identity_verifications_subject_kind_check" CHECK (("subject_kind" = ANY (ARRAY['guest'::"text", 'org_owner'::"text"]))),
    CONSTRAINT "identity_verifications_subject_shape" CHECK (
CASE "subject_kind"
    WHEN 'guest'::"text" THEN (("organization_id" IS NULL) AND ("owner_user_id" IS NULL) AND ("subject_email_hash" IS NOT NULL))
    WHEN 'org_owner'::"text" THEN (("owner_user_id" IS NOT NULL) AND ("guest_user_id" IS NULL) AND ("booking_id" IS NULL))
    ELSE false
END),
    CONSTRAINT "identity_verifications_verdict_check" CHECK (("verdict" = ANY (ARRAY['verified'::"text", 'partially_verified'::"text", 'unverified'::"text", 'rejected'::"text", 'expired'::"text"])))
);


ALTER TABLE "public"."identity_verifications" OWNER TO "postgres";


COMMENT ON TABLE "public"."identity_verifications" IS 'Identity verdicts from the live capture flow. Service-role only; no client RLS policy.';



COMMENT ON COLUMN "public"."identity_verifications"."subject_email_hash" IS 'sha256(lower(trim(email)) || pepper). Raw email is never stored here.';



COMMENT ON COLUMN "public"."identity_verifications"."document_number_hash" IS 'sha256(normalized document number || pepper). Enables duplicate detection without storing the number.';



COMMENT ON COLUMN "public"."identity_verifications"."liveness_grade" IS 'clientside = on-device challenge only. certified = PAD-certified provider. Never overclaim in UI.';



COMMENT ON COLUMN "public"."identity_verifications"."owner_user_id" IS 'The host whose identity this is. Set at registration, before an organization exists; organization_id is attached by create-organization.';



CREATE TABLE IF NOT EXISTS "public"."import_batch_rows" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "batch_id" "uuid" NOT NULL,
    "row_index" integer NOT NULL,
    "raw_data" "jsonb" NOT NULL,
    "mapped_data" "jsonb",
    "resolved_property_id" "uuid",
    "validation_status" "text" DEFAULT 'valid'::"text" NOT NULL,
    "validation_errors" "jsonb",
    "committed_row_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "import_batch_rows_validation_status_check" CHECK (("validation_status" = ANY (ARRAY['valid'::"text", 'error'::"text", 'skipped'::"text"])))
);


ALTER TABLE "public"."import_batch_rows" OWNER TO "postgres";


COMMENT ON TABLE "public"."import_batch_rows" IS 'Staged import rows for preview/commit; one row per source line.';



CREATE TABLE IF NOT EXISTS "public"."import_batches" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "property_id" "uuid" NOT NULL,
    "created_by" "text" NOT NULL,
    "status" "text" DEFAULT 'uploaded'::"text" NOT NULL,
    "original_file_name" "text",
    "storage_path" "text",
    "column_headers" "jsonb",
    "column_mapping" "jsonb",
    "row_count" integer,
    "error" "text",
    "committed_at" timestamp with time zone,
    "reverted_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "import_batches_status_check" CHECK (("status" = ANY (ARRAY['uploaded'::"text", 'mapping'::"text", 'mapped'::"text", 'previewing'::"text", 'previewed'::"text", 'committing'::"text", 'committed'::"text", 'reverting'::"text", 'reverted'::"text", 'failed'::"text"])))
);


ALTER TABLE "public"."import_batches" OWNER TO "postgres";


COMMENT ON TABLE "public"."import_batches" IS 'Booking import wizard batches (CSV/Excel) — admin-only via import-* edge functions.';



CREATE TABLE IF NOT EXISTS "public"."inbox_thread_metrics" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "conversation_id" "uuid" NOT NULL,
    "first_guest_message_at" timestamp with time zone NOT NULL,
    "first_host_reply_at" timestamp with time zone,
    "responded_within_24h" boolean,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."inbox_thread_metrics" OWNER TO "postgres";


COMMENT ON TABLE "public"."inbox_thread_metrics" IS 'Per-inbox-thread Superhost response metrics. first_guest_message_at set on first inbound; first_host_reply_at on first outbound host reply.';



CREATE TABLE IF NOT EXISTS "public"."listing_slug_redirects" (
    "family" "text" NOT NULL,
    "old_slug" "text" NOT NULL,
    "listing_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "listing_slug_redirects_family_check" CHECK (("family" = ANY (ARRAY['property'::"text", 'parking'::"text", 'development'::"text"])))
);


ALTER TABLE "public"."listing_slug_redirects" OWNER TO "postgres";


COMMENT ON TABLE "public"."listing_slug_redirects" IS 'Previous public slugs per listing family. Read by get-public-property / get-public-parking / list-public-developments to answer a 301 instead of a 404 after a rename.';



CREATE TABLE IF NOT EXISTS "public"."maintenance_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "label" "text" NOT NULL,
    "category" "text",
    "scheduled_on" "date" NOT NULL,
    "notes" "text",
    "recurrence_series_id" "uuid",
    "recurrence_interval" "text",
    "telegram_reminder_enabled" boolean DEFAULT false NOT NULL,
    "telegram_due_date" "date",
    "telegram_days_before" integer DEFAULT 3 NOT NULL,
    "telegram_reminder_interval" "text" DEFAULT 'daily_noon'::"text" NOT NULL,
    "telegram_message_template" "text",
    "completed_at" timestamp with time zone,
    "created_by" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "property_id" "uuid" NOT NULL,
    CONSTRAINT "maintenance_items_recurrence_interval_check" CHECK ((("recurrence_interval" IS NULL) OR ("recurrence_interval" = ANY (ARRAY['daily'::"text", 'weekly'::"text", 'monthly'::"text", 'twice_monthly'::"text", 'every_2_months'::"text", 'quarterly'::"text", 'every_6_months'::"text", 'yearly'::"text"])))),
    CONSTRAINT "maintenance_items_telegram_days_before_check" CHECK ((("telegram_days_before" >= 0) AND ("telegram_days_before" <= 90))),
    CONSTRAINT "maintenance_items_telegram_reminder_interval_check" CHECK (("telegram_reminder_interval" = ANY (ARRAY['hourly'::"text", 'every_2_hours'::"text", 'every_4_hours'::"text", 'every_12_hours'::"text", 'daily_noon'::"text"])))
);


ALTER TABLE "public"."maintenance_items" OWNER TO "postgres";


COMMENT ON TABLE "public"."maintenance_items" IS 'Property maintenance schedules — admin-only via edge functions.';



CREATE TABLE IF NOT EXISTS "public"."maintenance_telegram_reminder_log" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "item_id" "uuid" NOT NULL,
    "sent_on_date" "date" NOT NULL,
    "sent_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."maintenance_telegram_reminder_log" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."marketing_ai_post_versions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "session_id" "uuid" NOT NULL,
    "property_id" "uuid" NOT NULL,
    "turn_id" "uuid" NOT NULL,
    "prompt" "text",
    "goal" "text" NOT NULL,
    "format" "text" NOT NULL,
    "spec" "jsonb" NOT NULL,
    "preview_path" "text",
    "parent_version_id" "uuid",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "photo_urls" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    CONSTRAINT "marketing_ai_post_versions_photo_urls_check" CHECK (("cardinality"("photo_urls") <= 6)),
    CONSTRAINT "marketing_ai_post_versions_prompt_len_check" CHECK ((("prompt" IS NULL) OR ("char_length"("prompt") <= 500))),
    CONSTRAINT "marketing_ai_post_versions_spec_object_check" CHECK (("jsonb_typeof"("spec") = 'object'::"text"))
);


ALTER TABLE "public"."marketing_ai_post_versions" OWNER TO "postgres";


COMMENT ON TABLE "public"."marketing_ai_post_versions" IS 'AI Studio post versions. spec is the art-direction spec the client compiles; turn_id groups the versions one message produced (the first turn makes four).';



COMMENT ON COLUMN "public"."marketing_ai_post_versions"."photo_urls" IS 'Listing photos the spec''s photoIndexes point into (allow-listed by the director call).';



CREATE TABLE IF NOT EXISTS "public"."marketing_ai_sessions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "property_id" "uuid" NOT NULL,
    "output" "text" NOT NULL,
    "title" "text" NOT NULL,
    "theme_key" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "deleted_at" timestamp with time zone,
    "trend_topic_key" "text",
    CONSTRAINT "marketing_ai_sessions_output_check" CHECK (("output" = ANY (ARRAY['post'::"text", 'image'::"text", 'video'::"text"]))),
    CONSTRAINT "marketing_ai_sessions_title_len_check" CHECK ((("char_length"("title") >= 1) AND ("char_length"("title") <= 120)))
);


ALTER TABLE "public"."marketing_ai_sessions" OWNER TO "postgres";


COMMENT ON TABLE "public"."marketing_ai_sessions" IS 'AI Studio conversation: one request and its refinements. Versions are jobs (photo / clip) or marketing_ai_post_versions.';



COMMENT ON COLUMN "public"."marketing_ai_sessions"."updated_at" IS 'Bumped when a version is added or the title changes; orders the AI Studio home.';



COMMENT ON COLUMN "public"."marketing_ai_sessions"."deleted_at" IS 'Soft delete (Recently deleted, 30 days).';



COMMENT ON COLUMN "public"."marketing_ai_sessions"."trend_topic_key" IS 'Marketing Trends topic this session was created from (null when it was not).';



CREATE TABLE IF NOT EXISTS "public"."marketing_calendar_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "scope" "text" NOT NULL,
    "property_id" "uuid",
    "organization_id" "uuid",
    "kind" "text" NOT NULL,
    "name" "text" NOT NULL,
    "starts_on" "date" NOT NULL,
    "ends_on" "date" NOT NULL,
    "country" "text" DEFAULT 'PH'::"text" NOT NULL,
    "region" "text",
    "weight" numeric(4,2) DEFAULT 1.00 NOT NULL,
    "source" "text",
    "metadata" "jsonb",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "marketing_calendar_events_dates_check" CHECK (("ends_on" >= "starts_on")),
    CONSTRAINT "marketing_calendar_events_kind_check" CHECK (("kind" = ANY (ARRAY['regular_holiday'::"text", 'special_non_working'::"text", 'long_weekend'::"text", 'season'::"text", 'payday'::"text", 'school_break'::"text", 'local_event'::"text", 'commercial'::"text"]))),
    CONSTRAINT "marketing_calendar_events_platform_scope_check" CHECK (((("scope" = 'platform'::"text") AND ("property_id" IS NULL)) OR (("scope" = 'property'::"text") AND ("property_id" IS NOT NULL) AND ("organization_id" IS NOT NULL)))),
    CONSTRAINT "marketing_calendar_events_scope_check" CHECK (("scope" = ANY (ARRAY['platform'::"text", 'property'::"text"])))
);


ALTER TABLE "public"."marketing_calendar_events" OWNER TO "postgres";


COMMENT ON TABLE "public"."marketing_calendar_events" IS 'Platform holiday/season rows plus host-added local events that drive Marketing Planner campaigns.';



CREATE TABLE IF NOT EXISTS "public"."marketing_generation_jobs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "property_id" "uuid" NOT NULL,
    "media_type" "text" NOT NULL,
    "job_status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "prompt" "text" NOT NULL,
    "negative_prompt" "text",
    "model" "text" NOT NULL,
    "quality_tier" "text" DEFAULT 'standard'::"text" NOT NULL,
    "aspect_ratio" "text" DEFAULT '1:1'::"text" NOT NULL,
    "image_size" "text",
    "resolution" "text",
    "duration_seconds" integer,
    "reference_paths" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "reference_urls" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "provider" "text" DEFAULT 'gemini'::"text" NOT NULL,
    "provider_operation_name" "text",
    "provider_poll_count" integer DEFAULT 0 NOT NULL,
    "last_provider_poll_at" timestamp with time zone,
    "finalize_claim_token" "uuid",
    "finalize_claimed_at" timestamp with time zone,
    "output_storage_path" "text",
    "output_url" "text",
    "output_mime_type" "text",
    "output_bytes" bigint,
    "output_width" integer,
    "output_height" integer,
    "estimated_credits" integer DEFAULT 0 NOT NULL,
    "credits_consumed" integer,
    "estimated_cost_usd" numeric(12,6),
    "usage_event_id" "uuid",
    "usage_recorded_at" timestamp with time zone,
    "error_code" "text",
    "error_message" "text",
    "expires_at" timestamp with time zone,
    "completed_at" timestamp with time zone,
    "triggered_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "enhanced_prompt" "text",
    "prompt_enhanced" boolean DEFAULT false NOT NULL,
    "generation_options" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "session_id" "uuid",
    "parent_job_id" "uuid",
    CONSTRAINT "marketing_generation_jobs_duration_check" CHECK ((("duration_seconds" IS NULL) OR ("duration_seconds" = ANY (ARRAY[6, 8])))),
    CONSTRAINT "marketing_generation_jobs_enhanced_prompt_len_check" CHECK ((("enhanced_prompt" IS NULL) OR (("char_length"("enhanced_prompt") >= 1) AND ("char_length"("enhanced_prompt") <= 4000)))),
    CONSTRAINT "marketing_generation_jobs_generation_options_object_check" CHECK (("jsonb_typeof"("generation_options") = 'object'::"text")),
    CONSTRAINT "marketing_generation_jobs_job_status_check" CHECK (("job_status" = ANY (ARRAY['pending'::"text", 'processing'::"text", 'finalizing'::"text", 'completed'::"text", 'failed'::"text", 'cancelled'::"text"]))),
    CONSTRAINT "marketing_generation_jobs_media_type_check" CHECK (("media_type" = ANY (ARRAY['image'::"text", 'video'::"text"]))),
    CONSTRAINT "marketing_generation_jobs_prompt_len_check" CHECK ((("char_length"("prompt") >= 1) AND ("char_length"("prompt") <= 2000))),
    CONSTRAINT "marketing_generation_jobs_quality_tier_check" CHECK (("quality_tier" = ANY (ARRAY['draft'::"text", 'standard'::"text", 'premium'::"text"])))
);


ALTER TABLE "public"."marketing_generation_jobs" OWNER TO "postgres";


COMMENT ON TABLE "public"."marketing_generation_jobs" IS 'Marketing Studio AI asset generation — one row per image/video request, output inline.';



COMMENT ON COLUMN "public"."marketing_generation_jobs"."job_status" IS 'pending → processing → finalizing → completed | failed | cancelled. Images skip processing/finalizing (inline).';



COMMENT ON COLUMN "public"."marketing_generation_jobs"."duration_seconds" IS 'Video only. 4s is deliberately not allowed: Meta Reels requires 5-90s, so a 4s clip is unpublishable.';



COMMENT ON COLUMN "public"."marketing_generation_jobs"."provider_operation_name" IS 'Veo long-running operation name. Unique so a retry can never fan out into two finalizations.';



COMMENT ON COLUMN "public"."marketing_generation_jobs"."finalize_claim_token" IS 'Compare-and-swap token guarding the double-finalize race between concurrent pollers and the cron sweeper.';



COMMENT ON COLUMN "public"."marketing_generation_jobs"."estimated_credits" IS 'Gate-time reservation used for in-flight credit accounting. credits_consumed is the actual post-call charge.';



COMMENT ON COLUMN "public"."marketing_generation_jobs"."usage_recorded_at" IS 'Set when recordAiUsage succeeded. NULL on a completed row means the sweeper billing-repair pass still owes a charge.';



COMMENT ON COLUMN "public"."marketing_generation_jobs"."expires_at" IS 'In-flight deadline. Past this the sweeper fails the job as timeout without charging.';



COMMENT ON COLUMN "public"."marketing_generation_jobs"."enhanced_prompt" IS 'Full scene description actually sent to the image model after prompt enhancement. Null when enhancement was disabled for the request, not applicable (video), or failed open and the job fell back to the host''s own prompt.';



COMMENT ON COLUMN "public"."marketing_generation_jobs"."prompt_enhanced" IS 'True only when the enhancement call succeeded and its output was used. Distinguishes "not enhanced" from "enhanced_prompt happens to be null for another reason" — never infer this from enhanced_prompt IS NULL.';



COMMENT ON COLUMN "public"."marketing_generation_jobs"."generation_options" IS 'Creative options without their own column. Video: { cameraMove, sound }. Empty object for image jobs and for video jobs created before this column existed.';



COMMENT ON COLUMN "public"."marketing_generation_jobs"."session_id" IS 'AI Studio conversation this version belongs to.';



COMMENT ON COLUMN "public"."marketing_generation_jobs"."parent_job_id" IS 'The version this one refines (photo: its output was the first reference; clip: same start photo).';



CREATE TABLE IF NOT EXISTS "public"."marketing_generation_references" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "property_id" "uuid" NOT NULL,
    "media_type" "text" NOT NULL,
    "storage_path" "text" NOT NULL,
    "public_url" "text" NOT NULL,
    "mime_type" "text" NOT NULL,
    "file_name" "text",
    "byte_size" bigint NOT NULL,
    "width" integer,
    "height" integer,
    "duration_seconds" numeric(6,2),
    "uploaded_by" "uuid",
    "last_used_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "marketing_generation_references_media_type_check" CHECK (("media_type" = ANY (ARRAY['image'::"text", 'video'::"text"])))
);


ALTER TABLE "public"."marketing_generation_references" OWNER TO "postgres";


COMMENT ON TABLE "public"."marketing_generation_references" IS 'Reusable reference assets uploaded for AI marketing generation, scoped to one property.';



COMMENT ON COLUMN "public"."marketing_generation_references"."storage_path" IS 'property-media path: marketing-ai-refs/{propertyId}/{uuid}{ext}. Unique so a row always owns exactly one object.';



COMMENT ON COLUMN "public"."marketing_generation_references"."last_used_at" IS 'Bumped whenever a generation job cites this reference. Drives the 90-day prune.';



CREATE TABLE IF NOT EXISTS "public"."marketing_media_assets" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "org_id" "uuid" NOT NULL,
    "property_id" "uuid" NOT NULL,
    "kind" "text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "source" "text" DEFAULT 'upload'::"text" NOT NULL,
    "bucket" "text" DEFAULT 'marketing-media'::"text" NOT NULL,
    "storage_path" "text" NOT NULL,
    "poster_path" "text",
    "file_name" "text" DEFAULT ''::"text" NOT NULL,
    "mime_type" "text" DEFAULT ''::"text" NOT NULL,
    "reserved_bytes" bigint DEFAULT 0 NOT NULL,
    "size_bytes" bigint,
    "width" integer,
    "height" integer,
    "duration_ms" integer,
    "content_hash" "text",
    "meta" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "last_used_at" timestamp with time zone,
    "deleted_at" timestamp with time zone,
    "purge_after" timestamp with time zone,
    CONSTRAINT "marketing_media_assets_bytes_check" CHECK ((("reserved_bytes" >= 0) AND (("size_bytes" IS NULL) OR ("size_bytes" >= 0)))),
    CONSTRAINT "marketing_media_assets_kind_check" CHECK (("kind" = ANY (ARRAY['image'::"text", 'video'::"text", 'audio'::"text"]))),
    CONSTRAINT "marketing_media_assets_meta_size_check" CHECK (("pg_column_size"("meta") <= 8192)),
    CONSTRAINT "marketing_media_assets_source_check" CHECK (("source" = ANY (ARRAY['upload'::"text", 'ai'::"text", 'legacy_upload'::"text", 'music_upload'::"text"]))),
    CONSTRAINT "marketing_media_assets_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'ready'::"text", 'failed'::"text", 'deleted'::"text"])))
);


ALTER TABLE "public"."marketing_media_assets" OWNER TO "postgres";


COMMENT ON TABLE "public"."marketing_media_assets" IS 'Host media library for Marketing Studio (images, video, audio). Quota-counted for source upload/legacy_upload/music_upload; access via marketing-media edge function only.';



COMMENT ON COLUMN "public"."marketing_media_assets"."source" IS 'ai rows link generation outputs and are not quota-counted; legacy_upload rows point at pre-library objects (not moved).';



COMMENT ON COLUMN "public"."marketing_media_assets"."reserved_bytes" IS 'Bytes reserved at reserve time; size_bytes (from storage.objects) replaces it at finalize.';



CREATE TABLE IF NOT EXISTS "public"."marketing_plan_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "short_code" "text" NOT NULL,
    "property_id" "uuid" NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "plan_id" "uuid",
    "source" "text" DEFAULT 'rules'::"text" NOT NULL,
    "opportunity_type" "text",
    "opportunity_key" "text",
    "title" "text" NOT NULL,
    "pillar" "text",
    "objective" "text",
    "channel_kind" "text" NOT NULL,
    "connection_id" "uuid",
    "manual_targets" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "format" "text" NOT NULL,
    "scheduled_for" timestamp with time zone,
    "post_by" timestamp with time zone,
    "target_from" "date",
    "target_to" "date",
    "claims" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "brief" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "status" "text" DEFAULT 'suggested'::"text" NOT NULL,
    "status_reason" "text",
    "asset_kind" "text",
    "asset_id" "uuid",
    "asset_version_id" "uuid",
    "publication_ids" "uuid"[] DEFAULT '{}'::"uuid"[] NOT NULL,
    "tracked_url" "text",
    "posted_url" "text",
    "posted_at" timestamp with time zone,
    "skipped_reason" "text",
    "results" "jsonb",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "deleted_at" timestamp with time zone,
    CONSTRAINT "marketing_plan_items_asset_kind_check" CHECK ((("asset_kind" IS NULL) OR ("asset_kind" = ANY (ARRAY['template'::"text", 'ai_session'::"text", 'media'::"text"])))),
    CONSTRAINT "marketing_plan_items_channel_check" CHECK (("channel_kind" = ANY (ARRAY['facebook_page'::"text", 'instagram'::"text", 'facebook_group'::"text", 'tiktok'::"text", 'messenger'::"text", 'viber'::"text", 'whatsapp'::"text", 'google_business'::"text", 'other'::"text"]))),
    CONSTRAINT "marketing_plan_items_format_check" CHECK (("format" = ANY (ARRAY['post'::"text", 'carousel'::"text", 'story'::"text", 'reel'::"text", 'calendar'::"text"]))),
    CONSTRAINT "marketing_plan_items_short_code_check" CHECK ((("length"("short_code") >= 6) AND ("length"("short_code") <= 12))),
    CONSTRAINT "marketing_plan_items_source_check" CHECK (("source" = ANY (ARRAY['rules'::"text", 'ai'::"text", 'host'::"text", 'event'::"text"]))),
    CONSTRAINT "marketing_plan_items_status_check" CHECK (("status" = ANY (ARRAY['suggested'::"text", 'planned'::"text", 'preparing'::"text", 'ready'::"text", 'scheduled'::"text", 'publishing'::"text", 'published'::"text", 'posted_manually'::"text", 'held'::"text", 'stale'::"text", 'skipped'::"text", 'expired'::"text", 'failed'::"text"])))
);


ALTER TABLE "public"."marketing_plan_items" OWNER TO "postgres";


COMMENT ON TABLE "public"."marketing_plan_items" IS 'Dated Marketing Planner items: what to post, why, and the claims that must stay true.';



CREATE TABLE IF NOT EXISTS "public"."marketing_planner_settings" (
    "property_id" "uuid" NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "goals" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "cadence_preset" "text" DEFAULT 'steady'::"text" NOT NULL,
    "cadence" "jsonb",
    "channels" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "language" "text" DEFAULT 'en'::"text" NOT NULL,
    "tone" "text" DEFAULT 'warm'::"text" NOT NULL,
    "posting_windows" "jsonb",
    "approval_mode" "text" DEFAULT 'ask'::"text" NOT NULL,
    "auto_plan" boolean DEFAULT true NOT NULL,
    "plan_weekday" smallint DEFAULT 1 NOT NULL,
    "plan_time" "text" DEFAULT '08:00'::"text" NOT NULL,
    "reminders" "jsonb" DEFAULT '{"push": true, "inApp": true, "telegram": false, "emailDigest": false, "leadMinutes": 30}'::"jsonb" NOT NULL,
    "onboarded_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    "auto_plan_mode" "text" DEFAULT 'rules'::"text" NOT NULL,
    "weekly_ai_credit_cap" integer DEFAULT 0 NOT NULL,
    CONSTRAINT "marketing_planner_settings_ai_cap_check" CHECK ((("weekly_ai_credit_cap" >= 0) AND ("weekly_ai_credit_cap" <= 1000))),
    CONSTRAINT "marketing_planner_settings_approval_check" CHECK (("approval_mode" = ANY (ARRAY['ask'::"text", 'auto_publish_connected'::"text"]))),
    CONSTRAINT "marketing_planner_settings_auto_plan_mode_check" CHECK (("auto_plan_mode" = ANY (ARRAY['rules'::"text", 'ai'::"text"]))),
    CONSTRAINT "marketing_planner_settings_cadence_check" CHECK (("cadence_preset" = ANY (ARRAY['light'::"text", 'steady'::"text", 'active'::"text", 'custom'::"text"]))),
    CONSTRAINT "marketing_planner_settings_goals_check" CHECK (("goals" <@ ARRAY['fill_open_nights'::"text", 'weekends'::"text", 'direct_bookings'::"text", 'longer_stays'::"text", 'brand'::"text"])),
    CONSTRAINT "marketing_planner_settings_language_check" CHECK (("language" = ANY (ARRAY['en'::"text", 'fil'::"text", 'taglish'::"text"]))),
    CONSTRAINT "marketing_planner_settings_tone_check" CHECK (("tone" = ANY (ARRAY['warm'::"text", 'playful'::"text", 'premium'::"text"]))),
    CONSTRAINT "marketing_planner_settings_weekday_check" CHECK ((("plan_weekday" >= 0) AND ("plan_weekday" <= 6)))
);


ALTER TABLE "public"."marketing_planner_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."marketing_planner_settings" IS 'Per-property Marketing Planner setup: goals, cadence, channels, language, reminders.';



COMMENT ON COLUMN "public"."marketing_planner_settings"."auto_plan_mode" IS 'rules = free weekly plan; ai = weekly AI briefs, capped by weekly_ai_credit_cap';



COMMENT ON COLUMN "public"."marketing_planner_settings"."weekly_ai_credit_cap" IS 'Credits the weekly AI plan may spend per rolling 7 days. 0 disables AI planning.';



CREATE TABLE IF NOT EXISTS "public"."marketing_plans" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "property_id" "uuid" NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "horizon_start" "date" NOT NULL,
    "horizon_end" "date" NOT NULL,
    "mode" "text" DEFAULT 'rules'::"text" NOT NULL,
    "trigger" "text" DEFAULT 'host'::"text" NOT NULL,
    "playbook_version" "text" NOT NULL,
    "signals_snapshot" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "summary" "text",
    "ai_model" "text",
    "prompt_id" "text",
    "prompt_version" "text",
    "credits_consumed" integer DEFAULT 0 NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "superseded_at" timestamp with time zone,
    CONSTRAINT "marketing_plans_horizon_check" CHECK (("horizon_end" >= "horizon_start")),
    CONSTRAINT "marketing_plans_mode_check" CHECK (("mode" = ANY (ARRAY['rules'::"text", 'ai'::"text"]))),
    CONSTRAINT "marketing_plans_trigger_check" CHECK (("trigger" = ANY (ARRAY['host'::"text", 'weekly_cron'::"text", 'event'::"text"])))
);


ALTER TABLE "public"."marketing_plans" OWNER TO "postgres";


COMMENT ON TABLE "public"."marketing_plans" IS 'One Marketing Planner generation run. Items in marketing_plan_items point back here.';



CREATE TABLE IF NOT EXISTS "public"."marketing_post_metrics" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "publication_id" "uuid" NOT NULL,
    "plan_item_id" "uuid",
    "property_id" "uuid" NOT NULL,
    "captured_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "age_bucket" "text" NOT NULL,
    "views" integer,
    "reach" integer,
    "likes" integer,
    "comments" integer,
    "shares" integer,
    "saves" integer,
    "interactions" integer,
    "raw" "jsonb",
    "metric_version" "text" NOT NULL,
    CONSTRAINT "marketing_post_metrics_age_check" CHECK (("age_bucket" = ANY (ARRAY['24h'::"text", '72h'::"text", '7d'::"text", '28d'::"text"])))
);


ALTER TABLE "public"."marketing_post_metrics" OWNER TO "postgres";


COMMENT ON TABLE "public"."marketing_post_metrics" IS 'Meta insight snapshots per publication at 24h / 72h / 7d / 28d age buckets.';



CREATE TABLE IF NOT EXISTS "public"."marketing_publications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "property_id" "uuid" NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "connection_id" "uuid" NOT NULL,
    "platform" "text" NOT NULL,
    "publish_type" "text" NOT NULL,
    "media_url" "text" NOT NULL,
    "caption" "text",
    "meta_post_id" "text",
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "error_message" "text",
    "scheduled_at" timestamp with time zone,
    "published_at" timestamp with time zone,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "plan_item_id" "uuid",
    "permalink" "text",
    "media_items" "jsonb",
    "request_payload" "jsonb",
    "attempt_count" integer DEFAULT 0 NOT NULL,
    "next_attempt_at" timestamp with time zone,
    "last_error_code" "text",
    CONSTRAINT "marketing_publications_publish_type_check" CHECK (("publish_type" = ANY (ARRAY['post'::"text", 'story'::"text", 'reel'::"text", 'carousel'::"text"]))),
    CONSTRAINT "marketing_publications_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'published'::"text", 'failed'::"text", 'scheduled'::"text", 'publishing'::"text", 'held'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "public"."marketing_publications" OWNER TO "postgres";


COMMENT ON TABLE "public"."marketing_publications" IS 'Audit log of Meta publish attempts from Content Studio (Facebook posts, Instagram posts/stories).';



CREATE TABLE IF NOT EXISTS "public"."marketing_templates" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "property_id" "uuid" NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "content_type" "text" NOT NULL,
    "platform" "text",
    "aspect_preset" "text",
    "design_json" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "theme_key" "text",
    "thumbnail_path" "text",
    "kind" "text" DEFAULT 'design'::"text" NOT NULL,
    "group_id" "uuid",
    "source_template_id" "text",
    "deleted_at" timestamp with time zone,
    CONSTRAINT "marketing_templates_content_type_check" CHECK (("content_type" = ANY (ARRAY['calendar'::"text", 'design'::"text", 'video'::"text"]))),
    CONSTRAINT "marketing_templates_kind_check" CHECK (("kind" = ANY (ARRAY['design'::"text", 'template'::"text"])))
);


ALTER TABLE "public"."marketing_templates" OWNER TO "postgres";


COMMENT ON TABLE "public"."marketing_templates" IS 'Property-scoped marketing design templates for Content Studio (calendar, design, video).';



COMMENT ON COLUMN "public"."marketing_templates"."theme_key" IS 'Theme the item was made in: a built-in key (property-colors, starter:<id>) or a marketing_themes.id. NULL = made before themes (shown under Property colors).';



COMMENT ON COLUMN "public"."marketing_templates"."thumbnail_path" IS 'property-media object path of the saved thumbnail ({propertyId}/marketing-thumbs/...). Replaces design_json.thumbnailDataUrl.';



COMMENT ON COLUMN "public"."marketing_templates"."kind" IS 'design = the host''s work (autosaves by id); template = frozen copy from "Save as template".';



COMMENT ON COLUMN "public"."marketing_templates"."group_id" IS 'Same design in several sizes (AI runs, Copy to another size). NULL = a group of one.';



COMMENT ON COLUMN "public"."marketing_templates"."source_template_id" IS 'Template a design started from: preset:<id> (built-in) or tpl:<uuid> (saved template).';



COMMENT ON COLUMN "public"."marketing_templates"."deleted_at" IS 'Soft delete (Recently deleted). Rows are purged 30 days later by cron.';



CREATE TABLE IF NOT EXISTS "public"."marketing_themes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "property_id" "uuid" NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "tokens" "jsonb" NOT NULL,
    "source" "text" DEFAULT 'custom'::"text" NOT NULL,
    "source_ref" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "marketing_themes_name_length" CHECK ((("char_length"("name") >= 1) AND ("char_length"("name") <= 60))),
    CONSTRAINT "marketing_themes_source_check" CHECK (("source" = ANY (ARRAY['custom'::"text", 'starter'::"text", 'photos'::"text", 'duplicate'::"text", 'ai'::"text"]))),
    CONSTRAINT "marketing_themes_tokens_object" CHECK (("jsonb_typeof"("tokens") = 'object'::"text"))
);


ALTER TABLE "public"."marketing_themes" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."marketing_trend_manual_topics" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "title" "text" NOT NULL,
    "notes" "text",
    "category" "text" DEFAULT 'other'::"text" NOT NULL,
    "active_from" "date" DEFAULT CURRENT_DATE NOT NULL,
    "active_to" "date" DEFAULT (CURRENT_DATE + '14 days'::interval) NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "marketing_trend_manual_topics_category_check" CHECK (("category" = ANY (ARRAY['tv_film'::"text", 'music'::"text", 'celebrity'::"text", 'sports'::"text", 'food'::"text", 'travel'::"text", 'holiday_event'::"text", 'lifestyle'::"text", 'gaming'::"text", 'tech'::"text", 'other'::"text"]))),
    CONSTRAINT "marketing_trend_manual_topics_dates_check" CHECK (("active_to" >= "active_from")),
    CONSTRAINT "marketing_trend_manual_topics_title_len_check" CHECK ((("char_length"("title") >= 1) AND ("char_length"("title") <= 120)))
);


ALTER TABLE "public"."marketing_trend_manual_topics" OWNER TO "postgres";


COMMENT ON TABLE "public"."marketing_trend_manual_topics" IS 'Topics a super admin added by hand (a TikTok sound, a local event). They go through the same classify and safety pass as feed topics.';



CREATE TABLE IF NOT EXISTS "public"."marketing_trend_overrides" (
    "topic_key" "text" NOT NULL,
    "action" "text" NOT NULL,
    "note" "text",
    "expires_at" timestamp with time zone DEFAULT ("now"() + '14 days'::interval) NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "marketing_trend_overrides_action_check" CHECK (("action" = ANY (ARRAY['hide'::"text", 'pin'::"text"])))
);


ALTER TABLE "public"."marketing_trend_overrides" OWNER TO "postgres";


COMMENT ON TABLE "public"."marketing_trend_overrides" IS 'Super-admin moderation. A hide takes effect at read time, so it applies within 5 minutes without a rerun.';



COMMENT ON COLUMN "public"."marketing_trend_overrides"."expires_at" IS 'Overrides expire so a forgotten hide does not silently remove a topic forever.';



CREATE TABLE IF NOT EXISTS "public"."marketing_trend_runs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "run_date" "date" NOT NULL,
    "status" "text" DEFAULT 'running'::"text" NOT NULL,
    "trigger" "text" DEFAULT 'cron'::"text" NOT NULL,
    "triggered_by" "uuid",
    "source_stats" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "ai_provider" "text",
    "ai_model" "text",
    "ai_error" "text",
    "candidate_count" integer DEFAULT 0 NOT NULL,
    "topic_count" integer DEFAULT 0 NOT NULL,
    "ai_input_tokens" integer,
    "ai_output_tokens" integer,
    "ai_cost_usd" numeric(12,6),
    "started_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "finished_at" timestamp with time zone,
    CONSTRAINT "marketing_trend_runs_status_check" CHECK (("status" = ANY (ARRAY['running'::"text", 'published'::"text", 'failed'::"text", 'skipped'::"text"]))),
    CONSTRAINT "marketing_trend_runs_trigger_check" CHECK (("trigger" = ANY (ARRAY['cron'::"text", 'manual'::"text"])))
);


ALTER TABLE "public"."marketing_trend_runs" OWNER TO "postgres";


COMMENT ON TABLE "public"."marketing_trend_runs" IS 'One row per Marketing Trends run. status: running | published | failed | skipped.';



COMMENT ON COLUMN "public"."marketing_trend_runs"."run_date" IS 'Manila calendar date of the run (never UTC).';



COMMENT ON COLUMN "public"."marketing_trend_runs"."trigger" IS 'cron = the daily job, manual = a super admin pressed Run now.';



COMMENT ON COLUMN "public"."marketing_trend_runs"."source_stats" IS 'Per-source outcome: { google_trends: { ok, count, ms, error }, ... }.';



CREATE TABLE IF NOT EXISTS "public"."marketing_trend_source_cache" (
    "source" "text" NOT NULL,
    "period_start" "date" NOT NULL,
    "items" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "fetched_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "error" "text"
);


ALTER TABLE "public"."marketing_trend_source_cache" OWNER TO "postgres";


COMMENT ON TABLE "public"."marketing_trend_source_cache" IS 'Sources fetched on their own schedule. The daily run reads Netflix from here instead of downloading 33 MB every morning.';



CREATE TABLE IF NOT EXISTS "public"."marketing_trend_topics" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "run_id" "uuid" NOT NULL,
    "run_date" "date" NOT NULL,
    "window" "text" NOT NULL,
    "rank" smallint NOT NULL,
    "topic_key" "text" NOT NULL,
    "title" "text" NOT NULL,
    "summary" "text" DEFAULT ''::"text" NOT NULL,
    "category" "text" DEFAULT 'other'::"text" NOT NULL,
    "stay_fit" smallint DEFAULT 0 NOT NULL,
    "score" numeric(12,4) DEFAULT 0 NOT NULL,
    "momentum" "text" DEFAULT 'steady'::"text" NOT NULL,
    "days_trending" smallint DEFAULT 1 NOT NULL,
    "first_seen" "date",
    "sources" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "aliases" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "angles" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "caption_idea" "text" DEFAULT ''::"text" NOT NULL,
    "hashtags" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "brand_guard" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "pinned" boolean DEFAULT false NOT NULL,
    "manual" boolean DEFAULT false NOT NULL,
    CONSTRAINT "marketing_trend_topics_category_check" CHECK (("category" = ANY (ARRAY['tv_film'::"text", 'music'::"text", 'celebrity'::"text", 'sports'::"text", 'food'::"text", 'travel'::"text", 'holiday_event'::"text", 'lifestyle'::"text", 'gaming'::"text", 'tech'::"text", 'other'::"text"]))),
    CONSTRAINT "marketing_trend_topics_momentum_check" CHECK (("momentum" = ANY (ARRAY['new'::"text", 'rising'::"text", 'steady'::"text"]))),
    CONSTRAINT "marketing_trend_topics_stay_fit_check" CHECK ((("stay_fit" >= 0) AND ("stay_fit" <= 3))),
    CONSTRAINT "marketing_trend_topics_summary_len_check" CHECK (("char_length"("summary") <= 200)),
    CONSTRAINT "marketing_trend_topics_title_len_check" CHECK ((("char_length"("title") >= 1) AND ("char_length"("title") <= 120))),
    CONSTRAINT "marketing_trend_topics_window_check" CHECK (("window" = ANY (ARRAY['today'::"text", 'week'::"text", 'month'::"text"])))
);


ALTER TABLE "public"."marketing_trend_topics" OWNER TO "postgres";


COMMENT ON TABLE "public"."marketing_trend_topics" IS 'The published lists. One row per topic per window; the week and month windows are precomputed so a host read never aggregates.';



COMMENT ON COLUMN "public"."marketing_trend_topics"."topic_key" IS 'Stable key across days (pinoy-big-brother-collab-3-0). Momentum and overrides use it.';



COMMENT ON COLUMN "public"."marketing_trend_topics"."sources" IS 'Per-source evidence: [{ source, rank, traffic, views, newsHeadlines }]. No third-party URLs except the Wikipedia article.';



COMMENT ON COLUMN "public"."marketing_trend_topics"."aliases" IS 'Earlier topic keys the AI merged into this one, used to match yesterday''s position.';



COMMENT ON COLUMN "public"."marketing_trend_topics"."angles" IS 'Three angles: [{ title, hook, output, goal, format, prompt }].';



COMMENT ON COLUMN "public"."marketing_trend_topics"."brand_guard" IS 'Guard rules injected into the generation prompt: no_likeness, no_logo, no_endorsement.';



CREATE TABLE IF NOT EXISTS "public"."meta_inbox_oauth_state" (
    "state" "text" NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "expires_at" timestamp with time zone NOT NULL,
    "return_origin" "text" NOT NULL,
    "return_path" "text" DEFAULT '/inbox'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "encrypted_user_token" "text",
    "pending_pages" "jsonb",
    "property_id" "uuid",
    "parking_id" "uuid",
    CONSTRAINT "meta_inbox_oauth_state_scope_check" CHECK ((NOT (("property_id" IS NOT NULL) AND ("parking_id" IS NOT NULL))))
);


ALTER TABLE "public"."meta_inbox_oauth_state" OWNER TO "postgres";


COMMENT ON COLUMN "public"."meta_inbox_oauth_state"."encrypted_user_token" IS 'Long-lived Meta user token (encrypted) while awaiting Page picker completion.';



COMMENT ON COLUMN "public"."meta_inbox_oauth_state"."pending_pages" IS 'Sanitized Page list [{ id, name, profileImageUrl, hasInstagram }] for picker UI — no tokens.';



COMMENT ON COLUMN "public"."meta_inbox_oauth_state"."property_id" IS 'When set, OAuth completes as a property Meta override.';



COMMENT ON COLUMN "public"."meta_inbox_oauth_state"."parking_id" IS 'When set, OAuth completes as a parking Meta override.';



CREATE TABLE IF NOT EXISTS "public"."notification_preferences" (
    "user_id" "uuid" NOT NULL,
    "muted_groups" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "quiet_hours_enabled" boolean DEFAULT false NOT NULL,
    "quiet_hours_start" time without time zone DEFAULT '22:00:00'::time without time zone NOT NULL,
    "quiet_hours_end" time without time zone DEFAULT '07:00:00'::time without time zone NOT NULL,
    "quiet_hours_timezone" "text" DEFAULT 'Asia/Manila'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "notification_preferences_muted_groups_check" CHECK (("muted_groups" <@ ARRAY['bookings'::"text", 'inbox'::"text", 'reviews'::"text", 'pricing'::"text", 'finance'::"text", 'maintenance'::"text", 'analytics'::"text", 'system'::"text"])),
    CONSTRAINT "notification_preferences_quiet_hours_check" CHECK (("quiet_hours_timezone" <> ''::"text"))
);


ALTER TABLE "public"."notification_preferences" OWNER TO "postgres";


COMMENT ON TABLE "public"."notification_preferences" IS 'Per-user OS push preferences: muted notification groups and quiet hours. In-app notifications are never filtered. Read by push-fanout; written by the notification-preferences edge function.';



COMMENT ON COLUMN "public"."notification_preferences"."muted_groups" IS 'Type groups whose OS push is suppressed. Group keys mirror _shared/notificationPreferences.ts.';



COMMENT ON COLUMN "public"."notification_preferences"."quiet_hours_timezone" IS 'IANA zone for the quiet window. Defaults to Asia/Manila (product timezone); the UI does not expose it yet.';



CREATE TABLE IF NOT EXISTS "public"."notification_reads" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "notification_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "read_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."notification_reads" OWNER TO "postgres";


COMMENT ON TABLE "public"."notification_reads" IS 'Per-admin read tracking for notifications. Absence of a row = unread.';



CREATE TABLE IF NOT EXISTS "public"."notifications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "property_id" "uuid",
    "parking_id" "uuid",
    "type" "text" NOT NULL,
    "title" "text" NOT NULL,
    "body" "text",
    "booking_id" "uuid",
    "conversation_id" "uuid",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "dedupe_key" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "notifications_type_check" CHECK (("type" = ANY (ARRAY['booking_pending_review'::"text", 'booking_ready_for_checkin'::"text", 'booking_ready_for_checkout'::"text", 'booking_sd_refund_due'::"text", 'booking_gaf_auto_approved'::"text", 'booking_pet_auto_approved'::"text", 'booking_parking_matched'::"text", 'inbox_new_message'::"text", 'calendar_sync_failing'::"text", 'calendar_conflict'::"text", 'booking_external_imported'::"text", 'booking_guest_form_completed'::"text", 'smart_pricing_updated'::"text", 'property_settings_copied'::"text", 'analytics_review_updated'::"text", 'review_received'::"text", 'review_due'::"text", 'review_response_received'::"text", 'maintenance_guest_reported'::"text", 'guest_request_submitted'::"text", 'booking_receipt_uploaded'::"text", 'booking_trip_viewed'::"text", 'marketing_plan_ready'::"text", 'marketing_item_due'::"text", 'marketing_opportunity_urgent'::"text", 'marketing_publish_held'::"text", 'marketing_publish_failed'::"text", 'billing_notice'::"text"])))
);

ALTER TABLE ONLY "public"."notifications" REPLICA IDENTITY FULL;


ALTER TABLE "public"."notifications" OWNER TO "postgres";


COMMENT ON TABLE "public"."notifications" IS 'Broadcast in-app notification events, scoped to org/property/parking. Read state is per-user — see notification_reads.';



CREATE TABLE IF NOT EXISTS "public"."ops_reports" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "environment" "text" NOT NULL,
    "period_kind" "text" NOT NULL,
    "period_start" timestamp with time zone NOT NULL,
    "period_end" timestamp with time zone NOT NULL,
    "overall_status" "text" NOT NULL,
    "counts" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "summary" "jsonb" NOT NULL,
    "markdown" "text" NOT NULL,
    "generated_by" "text" NOT NULL,
    "generated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "email_sent_at" timestamp with time zone,
    "email_recipients" "text"[],
    "email_error" "text",
    CONSTRAINT "ops_reports_environment_check" CHECK (("environment" = ANY (ARRAY['production'::"text", 'non-production'::"text"]))),
    CONSTRAINT "ops_reports_generated_by_check" CHECK (("generated_by" = ANY (ARRAY['cron'::"text", 'manual'::"text"]))),
    CONSTRAINT "ops_reports_overall_status_check" CHECK (("overall_status" = ANY (ARRAY['ok'::"text", 'warn'::"text", 'error'::"text", 'unknown'::"text"]))),
    CONSTRAINT "ops_reports_period_kind_check" CHECK (("period_kind" = ANY (ARRAY['weekly'::"text", 'manual'::"text"])))
);


ALTER TABLE "public"."ops_reports" OWNER TO "postgres";


COMMENT ON TABLE "public"."ops_reports" IS 'Weekly operations report snapshots. Service-role only; RLS enabled with no policies.';



CREATE TABLE IF NOT EXISTS "public"."org_billing_details" (
    "organization_id" "uuid" NOT NULL,
    "legal_name" "text",
    "address" "text",
    "tin" "text",
    "billing_email" "text",
    "updated_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."org_billing_details" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."org_billing_ledger" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "amount_php" numeric NOT NULL,
    "kind" "text" NOT NULL,
    "transaction_id" "uuid",
    "org_subscription_id" "uuid",
    "note" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "org_billing_ledger_kind_check" CHECK (("kind" = ANY (ARRAY['proration_credit'::"text", 'true_up'::"text", 'overpayment'::"text", 'stale_payment'::"text", 'admin_adjustment'::"text", 'applied_to_renewal'::"text", 'refund'::"text"]))),
    CONSTRAINT "org_billing_ledger_nonzero" CHECK (("amount_php" <> (0)::numeric))
);


ALTER TABLE "public"."org_billing_ledger" OWNER TO "postgres";


COMMENT ON TABLE "public"."org_billing_ledger" IS 'Append-only account credit ledger. Leftover proration credit, true-ups, duplicate or stale payments and admin adjustments. Applied automatically at the next payment; never paid out as cash.';



CREATE TABLE IF NOT EXISTS "public"."org_billing_notifications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "org_subscription_id" "uuid",
    "kind" "text" NOT NULL,
    "period_key" "text" NOT NULL,
    "sent_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."org_billing_notifications" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."org_payment_receipt_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."org_payment_receipt_seq" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."org_payment_transactions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "org_subscription_id" "uuid",
    "plan_id" "uuid" NOT NULL,
    "property_ids" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "provider" "text" DEFAULT 'paymongo'::"text" NOT NULL,
    "provider_reference" "text",
    "checkout_url" "text",
    "payment_method_type" "text",
    "amount" numeric NOT NULL,
    "currency" "text" DEFAULT 'PHP'::"text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "failure_reason" "text",
    "raw_webhook_payload" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "paid_at" timestamp with time zone,
    "purpose" "text",
    "period_start" timestamp with time zone,
    "period_end" timestamp with time zone,
    "line_items" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "credit_applied_php" numeric DEFAULT 0 NOT NULL,
    "expires_at" timestamp with time zone,
    "applied" boolean,
    "review_reason" "text",
    "receipt_number" "text",
    "idempotency_key" "text",
    "intent" "jsonb",
    "last_reconciled_at" timestamp with time zone,
    "apply_attempts" smallint DEFAULT 0 NOT NULL,
    "provider_payment_id" "text",
    CONSTRAINT "org_payment_transactions_purpose_check" CHECK ((("purpose" IS NULL) OR ("purpose" = ANY (ARRAY['initial'::"text", 'renewal'::"text", 'change'::"text", 'retry'::"text", 'reactivation'::"text", 'credit'::"text"])))),
    CONSTRAINT "org_payment_transactions_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'paid'::"text", 'failed'::"text", 'expired'::"text", 'cancelled'::"text", 'refunded'::"text"])))
);


ALTER TABLE "public"."org_payment_transactions" OWNER TO "postgres";


COMMENT ON TABLE "public"."org_payment_transactions" IS 'PayMongo checkout transactions for org portfolio subscriptions (Pro/Business/Business Plus bundles). Mirrors property_payment_transactions.';



COMMENT ON COLUMN "public"."org_payment_transactions"."provider_payment_id" IS 'PayMongo payment id (pay_...) of the collected payment. Lets payment.refunded events find the transaction.';



CREATE TABLE IF NOT EXISTS "public"."org_settings" (
    "id" bigint NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "email_to" "text",
    "email_reply_to" "text",
    "parking_owner_emails" "text",
    "sd_refund_cron_email_lead_minutes" integer,
    "sd_refund_cron_max_checkout_age_days" integer,
    "public_guest_app_origin" "text",
    "facebook_reviews_url" "text",
    "email_logo_url" "text",
    "default_parking_rate_guest" numeric(12,2),
    "instagram_url" "text",
    "tiktok_url" "text",
    "automation_toggles" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "airbnb_url" "text",
    CONSTRAINT "org_settings_default_parking_rate_guest_check" CHECK ((("default_parking_rate_guest" IS NULL) OR ("default_parking_rate_guest" > (0)::numeric))),
    CONSTRAINT "org_settings_sd_refund_cron_email_lead_minutes_check" CHECK ((("sd_refund_cron_email_lead_minutes" IS NULL) OR (("sd_refund_cron_email_lead_minutes" >= 0) AND ("sd_refund_cron_email_lead_minutes" <= 10080)))),
    CONSTRAINT "org_settings_sd_refund_cron_max_checkout_age_days_check" CHECK ((("sd_refund_cron_max_checkout_age_days" IS NULL) OR (("sd_refund_cron_max_checkout_age_days" >= 0) AND ("sd_refund_cron_max_checkout_age_days" <= 365))))
);


ALTER TABLE "public"."org_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."org_settings" IS 'Organization-wide email routing, automation tuning, and guest-facing links/branding.';



COMMENT ON COLUMN "public"."org_settings"."facebook_reviews_url" IS 'Facebook page URL for guest-facing review CTAs (legacy column name).';



COMMENT ON COLUMN "public"."org_settings"."instagram_url" IS 'Instagram profile URL for org branding.';



COMMENT ON COLUMN "public"."org_settings"."tiktok_url" IS 'TikTok profile URL for org branding.';



COMMENT ON COLUMN "public"."org_settings"."automation_toggles" IS 'Organization master switches for booking workflow emails. Missing keys default to enabled. Telegram is per property.';



COMMENT ON COLUMN "public"."org_settings"."airbnb_url" IS 'Airbnb listing or host profile URL for org branding.';



CREATE SEQUENCE IF NOT EXISTS "public"."org_settings_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."org_settings_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."org_settings_id_seq" OWNED BY "public"."org_settings"."id";



CREATE TABLE IF NOT EXISTS "public"."org_subscription_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "org_subscription_id" "uuid" NOT NULL,
    "event_type" "text" NOT NULL,
    "previous_plan_id" "uuid",
    "new_plan_id" "uuid",
    "previous_status" "text",
    "new_status" "text",
    "property_id" "uuid",
    "note" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "org_subscription_events_event_type_check" CHECK (("event_type" = ANY (ARRAY['assigned'::"text", 'plan_changed'::"text", 'status_changed'::"text", 'property_added'::"text", 'property_removed'::"text", 'reward_granted'::"text", 'reward_expired'::"text", 'reward_revoked'::"text", 'change_scheduled'::"text", 'change_canceled'::"text", 'change_applied'::"text", 'cancel_scheduled'::"text", 'cancel_reverted'::"text", 'renewed'::"text", 'past_due'::"text", 'suspended'::"text", 'canceled'::"text", 'reactivated'::"text", 'ledger_entry'::"text", 'payment_unapplied'::"text", 'price_migrated'::"text"])))
);


ALTER TABLE "public"."org_subscription_events" OWNER TO "postgres";


COMMENT ON TABLE "public"."org_subscription_events" IS 'Append-only audit trail for org portfolio subscription assignments, plan changes, and property slot changes.';



CREATE TABLE IF NOT EXISTS "public"."org_subscription_properties" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "org_subscription_id" "uuid" NOT NULL,
    "property_id" "uuid" NOT NULL,
    "assigned_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "assigned_by" "uuid"
);


ALTER TABLE "public"."org_subscription_properties" OWNER TO "postgres";


COMMENT ON TABLE "public"."org_subscription_properties" IS 'Join table: which properties are covered by an org portfolio subscription''s slots.';



CREATE TABLE IF NOT EXISTS "public"."org_subscriptions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "plan_id" "uuid" NOT NULL,
    "pricing_model" "text" NOT NULL,
    "price_php_snapshot" numeric,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "current_period_start" timestamp with time zone,
    "current_period_end" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "grace_period_ends_at" timestamp with time zone,
    "feature_overrides" "jsonb",
    "source" "text" DEFAULT 'purchase'::"text" NOT NULL,
    "scheduled_plan_id" "uuid",
    "scheduled_change_at" timestamp with time zone,
    "scheduled_by" "uuid",
    "cancel_at_period_end" boolean DEFAULT false NOT NULL,
    "cancel_requested_at" timestamp with time zone,
    "cancel_reason" "text",
    "canceled_at" timestamp with time zone,
    "ended_reason" "text",
    "billing_anchor_day" smallint,
    "suspended_at" timestamp with time zone,
    "period_paid_php" numeric DEFAULT 0 NOT NULL,
    "price_override_php" numeric,
    "pricing_snapshot" "jsonb",
    CONSTRAINT "org_subscriptions_anchor_day_check" CHECK ((("billing_anchor_day" IS NULL) OR (("billing_anchor_day" >= 1) AND ("billing_anchor_day" <= 31)))),
    CONSTRAINT "org_subscriptions_cancel_reason_check" CHECK ((("cancel_reason" IS NULL) OR ("cancel_reason" = ANY (ARRAY['too_expensive'::"text", 'missing_features'::"text", 'fewer_properties'::"text", 'switching_tool'::"text", 'temporary'::"text", 'other'::"text"])))),
    CONSTRAINT "org_subscriptions_ended_reason_check" CHECK ((("ended_reason" IS NULL) OR ("ended_reason" = ANY (ARRAY['host_canceled'::"text", 'nonpayment'::"text", 'trial_ended'::"text", 'no_properties'::"text", 'admin'::"text", 'downgraded_to_free'::"text"])))),
    CONSTRAINT "org_subscriptions_one_intent_check" CHECK ((NOT (("scheduled_plan_id" IS NOT NULL) AND "cancel_at_period_end"))),
    CONSTRAINT "org_subscriptions_pricing_model_check" CHECK (("pricing_model" = 'subscription'::"text")),
    CONSTRAINT "org_subscriptions_source_check" CHECK (("source" = ANY (ARRAY['purchase'::"text", 'admin'::"text", 'reward'::"text"]))),
    CONSTRAINT "org_subscriptions_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'trialing'::"text", 'past_due'::"text", 'suspended'::"text", 'canceled'::"text"])))
);


ALTER TABLE "public"."org_subscriptions" OWNER TO "postgres";


COMMENT ON TABLE "public"."org_subscriptions" IS 'Org-level portfolio subscription (Pro/Business/Business Plus bundles). One live row per org (partial unique on active/trialing/past_due), mirrors property_subscriptions.';



COMMENT ON COLUMN "public"."org_subscriptions"."price_php_snapshot" IS 'Computed total at last checkout/change: per-property rate x enrolled property count,
   discounted (promo then volume curve) — not a flat tier price. Manually overridden for
   sales-assisted tiers (e.g. Managed) via the super-admin org-subscription editor.';



COMMENT ON COLUMN "public"."org_subscriptions"."source" IS 'How the subscription was created: purchase, admin assign, or host verification reward.';



COMMENT ON COLUMN "public"."org_subscriptions"."scheduled_plan_id" IS 'Paid plan the org moves to at scheduled_change_at (downgrade waiting for the period end). Mutually exclusive with cancel_at_period_end.';



COMMENT ON COLUMN "public"."org_subscriptions"."billing_anchor_day" IS 'Day of month the subscription renews on (1-31). Short months clamp to the last day without moving the anchor.';



COMMENT ON COLUMN "public"."org_subscriptions"."period_paid_php" IS 'Full value of the current period (plan total at purchase). Basis for mid-period proration credit; 0 for trials and admin grants.';



COMMENT ON COLUMN "public"."org_subscriptions"."price_override_php" IS 'Super-admin price for sales-assisted tiers (Managed). When set, renewals and property changes never recompute the total.';



COMMENT ON COLUMN "public"."org_subscriptions"."pricing_snapshot" IS 'Plan pricing the subscription bought: {pricePhp, discountPercent, volumeDiscountTiers, volumeRampFloorPhp, volumeRampAtCount}. NULL = follow the plan row.';



CREATE TABLE IF NOT EXISTS "public"."organization_custom_roles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "permissions" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "all_listings" boolean DEFAULT false NOT NULL,
    "listing_assignments" "jsonb",
    CONSTRAINT "organization_custom_roles_name_nonempty" CHECK (("char_length"(TRIM(BOTH FROM "name")) > 0)),
    CONSTRAINT "organization_custom_roles_permissions_array" CHECK (("jsonb_typeof"("permissions") = 'array'::"text"))
);


ALTER TABLE "public"."organization_custom_roles" OWNER TO "postgres";


COMMENT ON TABLE "public"."organization_custom_roles" IS 'Named org hub permission templates (Full Access, Operations, Read Only, or custom).';



COMMENT ON COLUMN "public"."organization_custom_roles"."all_listings" IS 'Default listing scope for members invited with this template — all org properties/parkings when true.';



COMMENT ON COLUMN "public"."organization_custom_roles"."listing_assignments" IS 'Default per-listing assignments when all_listings is false: { properties: [...], parkings: [...] }.';



CREATE TABLE IF NOT EXISTS "public"."organization_invitations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "email" "text" NOT NULL,
    "role_id" "text" DEFAULT 'ADMIN'::"text" NOT NULL,
    "token" "text" DEFAULT "encode"("extensions"."gen_random_bytes"(32), 'hex'::"text") NOT NULL,
    "expires_at" timestamp with time zone NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "sent_by" "uuid" NOT NULL,
    "sent_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "accepted_at" timestamp with time zone,
    "accepted_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "display_name" "text",
    "contact_phone" "text",
    "permissions" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "all_listings" boolean DEFAULT false NOT NULL,
    "listing_assignments" "jsonb",
    CONSTRAINT "organization_invitations_email_nonempty" CHECK (("char_length"(TRIM(BOTH FROM "email")) > 0)),
    CONSTRAINT "organization_invitations_permissions_array" CHECK (("jsonb_typeof"("permissions") = 'array'::"text")),
    CONSTRAINT "organization_invitations_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'accepted'::"text", 'expired'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "public"."organization_invitations" OWNER TO "postgres";


COMMENT ON TABLE "public"."organization_invitations" IS 'Pending org team invites. Accept via Google sign-in with matching email (edge function).';



COMMENT ON COLUMN "public"."organization_invitations"."role_id" IS 'Org hub role template UUID from organization_custom_roles. Legacy ADMIN migrated on 20261231140100.';



COMMENT ON COLUMN "public"."organization_invitations"."display_name" IS 'Guest-facing display name pre-filled on accept into organization_members.display_name';



COMMENT ON COLUMN "public"."organization_invitations"."contact_phone" IS 'Guest-facing phone pre-filled on accept into organization_members.contact_phone';



CREATE TABLE IF NOT EXISTS "public"."organization_members" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role_id" "text" DEFAULT 'ADMIN'::"text" NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "invited_by" "uuid",
    "assigned_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "last_active_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "display_name" "text",
    "contact_phone" "text",
    "plan_limited" boolean DEFAULT false NOT NULL,
    "permissions" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "saved_permissions" "jsonb",
    "all_listings" boolean DEFAULT false NOT NULL,
    "listing_assignments" "jsonb",
    CONSTRAINT "organization_members_permissions_array" CHECK (("jsonb_typeof"("permissions") = 'array'::"text")),
    CONSTRAINT "organization_members_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'inactive'::"text"])))
);


ALTER TABLE "public"."organization_members" OWNER TO "postgres";


COMMENT ON TABLE "public"."organization_members" IS 'Org-scoped team access. Org owner is not stored here — full access is implicit.';



COMMENT ON COLUMN "public"."organization_members"."role_id" IS 'Org hub role template UUID from organization_custom_roles (Full Access / Operations / Read Only / custom). Legacy ADMIN migrated on 20261231140100.';



COMMENT ON COLUMN "public"."organization_members"."display_name" IS 'Public-facing name override for org-level contact.';



COMMENT ON COLUMN "public"."organization_members"."contact_phone" IS 'Public-facing contact phone for org-level host display.';



COMMENT ON COLUMN "public"."organization_members"."plan_limited" IS 'True when status=inactive solely because the org exceeded its pooled teamManagement.maxMembers cap; auto-restored on upgrade before manual inactive rows.';



COMMENT ON COLUMN "public"."organization_members"."permissions" IS 'Org hub leaf permission ids (JSON array). Listing modules use property_members / parking_members.';



COMMENT ON COLUMN "public"."organization_members"."all_listings" IS 'When true, implicit full access to every org property/parking (current & future). When false, listing_assignments + materialized member rows gate access.';



COMMENT ON COLUMN "public"."organization_members"."listing_assignments" IS 'Snapshot of property/parking assignment plan: { properties: [{ propertyId, roleId, permissions }], parkings: [...] }';



CREATE TABLE IF NOT EXISTS "public"."organizations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "description" "text",
    "logo_url" "text",
    "settings" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "host_modes" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "is_test" boolean DEFAULT false NOT NULL,
    CONSTRAINT "organizations_slug_format" CHECK (("slug" ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'::"text"))
);


ALTER TABLE "public"."organizations" OWNER TO "postgres";


COMMENT ON TABLE "public"."organizations" IS 'Tenant org — exactly one owner (auth.users). A user may own multiple orgs.';



COMMENT ON COLUMN "public"."organizations"."host_modes" IS 'Host intent: property, parking. Updated on onboarding and when first asset of a type is added.';



COMMENT ON COLUMN "public"."organizations"."is_test" IS 'Synthetic tenant used for production measurement and RBAC checks. At most one row may be true; immutable after insert. See docs/architecture/test-tenant.md.';



CREATE TABLE IF NOT EXISTS "public"."parking_blocked_dates" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "parking_id" "uuid" NOT NULL,
    "start_date" "date" NOT NULL,
    "end_date" "date" NOT NULL,
    "note" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    CONSTRAINT "parking_blocked_dates_range_chk" CHECK (("end_date" > "start_date"))
);


ALTER TABLE "public"."parking_blocked_dates" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."parking_booking_broadcasts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "booking_id" "uuid" NOT NULL,
    "parking_id" "uuid" NOT NULL,
    "notified_at" timestamp with time zone,
    "responded_at" timestamp with time zone,
    "response" "text" DEFAULT 'pending'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "batch_number" integer DEFAULT 1 NOT NULL,
    "host_gross_at_broadcast" numeric(12,2),
    "response_reason" "text",
    CONSTRAINT "parking_booking_broadcasts_response_check" CHECK (("response" = ANY (ARRAY['pending'::"text", 'claimed'::"text", 'declined'::"text", 'expired'::"text"])))
);


ALTER TABLE "public"."parking_booking_broadcasts" OWNER TO "postgres";


COMMENT ON TABLE "public"."parking_booking_broadcasts" IS 'Per-candidate fan-out rows for a parking broadcast request; first claim wins, service-role writes only.';



COMMENT ON COLUMN "public"."parking_booking_broadcasts"."batch_number" IS 'Which ranked dispatch round this candidate was offered in (1 = first/cheapest batch).';



COMMENT ON COLUMN "public"."parking_booking_broadcasts"."host_gross_at_broadcast" IS 'host_gross used to rank this candidate at broadcast time (audit trail only, never guest-facing).';



COMMENT ON COLUMN "public"."parking_booking_broadcasts"."response_reason" IS 'Optional detail for a declined/expired row: conflict, offer_expired, no_response, cancelled.';



CREATE TABLE IF NOT EXISTS "public"."parking_custom_roles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "parking_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "permissions" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "parking_custom_roles_name_nonempty" CHECK (("char_length"(TRIM(BOTH FROM "name")) > 0)),
    CONSTRAINT "parking_custom_roles_permissions_array" CHECK (("jsonb_typeof"("permissions") = 'array'::"text"))
);


ALTER TABLE "public"."parking_custom_roles" OWNER TO "postgres";


COMMENT ON TABLE "public"."parking_custom_roles" IS 'Named permission presets assignable like MANAGER/STAFF/VIEWER on one parking slot.';



CREATE TABLE IF NOT EXISTS "public"."parking_invitations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "parking_id" "uuid" NOT NULL,
    "email" "text" NOT NULL,
    "role_id" "text" NOT NULL,
    "permissions" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "display_name" "text",
    "contact_phone" "text",
    "token" "text" DEFAULT "encode"("extensions"."gen_random_bytes"(32), 'hex'::"text") NOT NULL,
    "expires_at" timestamp with time zone NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "sent_by" "uuid" NOT NULL,
    "sent_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "accepted_at" timestamp with time zone,
    "accepted_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "parking_invitations_email_nonempty" CHECK (("char_length"(TRIM(BOTH FROM "email")) > 0)),
    CONSTRAINT "parking_invitations_permissions_array" CHECK (("jsonb_typeof"("permissions") = 'array'::"text")),
    CONSTRAINT "parking_invitations_role_id_format" CHECK ((("role_id" = ANY (ARRAY['MANAGER'::"text", 'STAFF'::"text", 'VIEWER'::"text"])) OR ("role_id" ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'::"text"))),
    CONSTRAINT "parking_invitations_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'accepted'::"text", 'expired'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "public"."parking_invitations" OWNER TO "postgres";


COMMENT ON TABLE "public"."parking_invitations" IS 'Pending parking team invites. Accept via Google sign-in with matching email (edge function).';



COMMENT ON COLUMN "public"."parking_invitations"."display_name" IS 'Display name pre-filled on accept into parking_members.display_name';



COMMENT ON COLUMN "public"."parking_invitations"."contact_phone" IS 'Phone pre-filled on accept into parking_members.contact_phone';



CREATE TABLE IF NOT EXISTS "public"."parking_members" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "parking_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role_id" "text" NOT NULL,
    "permissions" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "saved_permissions" "jsonb",
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "invited_by" "uuid",
    "assigned_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "last_active_at" timestamp with time zone,
    "display_name" "text",
    "contact_phone" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "assigned_via_org" boolean DEFAULT false NOT NULL,
    CONSTRAINT "parking_members_permissions_array" CHECK (("jsonb_typeof"("permissions") = 'array'::"text")),
    CONSTRAINT "parking_members_role_id_format" CHECK ((("role_id" = ANY (ARRAY['MANAGER'::"text", 'STAFF'::"text", 'VIEWER'::"text"])) OR ("role_id" ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'::"text"))),
    CONSTRAINT "parking_members_saved_permissions_array" CHECK ((("saved_permissions" IS NULL) OR ("jsonb_typeof"("saved_permissions") = 'array'::"text"))),
    CONSTRAINT "parking_members_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'inactive'::"text"])))
);


ALTER TABLE "public"."parking_members" OWNER TO "postgres";


COMMENT ON TABLE "public"."parking_members" IS 'Parking-scoped team access. Org owner / org ADMIN are not stored here — full access is implicit.';



COMMENT ON COLUMN "public"."parking_members"."saved_permissions" IS 'Snapshot taken on deactivate; restored to permissions on activate.';



COMMENT ON COLUMN "public"."parking_members"."display_name" IS 'Operator-facing display name for this parking team member.';



COMMENT ON COLUMN "public"."parking_members"."contact_phone" IS 'Operator contact phone for this parking team member.';



COMMENT ON COLUMN "public"."parking_members"."assigned_via_org" IS 'True when membership was created from org team listing assignment.';



CREATE TABLE IF NOT EXISTS "public"."parking_payment_transactions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "booking_id" "uuid" NOT NULL,
    "parking_id" "uuid" NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "guest_charge_total" numeric(12,2) NOT NULL,
    "host_gross_total" numeric(12,2) NOT NULL,
    "commission_pct" numeric(5,4) NOT NULL,
    "host_net_total" numeric(12,2) NOT NULL,
    "nights" integer NOT NULL,
    "provider" "text" DEFAULT 'paymongo'::"text" NOT NULL,
    "provider_reference" "text",
    "checkout_url" "text",
    "payment_method_type" "text",
    "currency" "text" DEFAULT 'PHP'::"text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "failure_reason" "text",
    "raw_webhook_payload" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "paid_at" timestamp with time zone,
    "disbursed_at" timestamp with time zone,
    "disbursed_by" "uuid",
    "disbursement_reference" "text",
    "disbursement_method" "text" DEFAULT 'manual'::"text" NOT NULL,
    "clawback_amount" numeric(12,2),
    "clawback_reason" "text",
    "clawback_at" timestamp with time zone,
    "clawback_by" "uuid",
    "booking_channel" "text" DEFAULT 'standard'::"text" NOT NULL,
    "refund_review_at" timestamp with time zone,
    "refunded_at" timestamp with time zone,
    "refund_amount" numeric(12,2),
    "refund_reference" "text",
    "refund_reason" "text",
    "refunded_by" "uuid",
    "payment_fee_amount" numeric(12,2) DEFAULT 0 NOT NULL,
    "platform_net_total" numeric(12,2) DEFAULT 0 NOT NULL,
    "guest_fee_total" numeric(12,2) DEFAULT 0 NOT NULL,
    CONSTRAINT "parking_payment_transactions_booking_channel_check" CHECK (("booking_channel" = ANY (ARRAY['standard'::"text", 'direct_link'::"text"]))),
    CONSTRAINT "parking_payment_transactions_disbursement_method_check" CHECK (("disbursement_method" = ANY (ARRAY['manual'::"text", 'paymongo_platforms'::"text"]))),
    CONSTRAINT "parking_payment_transactions_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'paid'::"text", 'failed'::"text", 'expired'::"text", 'cancelled'::"text", 'refund_review'::"text", 'refunded'::"text"])))
);


ALTER TABLE "public"."parking_payment_transactions" OWNER TO "postgres";


COMMENT ON TABLE "public"."parking_payment_transactions" IS 'Audit ledger for PayMongo checkout links per parking booking payment. host_gross_total/commission_pct/host_net_total are an audit-trail snapshot only in Phase 3 (interim stub commission) -- no payout logic acts on them yet; Phase 4 owns real payout.';



COMMENT ON COLUMN "public"."parking_payment_transactions"."disbursed_at" IS 'Super-admin manually marked this booking''s host payout as disbursed (Phase 4 day-one path -- disbursement_method stays ''manual'' until real PayMongo Platforms split-payout ships).';



COMMENT ON COLUMN "public"."parking_payment_transactions"."clawback_amount" IS 'Manual admin-recorded clawback (e.g. chargeback after disbursement) -- audit trail only, no automated collection.';



COMMENT ON COLUMN "public"."parking_payment_transactions"."booking_channel" IS 'Snapshot of guest_submissions.parking_booking_channel at payment-link creation time — which commission rate (commission_pct here) actually applied. Kept alongside the transaction, not re-derived by joining back to the booking, for the same reason commission_pct is a snapshot.';



COMMENT ON COLUMN "public"."parking_payment_transactions"."refund_review_at" IS 'Host cancelled after payment; guest refund is owed. Blocks mark_disbursed until recorded.';



COMMENT ON COLUMN "public"."parking_payment_transactions"."refund_amount" IS 'Manual refund recorded by a super admin (refund itself is issued in the PayMongo dashboard).';



COMMENT ON COLUMN "public"."parking_payment_transactions"."payment_fee_amount" IS 'Estimated processor fee snapshotted at checkout creation (guest_charge_total × payment_fee_pct + payment_fee_fixed). 0 for offline and complimentary bookings.';



COMMENT ON COLUMN "public"."parking_payment_transactions"."platform_net_total" IS 'What the platform actually keeps: guest_charge_total − host_net_total − payment_fee_amount. Snapshotted at checkout creation so later config changes never move it.';



COMMENT ON COLUMN "public"."parking_payment_transactions"."guest_fee_total" IS 'Guest service fee included in guest_charge_total (guest_charge_total = host_gross_total + guest_fee_total for new rows).';



CREATE TABLE IF NOT EXISTS "public"."parking_pricing_date_overrides" (
    "id" bigint NOT NULL,
    "parking_id" "uuid" NOT NULL,
    "pricing_date" "date" NOT NULL,
    "nightly_rate" numeric(12,2) NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "parking_pricing_date_overrides_nightly_rate_check" CHECK (("nightly_rate" >= (0)::numeric))
);


ALTER TABLE "public"."parking_pricing_date_overrides" OWNER TO "postgres";


COMMENT ON TABLE "public"."parking_pricing_date_overrides" IS 'Per-date nightly rate overrides from the parking Pricing calendar.';



CREATE SEQUENCE IF NOT EXISTS "public"."parking_pricing_date_overrides_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."parking_pricing_date_overrides_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."parking_pricing_date_overrides_id_seq" OWNED BY "public"."parking_pricing_date_overrides"."id";



CREATE TABLE IF NOT EXISTS "public"."parking_settings" (
    "parking_id" "uuid" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "payment_provider" "text",
    "gcash_name" "text",
    "gcash_number" "text",
    "gcash_qr_image_url" "text",
    "payment_methods" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "parking_notification_templates" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "weekday_nightly_rate" numeric(12,2),
    "weekend_nightly_rate" numeric(12,2),
    "telegram_global_bot_token_encrypted" "text",
    "automation_toggles" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    CONSTRAINT "parking_settings_weekday_nightly_rate_check" CHECK ((("weekday_nightly_rate" IS NULL) OR ("weekday_nightly_rate" >= (0)::numeric))),
    CONSTRAINT "parking_settings_weekend_nightly_rate_check" CHECK ((("weekend_nightly_rate" IS NULL) OR ("weekend_nightly_rate" >= (0)::numeric)))
);


ALTER TABLE "public"."parking_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."parking_settings" IS 'Per-parking operator config (payment, integrations, parking notification templates).';



COMMENT ON COLUMN "public"."parking_settings"."weekday_nightly_rate" IS 'Default Mon–Thu nightly rate for this parking slot (Pricing page).';



COMMENT ON COLUMN "public"."parking_settings"."weekend_nightly_rate" IS 'Default Fri–Sun nightly rate for this parking slot.';



COMMENT ON COLUMN "public"."parking_settings"."telegram_global_bot_token_encrypted" IS 'Optional shared Telegram bot token for parking notification modules.';



COMMENT ON COLUMN "public"."parking_settings"."automation_toggles" IS 'Parking-scoped email automation master switches (reservation request, guest confirmed, no-host).';



CREATE TABLE IF NOT EXISTS "public"."parkings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "status" "text" DEFAULT 'ACTIVE'::"text" NOT NULL,
    "residence_name" "text",
    "tower" "text",
    "level" "text",
    "slot_label" "text" NOT NULL,
    "parking_type" "text" DEFAULT 'inside_tower'::"text" NOT NULL,
    "rate_per_night" numeric(12,2),
    "settings" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "accepted_vehicle_types" "text"[] DEFAULT ARRAY['car'::"text"] NOT NULL,
    "direct_booking_token" "text",
    "is_test" boolean DEFAULT false NOT NULL,
    CONSTRAINT "parkings_accepted_vehicle_types_check" CHECK ((("accepted_vehicle_types" <@ ARRAY['car'::"text", 'motorcycle'::"text"]) AND ("cardinality"("accepted_vehicle_types") >= 1))),
    CONSTRAINT "parkings_parking_type_check" CHECK (("parking_type" = ANY (ARRAY['inside_tower'::"text", 'outside_tower'::"text", 'motorcycle'::"text"]))),
    CONSTRAINT "parkings_rate_per_night_check" CHECK ((("rate_per_night" IS NULL) OR ("rate_per_night" >= (0)::numeric))),
    CONSTRAINT "parkings_status_check" CHECK (("status" = ANY (ARRAY['ACTIVE'::"text", 'INACTIVE'::"text"]))),
    CONSTRAINT "parkings_test_never_active" CHECK (((NOT "is_test") OR ("status" <> 'ACTIVE'::"text")))
);


ALTER TABLE "public"."parkings" OWNER TO "postgres";


COMMENT ON TABLE "public"."parkings" IS 'Rentable parking slots scoped to an organization (one row = one slot).';



COMMENT ON COLUMN "public"."parkings"."accepted_vehicle_types" IS 'Guest vehicle types this slot accepts: car and/or motorcycle. Used for broadcast candidate matching.';



COMMENT ON COLUMN "public"."parkings"."direct_booking_token" IS 'Opaque per-listing token for the Phase 8 direct-booking link (/parkings/:slug/form?dl=<token>). Generated on demand (ensureParkingDirectBookingToken), never guessable/sequential — matching it at submit time is what tags a booking as the reduced-commission direct_link channel instead of standard. Not itself a secret requiring rotation (losing it only loses the discount, never grants access to anything), but kept unguessable so a guest/host can''t game the discount by guessing another host''s token.';



COMMENT ON COLUMN "public"."parkings"."is_test" IS 'Mirrors organizations.is_test. A test parking may never be ACTIVE, so it can never appear publicly.';



CREATE TABLE IF NOT EXISTS "public"."plan_price_migrations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "plan_id" "uuid" NOT NULL,
    "effective_on" timestamp with time zone NOT NULL,
    "new_pricing" "jsonb" NOT NULL,
    "notified_count" integer DEFAULT 0 NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "canceled_at" timestamp with time zone
);


ALTER TABLE "public"."plan_price_migrations" OWNER TO "postgres";


COMMENT ON TABLE "public"."plan_price_migrations" IS 'Scheduled moves of existing subscribers to a plan''s current price. Applied at the first renewal on or after effective_on.';



CREATE TABLE IF NOT EXISTS "public"."platform_analytics_benchmark_cache" (
    "id" "text" NOT NULL,
    "computed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "sample_size" integer DEFAULT 0 NOT NULL,
    "occupancy_values" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "adr_values" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "median_occupancy_rate" numeric,
    "median_adr" numeric
);


ALTER TABLE "public"."platform_analytics_benchmark_cache" OWNER TO "postgres";


COMMENT ON TABLE "public"."platform_analytics_benchmark_cache" IS 'Cached peer occupancy/ADR values for the Host Analytics "vs Kame median" benchmark. Refreshed lazily by computePlatformBenchmark when the cached row is older than BENCHMARK_CACHE_TTL_HOURS. Single global row (id = ''global'').';



CREATE TABLE IF NOT EXISTS "public"."platform_host_settings" (
    "id" boolean DEFAULT true NOT NULL,
    "announcements" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "platform_host_settings_singleton" CHECK (("id" = true))
);


ALTER TABLE "public"."platform_host_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."platform_host_settings" IS 'Singleton platform settings for host dashboard announcements shown to every signed-in host.';



CREATE TABLE IF NOT EXISTS "public"."platform_parking_settings" (
    "id" integer DEFAULT 1 NOT NULL,
    "commission_pct" numeric(5,4) DEFAULT 0.10 NOT NULL,
    "guest_rate_weekday" numeric(12,2) DEFAULT 400 NOT NULL,
    "guest_rate_weekend" numeric(12,2) DEFAULT 400 NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    "support_escalation_phone" "text",
    "direct_commission_pct" numeric(5,4) DEFAULT 0.05 NOT NULL,
    "payment_fee_pct" numeric(5,4) DEFAULT 0.03125 NOT NULL,
    "payment_fee_fixed" numeric(12,2) DEFAULT 15 NOT NULL,
    "guest_fee_pct" numeric(5,4) DEFAULT 0.05 NOT NULL,
    "guest_fee_fixed" numeric(12,2) DEFAULT 15 NOT NULL,
    CONSTRAINT "platform_parking_settings_commission_range" CHECK ((("commission_pct" >= (0)::numeric) AND ("commission_pct" <= (1)::numeric))),
    CONSTRAINT "platform_parking_settings_direct_commission_range" CHECK ((("direct_commission_pct" >= (0)::numeric) AND ("direct_commission_pct" <= (1)::numeric))),
    CONSTRAINT "platform_parking_settings_guest_fee_range" CHECK ((("guest_fee_pct" >= (0)::numeric) AND ("guest_fee_pct" <= (1)::numeric) AND ("guest_fee_fixed" >= (0)::numeric))),
    CONSTRAINT "platform_parking_settings_payment_fee_fixed_nonnegative" CHECK (("payment_fee_fixed" >= (0)::numeric)),
    CONSTRAINT "platform_parking_settings_payment_fee_pct_range" CHECK ((("payment_fee_pct" >= (0)::numeric) AND ("payment_fee_pct" <= (1)::numeric))),
    CONSTRAINT "platform_parking_settings_rates_nonnegative" CHECK ((("guest_rate_weekday" >= (0)::numeric) AND ("guest_rate_weekend" >= (0)::numeric))),
    CONSTRAINT "platform_parking_settings_singleton" CHECK (("id" = 1))
);


ALTER TABLE "public"."platform_parking_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."platform_parking_settings" IS 'Singleton commission % + guest rate config for the parkings vertical. Replaces the Phase 2/3 interim flat stubs (STUB_GUEST_PARKING_RATE_*/STUB_COMMISSION_PCT in parkingPricing.ts, kept only as a fallback if this row is ever missing) -- resolveParkingPlatformSettings() is the single source of truth. Values are snapshotted onto parking_payment_transactions at checkout-creation time, never recomputed retroactively for an existing transaction.';



COMMENT ON COLUMN "public"."platform_parking_settings"."support_escalation_phone" IS 'Platform admin/support phone shown to guests on the parking status page regardless of chat or endorsement state, for when a host is unresponsive on-site (Phase 5 decision #7).';



COMMENT ON COLUMN "public"."platform_parking_settings"."direct_commission_pct" IS 'Commission % applied to bookings made through a host''s Phase 8 direct-booking link, instead of commission_pct. Independently configurable (decision #1) — defaults to half of the standard rate but the two are not kept in sync automatically.';



COMMENT ON COLUMN "public"."platform_parking_settings"."payment_fee_pct" IS 'Estimated payment-processor cut of the guest charge (e.g. PayMongo local card 3.125%). Configurable because the real rate varies by payment method. Used only to estimate platform net margin, never to compute the host payout.';



COMMENT ON COLUMN "public"."platform_parking_settings"."payment_fee_fixed" IS 'Fixed per-transaction processor fee in pesos (e.g. PayMongo ₱15). Added on top of payment_fee_pct when estimating platform net margin.';



COMMENT ON COLUMN "public"."platform_parking_settings"."guest_fee_pct" IS 'Guest service fee as a fraction of the host gross, added on top of the host rate at checkout.';



COMMENT ON COLUMN "public"."platform_parking_settings"."guest_fee_fixed" IS 'Flat guest service fee in pesos per booking (not per night); passes the processor fixed fee through.';



CREATE TABLE IF NOT EXISTS "public"."platform_payment_settings" (
    "id" integer DEFAULT 1 NOT NULL,
    "enabled_payment_methods" "jsonb" DEFAULT '["qrph", "paymaya", "dob"]'::"jsonb" NOT NULL,
    "enabled_banks" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "renewal_link_lead_days" integer DEFAULT 5 NOT NULL,
    "grace_period_days" integer DEFAULT 5 NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    "suspension_cancel_days" integer DEFAULT 30 NOT NULL,
    "pending_checkout_ttl_hours" integer DEFAULT 24 NOT NULL,
    CONSTRAINT "platform_payment_settings_pending_checkout_ttl_hours_check" CHECK ((("pending_checkout_ttl_hours" >= 1) AND ("pending_checkout_ttl_hours" <= 168))),
    CONSTRAINT "platform_payment_settings_singleton" CHECK (("id" = 1)),
    CONSTRAINT "platform_payment_settings_suspension_cancel_days_check" CHECK ((("suspension_cancel_days" >= 1) AND ("suspension_cancel_days" <= 365)))
);


ALTER TABLE "public"."platform_payment_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."platform_payment_settings" IS 'Singleton PayMongo rails + renewal/dunning config for property subscription billing.';



CREATE TABLE IF NOT EXISTS "public"."platform_settings" (
    "id" integer DEFAULT 1 NOT NULL,
    "default_plan_code" "text",
    "signups_enabled" boolean DEFAULT true NOT NULL,
    "maintenance_mode" boolean DEFAULT false NOT NULL,
    "maintenance_message" "text",
    "support_email" "text",
    "legal_terms_url" "text",
    "legal_privacy_url" "text",
    "public_rate_limit_per_min" integer DEFAULT 60 NOT NULL,
    "updated_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "host_reward_enabled" boolean DEFAULT false NOT NULL,
    "host_reward_plan_code" "text" DEFAULT 'growth'::"text",
    "host_reward_duration_days" integer DEFAULT 30 NOT NULL,
    "host_reward_trigger" "text" DEFAULT 'recommended_verification_approved'::"text" NOT NULL,
    "host_reward_campaign_start" timestamp with time zone,
    "host_reward_campaign_end" timestamp with time zone,
    "host_reward_max_per_org" integer DEFAULT 1 NOT NULL,
    "host_reward_apply_to_paid_org" "text" DEFAULT 'skip'::"text" NOT NULL,
    "activity_log_retention_months" integer DEFAULT 24 NOT NULL,
    "authenticated_rate_limit_enforce" boolean DEFAULT false NOT NULL,
    "authenticated_rate_limit_per_min" integer DEFAULT 300 NOT NULL,
    "migration_cutover_at" timestamp with time zone,
    CONSTRAINT "platform_settings_activity_log_retention_months_check" CHECK (("activity_log_retention_months" >= 6)),
    CONSTRAINT "platform_settings_authenticated_rate_limit_per_min_check" CHECK (("authenticated_rate_limit_per_min" > 0)),
    CONSTRAINT "platform_settings_host_reward_apply_to_paid_org_check" CHECK (("host_reward_apply_to_paid_org" = ANY (ARRAY['skip'::"text", 'extend'::"text"]))),
    CONSTRAINT "platform_settings_host_reward_duration_days_check" CHECK (("host_reward_duration_days" > 0)),
    CONSTRAINT "platform_settings_host_reward_max_per_org_check" CHECK (("host_reward_max_per_org" >= 1)),
    CONSTRAINT "platform_settings_host_reward_trigger_check" CHECK (("host_reward_trigger" = ANY (ARRAY['recommended_verification_submitted'::"text", 'recommended_verification_approved'::"text"]))),
    CONSTRAINT "platform_settings_id_check" CHECK (("id" = 1)),
    CONSTRAINT "platform_settings_public_rate_limit_per_min_check" CHECK (("public_rate_limit_per_min" > 0))
);


ALTER TABLE "public"."platform_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."platform_settings" IS 'Singleton platform operational config — signups on/off, maintenance mode, default plan, support/legal links, public rate limit.';



COMMENT ON COLUMN "public"."platform_settings"."host_reward_enabled" IS 'When true, Free hosts may submit Recommended verification and earn a time-limited Pro grant.';



COMMENT ON COLUMN "public"."platform_settings"."host_reward_plan_code" IS 'pricing_plans.code granted by the Recommended verification reward.';



COMMENT ON COLUMN "public"."platform_settings"."host_reward_trigger" IS 'When to grant: on Recommended submit or only after super-admin approval.';



COMMENT ON COLUMN "public"."platform_settings"."activity_log_retention_months" IS 'How many months of activity_log rows the monthly retention cron keeps hot. Floor 6. Data is retained regardless of a plan''s queryable window.';



COMMENT ON COLUMN "public"."platform_settings"."authenticated_rate_limit_enforce" IS 'Kill switch for doc-23 wrapper enforcement: off = log-only (console.warn), on = real 429. Flip off instantly if the default limit misfires on real traffic.';



COMMENT ON COLUMN "public"."platform_settings"."authenticated_rate_limit_per_min" IS 'Requests per 60s per authenticated user on serveAdmin/serveAuthenticated before a 429, when enforcement is on. Default 300/60s: 2.5x the original 120/60s log-only default, since no measured hosted-traffic baseline exists yet (doc 00 gap) — biased loose on purpose to avoid false positives on bulk-editing hosts or multi-tab polling.';



COMMENT ON COLUMN "public"."platform_settings"."migration_cutover_at" IS 'Legacy → mt-prod cutover marker (plan section 5.6). Cron sweeps skip bookings whose stay predates this for guest-facing sends — no historic review-request/reminder blasts. NULL = no cutover (guards inactive). Set by the migration shaping script at T0.';



CREATE TABLE IF NOT EXISTS "public"."platform_super_admins" (
    "user_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."platform_super_admins" OWNER TO "postgres";


COMMENT ON TABLE "public"."platform_super_admins" IS 'Users with platform super-admin access. Bootstrap via SUPER_ADMIN_EMAILS; rows can be added for audit/persistence.';



CREATE TABLE IF NOT EXISTS "public"."pricing_plans" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "code" "text" NOT NULL,
    "name" "text" NOT NULL,
    "tagline" "text",
    "sort_order" integer DEFAULT 0 NOT NULL,
    "pricing_model" "text" NOT NULL,
    "price_php" numeric,
    "billing_interval" "text" DEFAULT 'month'::"text" NOT NULL,
    "commission_rate_percent" numeric,
    "features" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "is_default" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "discount_percent" numeric DEFAULT 0 NOT NULL,
    "volume_discount_tiers" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "volume_ramp_floor_php" integer DEFAULT 500 NOT NULL,
    "volume_ramp_at_count" integer DEFAULT 10 NOT NULL,
    "ai_limit_profile_id" "uuid",
    CONSTRAINT "pricing_plans_billing_interval_check" CHECK (("billing_interval" = 'month'::"text")),
    CONSTRAINT "pricing_plans_discount_percent_range" CHECK ((("discount_percent" >= (0)::numeric) AND ("discount_percent" <= (100)::numeric))),
    CONSTRAINT "pricing_plans_pricing_model_check" CHECK (("pricing_model" = ANY (ARRAY['subscription'::"text", 'commission'::"text"]))),
    CONSTRAINT "pricing_plans_volume_discount_tiers_array" CHECK (("jsonb_typeof"("volume_discount_tiers") = 'array'::"text")),
    CONSTRAINT "pricing_plans_volume_ramp_at_min" CHECK (("volume_ramp_at_count" >= 1)),
    CONSTRAINT "pricing_plans_volume_ramp_floor_nonneg" CHECK (("volume_ramp_floor_php" >= 0))
);


ALTER TABLE "public"."pricing_plans" OWNER TO "postgres";


COMMENT ON TABLE "public"."pricing_plans" IS 'Host-facing tier catalog (subscription ladder + optional commission plan). Super-admin CRUD; seeded defaults.';



COMMENT ON COLUMN "public"."pricing_plans"."discount_percent" IS 'Percent off list price_php for subscription tiers. Checkout and host Plans UI use floor(list * (100 - discount) / 100).';



COMMENT ON COLUMN "public"."pricing_plans"."volume_discount_tiers" IS 'Array of {minProperties, discountPercent}, ascending by minProperties. Applied to the
   extended total (per-property rate x enrolled property count) on top of discount_percent''s
   flat promo markdown — see _shared/planPricing.ts#computeOrgSubscriptionTotalPhp.';



COMMENT ON COLUMN "public"."pricing_plans"."volume_ramp_floor_php" IS 'Per-property floor (PHP) at volume_ramp_at_count enrolled properties during the 1…N linear ramp — see planPricing.ts#resolveRampEffectivePerPropertyPhp.';



COMMENT ON COLUMN "public"."pricing_plans"."volume_ramp_at_count" IS 'Property count at which the linear ramp reaches volume_ramp_floor_php; counts above this use volume_discount_tiers.';



COMMENT ON COLUMN "public"."pricing_plans"."ai_limit_profile_id" IS 'AI limit profile applied to every org on this plan. NULL = platform default profile.';



CREATE TABLE IF NOT EXISTS "public"."processed_emails" (
    "message_id" "text" NOT NULL,
    "thread_id" "text",
    "kind" "text" NOT NULL,
    "status" "text" NOT NULL,
    "reason" "text",
    "booking_id" "uuid",
    "subject" "text",
    "processed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "processed_emails_kind_check" CHECK (("kind" = ANY (ARRAY['gaf'::"text", 'pet'::"text"]))),
    CONSTRAINT "processed_emails_status_check" CHECK (("status" = ANY (ARRAY['applied'::"text", 'skipped'::"text", 'failed'::"text"])))
);


ALTER TABLE "public"."processed_emails" OWNER TO "postgres";


COMMENT ON TABLE "public"."processed_emails" IS 'RLS enabled with no policy (doc 22 Phase 22.1) — edge-function/service-role access only (approval-email-webhook), no direct browser reads.';



COMMENT ON COLUMN "public"."processed_emails"."message_id" IS 'Gmail message id (primary key — prevents double-apply on history replay).';



COMMENT ON COLUMN "public"."processed_emails"."thread_id" IS 'Gmail thread id (for grouping + debugging).';



COMMENT ON COLUMN "public"."processed_emails"."kind" IS 'Azure approval category: gaf or pet.';



COMMENT ON COLUMN "public"."processed_emails"."status" IS 'applied = we ran the transition; skipped = intentional no-op (e.g. no match); failed = error (see reason).';



COMMENT ON COLUMN "public"."processed_emails"."reason" IS 'Human-readable reason for skipped/failed (e.g. ambiguous_multiple_bookings).';



COMMENT ON COLUMN "public"."processed_emails"."booking_id" IS 'Matched booking id when we successfully applied. NULL for skipped/failed or when match was ambiguous.';



COMMENT ON COLUMN "public"."processed_emails"."subject" IS 'Message subject for debugging (redact PII if ever exposed in logs).';



CREATE TABLE IF NOT EXISTS "public"."processed_paymongo_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "event_id" "text" NOT NULL,
    "event_type" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."processed_paymongo_events" OWNER TO "postgres";


COMMENT ON TABLE "public"."processed_paymongo_events" IS 'Webhook dedupe — PayMongo may redeliver events.';



CREATE TABLE IF NOT EXISTS "public"."properties" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "type" "text" DEFAULT 'CONDO'::"text" NOT NULL,
    "status" "text" DEFAULT 'ACTIVE'::"text" NOT NULL,
    "address" "text",
    "tower_and_unit" "text",
    "residence_name" "text",
    "max_guests" integer,
    "settings" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "tower" "text",
    "unit_number" "text",
    "city" "text",
    "inactive_reason" "text",
    "archived_at" timestamp with time zone,
    "archived_by" "uuid",
    "paused_at" timestamp with time zone,
    "is_test" boolean DEFAULT false NOT NULL,
    CONSTRAINT "properties_inactive_reason_check" CHECK ((("inactive_reason" IS NULL) OR ("inactive_reason" = ANY (ARRAY['pending_verification'::"text", 'paused'::"text", 'contract_lapsed'::"text", 'consideration_denied'::"text", 'succession'::"text", 'archived'::"text"])))),
    CONSTRAINT "properties_lifecycle_status_check" CHECK (((("status" = 'ACTIVE'::"text") AND ("inactive_reason" IS NULL)) OR (("status" = 'INACTIVE'::"text") AND ("inactive_reason" IS NOT NULL)))),
    CONSTRAINT "properties_max_guests_check" CHECK ((("max_guests" IS NULL) OR ("max_guests" > 0))),
    CONSTRAINT "properties_slug_format" CHECK (("slug" ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'::"text")),
    CONSTRAINT "properties_status_check" CHECK (("status" = ANY (ARRAY['ACTIVE'::"text", 'INACTIVE'::"text"]))),
    CONSTRAINT "properties_test_never_active" CHECK (((NOT "is_test") OR ("status" <> 'ACTIVE'::"text"))),
    CONSTRAINT "properties_tower_allowed_check" CHECK ((("tower" IS NULL) OR ("tower" = ANY (ARRAY['Monaco'::"text", 'Bali'::"text", 'Barbados'::"text"])))),
    CONSTRAINT "properties_unit_number_format_check" CHECK ((("unit_number" IS NULL) OR ("unit_number" ~ '^\d{4}$'::"text")))
);


ALTER TABLE "public"."properties" OWNER TO "postgres";


COMMENT ON TABLE "public"."properties" IS 'Bookable property within an organization. Azure condo units in Phase 1.';



COMMENT ON COLUMN "public"."properties"."tower" IS 'Azure tower name (Monaco | Bali | Barbados). Part of global unit identity.';



COMMENT ON COLUMN "public"."properties"."unit_number" IS 'Four-digit unit number within the tower. Part of global unit identity.';



COMMENT ON COLUMN "public"."properties"."city" IS 'Marketing city for public search/filters. Backfilled from settings.city; keep in sync on property updates.';



COMMENT ON COLUMN "public"."properties"."inactive_reason" IS 'Why the listing is INACTIVE. NULL iff status = ACTIVE (properties_lifecycle_status_check).';



COMMENT ON COLUMN "public"."properties"."archived_at" IS 'When the host retired the listing. Only set for inactive_reason = archived.';



COMMENT ON COLUMN "public"."properties"."paused_at" IS 'When the host paused new bookings. Survives verification approval and contract changes.';



COMMENT ON COLUMN "public"."properties"."is_test" IS 'Mirrors organizations.is_test. A test property may never be ACTIVE, so it can never appear publicly.';



CREATE TABLE IF NOT EXISTS "public"."property_analytics_reviews" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "property_id" "uuid" NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "period_start" "date" NOT NULL,
    "period_end" "date" NOT NULL,
    "generated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "generated_by" "uuid",
    "model" "text" NOT NULL,
    "headline" "text" NOT NULL,
    "score" integer NOT NULL,
    "score_delta" integer,
    "payload" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "is_latest" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "property_analytics_reviews_score_check" CHECK ((("score" >= 0) AND ("score" <= 100)))
);


ALTER TABLE "public"."property_analytics_reviews" OWNER TO "postgres";


COMMENT ON TABLE "public"."property_analytics_reviews" IS 'AI Performance Review outputs (weekly cron + on-demand regenerate). Advisory only — never mutates a rate or setting. is_latest marks the current review per property.';



CREATE TABLE IF NOT EXISTS "public"."property_blocked_dates" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "property_id" "uuid" NOT NULL,
    "start_date" "date" NOT NULL,
    "end_date" "date" NOT NULL,
    "note" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    "source" "text" DEFAULT 'manual'::"text" NOT NULL,
    "feed_id" "uuid",
    "external_uid" "text",
    "external_summary" "text",
    "last_seen_at" timestamp with time zone,
    "external_kind" "text",
    CONSTRAINT "property_blocked_dates_external_kind_check" CHECK (("external_kind" = ANY (ARRAY['reservation'::"text", 'block'::"text"]))),
    CONSTRAINT "property_blocked_dates_range_chk" CHECK (("end_date" > "start_date")),
    CONSTRAINT "property_blocked_dates_source_check" CHECK (("source" = ANY (ARRAY['manual'::"text", 'ical_import'::"text"])))
);


ALTER TABLE "public"."property_blocked_dates" OWNER TO "postgres";


COMMENT ON COLUMN "public"."property_blocked_dates"."source" IS 'manual = owner block via property-pricing; ical_import = written by calendar-sync-cron.';



COMMENT ON COLUMN "public"."property_blocked_dates"."external_kind" IS 'For source=ical_import rows: reservation (a real stay) or block (host block / unavailable). NULL on manual and legacy rows.';



CREATE TABLE IF NOT EXISTS "public"."property_calendar_export" (
    "property_id" "uuid" NOT NULL,
    "token" "text" NOT NULL,
    "is_enabled" boolean DEFAULT false NOT NULL,
    "rotated_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "last_served_at" timestamp with time zone
);


ALTER TABLE "public"."property_calendar_export" OWNER TO "postgres";


COMMENT ON TABLE "public"."property_calendar_export" IS 'One row per property, lazily created on first read. token guards GET /functions/v1/ical-export.';



COMMENT ON COLUMN "public"."property_calendar_export"."is_enabled" IS 'Host must turn on Share with Airbnb; default false (opt-in).';



CREATE TABLE IF NOT EXISTS "public"."property_calendar_feeds" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "property_id" "uuid" NOT NULL,
    "provider" "text" NOT NULL,
    "label" "text",
    "ics_url_encrypted" "text" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "create_bookings" boolean DEFAULT false NOT NULL,
    "last_attempted_at" timestamp with time zone,
    "last_success_at" timestamp with time zone,
    "last_error" "text",
    "consecutive_failures" integer DEFAULT 0 NOT NULL,
    "empty_pull_streak" integer DEFAULT 0 NOT NULL,
    "last_etag" "text",
    "last_modified_header" "text",
    "last_feed_hash" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "echo_warning_at" timestamp with time zone,
    "export_never_read_at" timestamp with time zone,
    CONSTRAINT "property_calendar_feeds_provider_check" CHECK (("provider" = ANY (ARRAY['airbnb'::"text", 'agoda'::"text", 'booking_com'::"text"])))
);


ALTER TABLE "public"."property_calendar_feeds" OWNER TO "postgres";


COMMENT ON COLUMN "public"."property_calendar_feeds"."ics_url_encrypted" IS 'AES-256-GCM encrypted external iCal URL (property-scoped). Decrypt only inside edge functions.';



COMMENT ON COLUMN "public"."property_calendar_feeds"."create_bookings" IS 'Phase 2: promote reservation VEVENTs to guest_submissions rows (held in PENDING_REVIEW). Phase 1 forces false.';



COMMENT ON COLUMN "public"."property_calendar_feeds"."echo_warning_at" IS 'Set when the latest pull looked like the channel exported closed dates as well as reservations. Cleared automatically on the next pull without the tell.';



COMMENT ON COLUMN "public"."property_calendar_feeds"."export_never_read_at" IS 'Set once by the sweep when a feed older than 24 h has no export read for its channel. Host-visible setup hint and one PostHog outcome event; never cleared automatically.';



CREATE TABLE IF NOT EXISTS "public"."property_cancellation_policy_versions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "property_id" "uuid" NOT NULL,
    "policy" "jsonb" NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."property_cancellation_policy_versions" OWNER TO "postgres";


COMMENT ON TABLE "public"."property_cancellation_policy_versions" IS 'Append-only history of a property cancellation policy. Current version id lives at properties.settings.cancellationPolicyVersionId.';



CREATE TABLE IF NOT EXISTS "public"."property_custom_roles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "property_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "permissions" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "property_custom_roles_name_nonempty" CHECK (("char_length"(TRIM(BOTH FROM "name")) > 0)),
    CONSTRAINT "property_custom_roles_permissions_array" CHECK (("jsonb_typeof"("permissions") = 'array'::"text"))
);


ALTER TABLE "public"."property_custom_roles" OWNER TO "postgres";


COMMENT ON TABLE "public"."property_custom_roles" IS 'Named permission templates assignable on one property (Full Access, Operations, Read Only, or custom).';



CREATE TABLE IF NOT EXISTS "public"."property_guest_essentials" (
    "property_id" "uuid" NOT NULL,
    "wifi_name" "text",
    "wifi_password" "text",
    "door_code" "text",
    "unit_floor" "text",
    "parking_slot_note" "text",
    "emergency_contact_name" "text",
    "emergency_contact_phone" "text",
    "building_security_phone" "text",
    "garbage_schedule" "text",
    "quiet_hours" "text",
    "reveal_lead_hours" integer DEFAULT 24 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "property_guest_essentials_reveal_lead_hours_range" CHECK ((("reveal_lead_hours" >= 0) AND ("reveal_lead_hours" <= 720)))
);


ALTER TABLE "public"."property_guest_essentials" OWNER TO "postgres";


COMMENT ON TABLE "public"."property_guest_essentials" IS 'Structured arrival essentials per property (Wi-Fi, door code, unit, contacts). Read only by get-guest-trip and get-guest-stay-guide; secrets withheld until the reveal time.';



CREATE TABLE IF NOT EXISTS "public"."property_invitations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "property_id" "uuid" NOT NULL,
    "email" "text" NOT NULL,
    "role_id" "text" NOT NULL,
    "permissions" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "token" "text" DEFAULT "encode"("extensions"."gen_random_bytes"(32), 'hex'::"text") NOT NULL,
    "expires_at" timestamp with time zone NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "sent_by" "uuid" NOT NULL,
    "sent_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "accepted_at" timestamp with time zone,
    "accepted_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "display_name" "text",
    "contact_phone" "text",
    CONSTRAINT "property_invitations_email_nonempty" CHECK (("char_length"(TRIM(BOTH FROM "email")) > 0)),
    CONSTRAINT "property_invitations_permissions_array" CHECK (("jsonb_typeof"("permissions") = 'array'::"text")),
    CONSTRAINT "property_invitations_role_id_format" CHECK ((("role_id" = 'ADMIN'::"text") OR ("role_id" ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'::"text"))),
    CONSTRAINT "property_invitations_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'accepted'::"text", 'expired'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "public"."property_invitations" OWNER TO "postgres";


COMMENT ON TABLE "public"."property_invitations" IS 'Pending property team invites. Accept via Google sign-in with matching email (edge function).';



COMMENT ON COLUMN "public"."property_invitations"."display_name" IS 'Guest-facing display name pre-filled on accept into property_members.display_name';



COMMENT ON COLUMN "public"."property_invitations"."contact_phone" IS 'Guest-facing phone pre-filled on accept into property_members.contact_phone';



CREATE TABLE IF NOT EXISTS "public"."property_members" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "property_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role_id" "text" NOT NULL,
    "permissions" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "saved_permissions" "jsonb",
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "invited_by" "uuid",
    "assigned_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "last_active_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "display_name" "text",
    "contact_phone" "text",
    "plan_limited" boolean DEFAULT false NOT NULL,
    "assigned_via_org" boolean DEFAULT false NOT NULL,
    CONSTRAINT "property_members_permissions_array" CHECK (("jsonb_typeof"("permissions") = 'array'::"text")),
    CONSTRAINT "property_members_role_id_format" CHECK ((("role_id" = 'ADMIN'::"text") OR ("role_id" ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'::"text"))),
    CONSTRAINT "property_members_saved_permissions_array" CHECK ((("saved_permissions" IS NULL) OR ("jsonb_typeof"("saved_permissions") = 'array'::"text"))),
    CONSTRAINT "property_members_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'inactive'::"text"])))
);


ALTER TABLE "public"."property_members" OWNER TO "postgres";


COMMENT ON TABLE "public"."property_members" IS 'Property-scoped team access. Org owner is not stored here — full access is implicit.';



COMMENT ON COLUMN "public"."property_members"."saved_permissions" IS 'Snapshot taken on deactivate; restored to permissions on activate.';



COMMENT ON COLUMN "public"."property_members"."display_name" IS 'Public-facing name override; falls back to auth profile name when null.';



COMMENT ON COLUMN "public"."property_members"."contact_phone" IS 'Public-facing contact phone for host display on property pages and emails.';



COMMENT ON COLUMN "public"."property_members"."plan_limited" IS 'True when status=inactive was set automatically because the property''s current plan does not cover this seat, not by an admin''s manual deactivation. Cleared on any manual status change.';



COMMENT ON COLUMN "public"."property_members"."assigned_via_org" IS 'True when membership was created from org team listing assignment — excluded from property pooled seat counts.';



CREATE TABLE IF NOT EXISTS "public"."property_page_views" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "property_id" "uuid" NOT NULL,
    "viewed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "session_id" "text" NOT NULL,
    "referrer_host" "text",
    "utm_source" "text",
    "utm_medium" "text",
    "utm_campaign" "text",
    "device_class" "text" DEFAULT 'desktop'::"text" NOT NULL,
    "is_bot" boolean DEFAULT false NOT NULL,
    CONSTRAINT "property_page_views_device_class_check" CHECK (("device_class" = ANY (ARRAY['mobile'::"text", 'tablet'::"text", 'desktop'::"text"])))
);


ALTER TABLE "public"."property_page_views" OWNER TO "postgres";


COMMENT ON TABLE "public"."property_page_views" IS 'Minimal first-party pageview log for public property pages. No PII — session_id is client-generated (localStorage), no raw user agent stored. Not indexed for per-row analytical use beyond the property+date range scan; expected to be pruned after ~180 days by a follow-up cron (not yet built).';



CREATE TABLE IF NOT EXISTS "public"."property_pricing_date_overrides" (
    "id" bigint NOT NULL,
    "property_id" "uuid" NOT NULL,
    "pricing_date" "date" NOT NULL,
    "nightly_rate" numeric(12,2) NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "property_pricing_date_overrides_nightly_rate_check" CHECK (("nightly_rate" >= (0)::numeric))
);


ALTER TABLE "public"."property_pricing_date_overrides" OWNER TO "postgres";


COMMENT ON TABLE "public"."property_pricing_date_overrides" IS 'Per-date nightly rate overrides from the property Pricing calendar.';



CREATE SEQUENCE IF NOT EXISTS "public"."property_pricing_date_overrides_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."property_pricing_date_overrides_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."property_pricing_date_overrides_id_seq" OWNED BY "public"."property_pricing_date_overrides"."id";



CREATE TABLE IF NOT EXISTS "public"."property_settings_copy_log" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "source_property_id" "uuid" NOT NULL,
    "actor_user_id" "uuid",
    "groups" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "target_property_ids" "uuid"[] DEFAULT '{}'::"uuid"[] NOT NULL,
    "results" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."property_settings_copy_log" OWNER TO "postgres";


COMMENT ON TABLE "public"."property_settings_copy_log" IS 'Append-only log of copy-property-settings runs. results JSONB is per-target applied/skipped/failed.';



CREATE TABLE IF NOT EXISTS "public"."property_smart_pricing_recommendations" (
    "property_id" "uuid" NOT NULL,
    "pricing_date" "date" NOT NULL,
    "base_rate" numeric(12,2) NOT NULL,
    "recommended_rate" numeric(12,2) NOT NULL,
    "factors" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "applied" boolean DEFAULT false NOT NULL,
    "applied_at" timestamp with time zone,
    "source" "text" DEFAULT 'engine'::"text" NOT NULL,
    "run_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "property_smart_pricing_recommendations_base_rate_check" CHECK (("base_rate" >= (0)::numeric)),
    CONSTRAINT "property_smart_pricing_recommendations_recommended_rate_check" CHECK (("recommended_rate" >= (0)::numeric)),
    CONSTRAINT "property_smart_pricing_recommendations_source_check" CHECK (("source" = ANY (ARRAY['engine'::"text", 'engine_ai'::"text"])))
);


ALTER TABLE "public"."property_smart_pricing_recommendations" OWNER TO "postgres";


COMMENT ON TABLE "public"."property_smart_pricing_recommendations" IS 'Per-date Smart Pricing recommendations. applied=true rows resolve above holiday rules and below host date overrides / bookings / blocks.';



CREATE TABLE IF NOT EXISTS "public"."property_smart_pricing_runs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "property_id" "uuid" NOT NULL,
    "trigger" "text" NOT NULL,
    "window_start" "date",
    "window_end" "date",
    "nights_computed" integer DEFAULT 0 NOT NULL,
    "nights_changed" integer DEFAULT 0 NOT NULL,
    "avg_delta_pct" numeric(7,2),
    "ai_used" boolean DEFAULT false NOT NULL,
    "credits_consumed" numeric(12,3) DEFAULT 0 NOT NULL,
    "error" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "payload" "jsonb",
    "ai_warnings" "jsonb",
    "ai_rationales" "jsonb",
    "suggested_min_price" numeric(12,2),
    "suggested_max_price" numeric(12,2),
    CONSTRAINT "property_smart_pricing_runs_trigger_check" CHECK (("trigger" = ANY (ARRAY['cron'::"text", 'manual_preview'::"text", 'manual_apply'::"text"])))
);


ALTER TABLE "public"."property_smart_pricing_runs" OWNER TO "postgres";


COMMENT ON TABLE "public"."property_smart_pricing_runs" IS 'One row per Smart Pricing computation (cron sweep, manual preview, or manual apply).';



COMMENT ON COLUMN "public"."property_smart_pricing_runs"."payload" IS 'Frozen SmartRateResult[] for a manual_preview run — read back by smart-pricing-apply.';



CREATE TABLE IF NOT EXISTS "public"."property_smart_pricing_settings" (
    "property_id" "uuid" NOT NULL,
    "enabled" boolean DEFAULT false NOT NULL,
    "mode" "text" DEFAULT 'review_only'::"text" NOT NULL,
    "base_source" "text" DEFAULT 'property_rates'::"text" NOT NULL,
    "base_weekday" numeric(12,2),
    "base_weekend" numeric(12,2),
    "min_price" numeric(12,2),
    "max_price" numeric(12,2),
    "aggressiveness" "text" DEFAULT 'balanced'::"text" NOT NULL,
    "dow_adjust" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "season_rules" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "lead_time" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "orphan_gap_discount_pct" numeric(5,2) DEFAULT 15 NOT NULL,
    "occupancy_tilt_enabled" boolean DEFAULT true NOT NULL,
    "los_discounts" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "rounding" "text" DEFAULT 'r50'::"text" NOT NULL,
    "window_days" integer DEFAULT 365 NOT NULL,
    "ai_rationale_enabled" boolean DEFAULT false NOT NULL,
    "last_run_at" timestamp with time zone,
    "updated_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "property_smart_pricing_settings_aggressiveness_check" CHECK (("aggressiveness" = ANY (ARRAY['conservative'::"text", 'balanced'::"text", 'aggressive'::"text"]))),
    CONSTRAINT "property_smart_pricing_settings_base_source_check" CHECK (("base_source" = ANY (ARRAY['property_rates'::"text", 'custom'::"text"]))),
    CONSTRAINT "property_smart_pricing_settings_base_weekday_check" CHECK ((("base_weekday" IS NULL) OR ("base_weekday" >= (0)::numeric))),
    CONSTRAINT "property_smart_pricing_settings_base_weekend_check" CHECK ((("base_weekend" IS NULL) OR ("base_weekend" >= (0)::numeric))),
    CONSTRAINT "property_smart_pricing_settings_max_price_check" CHECK ((("max_price" IS NULL) OR ("max_price" >= (0)::numeric))),
    CONSTRAINT "property_smart_pricing_settings_min_price_check" CHECK ((("min_price" IS NULL) OR ("min_price" >= (0)::numeric))),
    CONSTRAINT "property_smart_pricing_settings_mode_check" CHECK (("mode" = ANY (ARRAY['review_only'::"text", 'autopilot'::"text"]))),
    CONSTRAINT "property_smart_pricing_settings_orphan_gap_discount_pct_check" CHECK ((("orphan_gap_discount_pct" >= (0)::numeric) AND ("orphan_gap_discount_pct" <= (90)::numeric))),
    CONSTRAINT "property_smart_pricing_settings_price_bounds" CHECK ((("min_price" IS NULL) OR ("max_price" IS NULL) OR ("max_price" >= "min_price"))),
    CONSTRAINT "property_smart_pricing_settings_rounding_check" CHECK (("rounding" = ANY (ARRAY['r50'::"text", 'r99'::"text", 'r100'::"text", 'none'::"text"]))),
    CONSTRAINT "property_smart_pricing_settings_window_days_check" CHECK ((("window_days" >= 30) AND ("window_days" <= 730)))
);


ALTER TABLE "public"."property_smart_pricing_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."property_smart_pricing_settings" IS 'Per-property Smart Pricing configuration (Pricing page). Deterministic engine knobs; gated on the smartPricing plan feature.';



CREATE TABLE IF NOT EXISTS "public"."property_template_contents" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "property_id" "uuid" NOT NULL,
    "template_key" "text" NOT NULL,
    "category" "text" NOT NULL,
    "name" "text",
    "content" "text" DEFAULT ''::"text" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "section_image_url" "text",
    "folder_id" "uuid",
    "guest_visible" boolean DEFAULT false NOT NULL,
    "guest_phase" "text",
    "subject" "text",
    "default_hash" "text",
    CONSTRAINT "property_template_contents_category_check" CHECK (("category" = ANY (ARRAY['standard'::"text", 'email'::"text", 'custom'::"text", 'message'::"text"]))),
    CONSTRAINT "property_template_contents_guest_phase_check" CHECK ((("guest_phase" IS NULL) OR ("guest_phase" = ANY (ARRAY['before'::"text", 'arrival'::"text", 'stay'::"text", 'checkout'::"text", 'after'::"text", 'always'::"text"]))))
);


ALTER TABLE "public"."property_template_contents" OWNER TO "postgres";


COMMENT ON TABLE "public"."property_template_contents" IS 'Editable HTML content for property standard instructions and email template bodies. Built-in keys use shipped defaults when no row exists.';



COMMENT ON COLUMN "public"."property_template_contents"."category" IS 'Behaviour: standard = guide section, email = automated workflow email, message = host-sent guest message, custom = host-owned template.';



COMMENT ON COLUMN "public"."property_template_contents"."section_image_url" IS 'Optional public image URL for stay-guide section layout (standard templates only).';



COMMENT ON COLUMN "public"."property_template_contents"."folder_id" IS 'Optional folder for custom templates; NULL means the ungrouped Custom section. Always NULL for built-ins.';



COMMENT ON COLUMN "public"."property_template_contents"."guest_visible" IS 'Custom templates only: render this template on the guest trip page and in the stay guide.';



COMMENT ON COLUMN "public"."property_template_contents"."guest_phase" IS 'Custom templates only: which trip phase shows this template. NULL means "always".';



COMMENT ON COLUMN "public"."property_template_contents"."subject" IS 'Host-edited email subject. NULL falls through to the shipped default. GAF and pet subjects ignore this because inbound approval parses them.';



COMMENT ON COLUMN "public"."property_template_contents"."default_hash" IS 'Hash of the shipped default at save time. Differs from the current default means a new default is available.';



CREATE TABLE IF NOT EXISTS "public"."property_template_folders" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "property_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "property_template_folders_name_not_blank" CHECK (("length"("btrim"("name")) > 0))
);


ALTER TABLE "public"."property_template_folders" OWNER TO "postgres";


COMMENT ON TABLE "public"."property_template_folders" IS 'Host-created folders used to group custom property templates in the Templates workbench.';



CREATE TABLE IF NOT EXISTS "public"."public_listing_catalog_version" (
    "family" "text" NOT NULL,
    "version" bigint DEFAULT 0 NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "public_listing_catalog_version_family_check" CHECK (("family" = ANY (ARRAY['property'::"text", 'development'::"text", 'parking'::"text"])))
);


ALTER TABLE "public"."public_listing_catalog_version" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."public_listing_search" (
    "family" "text" NOT NULL,
    "id" "uuid" NOT NULL,
    "slug" "text" NOT NULL,
    "name" "text" NOT NULL,
    "city" "text",
    "place_label" "text" NOT NULL,
    "place_slug" "text" NOT NULL,
    "residence_name" "text",
    "residence_key" "text",
    "residence_slug" "text",
    "location" "text",
    "developer_name" "text",
    "tower" "text",
    "slot_label" "text",
    "type_key" "text",
    "price" double precision DEFAULT 0 NOT NULL,
    "price_max" double precision,
    "bedrooms" double precision,
    "capacity" integer,
    "amenity_ids" "text"[] DEFAULT ARRAY[]::"text"[] NOT NULL,
    "lat" double precision,
    "lng" double precision,
    "rating" double precision,
    "review_count" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone NOT NULL,
    "refreshed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "public_listing_search_family_check" CHECK (("family" = ANY (ARRAY['property'::"text", 'development'::"text", 'parking'::"text"])))
);


ALTER TABLE "public"."public_listing_search" OWNER TO "postgres";


COMMENT ON TABLE "public"."public_listing_search" IS 'Trigger-maintained filter/sort/facet index for ACTIVE public listings. Read only via search_public_* RPCs (service role).';



CREATE TABLE IF NOT EXISTS "public"."public_page_configs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "property_id" "uuid" NOT NULL,
    "page_type" "text" NOT NULL,
    "config" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "public_page_configs_page_type_check" CHECK (("page_type" = ANY (ARRAY['stay_guide'::"text", 'property_landing'::"text", 'property_showcase'::"text"])))
);


ALTER TABLE "public"."public_page_configs" OWNER TO "postgres";


COMMENT ON TABLE "public"."public_page_configs" IS 'Per-property JSON section configs for stay_guide, property_landing, and property_showcase guest surfaces.';



CREATE TABLE IF NOT EXISTS "public"."push_subscriptions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "endpoint" "text" NOT NULL,
    "p256dh" "text" NOT NULL,
    "auth" "text" NOT NULL,
    "user_agent" "text",
    "platform" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "last_seen_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "failure_count" integer DEFAULT 0 NOT NULL,
    "disabled_at" timestamp with time zone
);


ALTER TABLE "public"."push_subscriptions" OWNER TO "postgres";


COMMENT ON TABLE "public"."push_subscriptions" IS 'Web Push endpoints per user/device. Managed by push-subscribe / push-unsubscribe edge functions; consumed by push-fanout.';



CREATE TABLE IF NOT EXISTS "public"."query_cache" (
    "cache_key" "text" NOT NULL,
    "payload" "jsonb" NOT NULL,
    "scope_org_id" "uuid",
    "scope_property_id" "uuid",
    "scope_parking_id" "uuid",
    "computed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expires_at" timestamp with time zone NOT NULL,
    "schema_version" integer DEFAULT 1 NOT NULL
);


ALTER TABLE "public"."query_cache" OWNER TO "postgres";


COMMENT ON TABLE "public"."query_cache" IS 'RLS enabled with no policy (doc 22 Phase 22.1) — edge-function/service-role access only (_shared/queryCache.ts), no direct browser reads.';



CREATE TABLE IF NOT EXISTS "public"."rate_limit_blocks" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "identity" "text" NOT NULL,
    "reason" "text",
    "blocked_by" "uuid",
    "blocked_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expires_at" timestamp with time zone
);


ALTER TABLE "public"."rate_limit_blocks" OWNER TO "postgres";


COMMENT ON TABLE "public"."rate_limit_blocks" IS 'Manual super-admin block list keyed by the same identity string as request_rate_limits (u:<uuid> or ip:<addr>). Checked before the rolling-window count on authenticated wrappers. NULL expires_at = indefinite, cleared explicitly.';



CREATE TABLE IF NOT EXISTS "public"."request_idempotency" (
    "key" "text" NOT NULL,
    "status" integer DEFAULT 0 NOT NULL,
    "body" "text",
    "content_type" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expires_at" timestamp with time zone NOT NULL
);


ALTER TABLE "public"."request_idempotency" OWNER TO "postgres";


COMMENT ON TABLE "public"."request_idempotency" IS 'At-most-once execution for edge handlers replayed by the PWA offline outbox. Rows expire after ~48h.';



CREATE TABLE IF NOT EXISTS "public"."request_rate_limits" (
    "scope" "text" NOT NULL,
    "identity" "text" NOT NULL,
    "window_start" timestamp with time zone NOT NULL,
    "count" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."request_rate_limits" OWNER TO "postgres";


COMMENT ON TABLE "public"."request_rate_limits" IS 'Fixed-window request counters for anti-spam rate limiting. Rows are disposable; swept when older than ~1 day.';



CREATE TABLE IF NOT EXISTS "public"."review_automation_rules" (
    "property_id" "uuid" NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "enabled" boolean DEFAULT false NOT NULL,
    "delay_days" integer DEFAULT 3 NOT NULL,
    "overall_rating" integer DEFAULT 5 NOT NULL,
    "cleanliness_rating" integer DEFAULT 5 NOT NULL,
    "communication_rating" integer DEFAULT 5 NOT NULL,
    "house_rules_rating" integer DEFAULT 5 NOT NULL,
    "would_host_again" boolean DEFAULT true NOT NULL,
    "templates" "text"[] DEFAULT ARRAY[]::"text"[] NOT NULL,
    "skip_on_issue_tags" boolean DEFAULT true NOT NULL,
    "skip_on_open_maintenance" boolean DEFAULT true NOT NULL,
    "skip_on_sd_deduction" boolean DEFAULT true NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    CONSTRAINT "review_automation_rules_cleanliness_rating_check" CHECK ((("cleanliness_rating" >= 1) AND ("cleanliness_rating" <= 5))),
    CONSTRAINT "review_automation_rules_communication_rating_check" CHECK ((("communication_rating" >= 1) AND ("communication_rating" <= 5))),
    CONSTRAINT "review_automation_rules_delay_days_check" CHECK ((("delay_days" >= 1) AND ("delay_days" <= 13))),
    CONSTRAINT "review_automation_rules_house_rules_rating_check" CHECK ((("house_rules_rating" >= 1) AND ("house_rules_rating" <= 5))),
    CONSTRAINT "review_automation_rules_overall_rating_check" CHECK ((("overall_rating" >= 1) AND ("overall_rating" <= 5))),
    CONSTRAINT "review_automation_templates_when_enabled" CHECK (((NOT "enabled") OR ("cardinality"("templates") >= 3)))
);


ALTER TABLE "public"."review_automation_rules" OWNER TO "postgres";


COMMENT ON TABLE "public"."review_automation_rules" IS 'Per-property auto-review of guests after check-out. Plan-gated reviewAutomation (Pro+).';



CREATE TABLE IF NOT EXISTS "public"."review_reports" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "review_kind" "text" NOT NULL,
    "review_id" "uuid" NOT NULL,
    "reporter_user_id" "uuid",
    "reporter_side" "text" NOT NULL,
    "reason" "text" NOT NULL,
    "details" "text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "decided_by" "uuid",
    "decided_at" timestamp with time zone,
    "decision_note" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "review_reports_details_check" CHECK ((("char_length"("details") >= 30) AND ("char_length"("details") <= 2000))),
    CONSTRAINT "review_reports_reason_check" CHECK (("reason" = ANY (ARRAY['not_a_real_stay'::"text", 'incentive_or_extortion'::"text", 'retaliation'::"text", 'discriminatory'::"text", 'harassment_or_threat'::"text", 'private_information'::"text", 'irrelevant'::"text", 'other'::"text"]))),
    CONSTRAINT "review_reports_reporter_side_check" CHECK (("reporter_side" = ANY (ARRAY['host'::"text", 'guest'::"text"]))),
    CONSTRAINT "review_reports_review_kind_check" CHECK (("review_kind" = ANY (ARRAY['guest_review'::"text", 'host_guest_review'::"text"]))),
    CONSTRAINT "review_reports_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'upheld'::"text", 'rejected'::"text"])))
);


ALTER TABLE "public"."review_reports" OWNER TO "postgres";


COMMENT ON TABLE "public"."review_reports" IS 'Report-to-super-admin moderation queue for individual guest_reviews / host_guest_reviews rows. Max 2 open reports per (review, reporter_side) enforced in the edge function.';



CREATE TABLE IF NOT EXISTS "public"."settings_verification_challenges" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "property_id" "uuid",
    "parking_id" "uuid",
    "action" "text" NOT NULL,
    "patch_fingerprint" "text" NOT NULL,
    "code_hash" "text" NOT NULL,
    "requested_by" "uuid" NOT NULL,
    "failed_attempts" integer DEFAULT 0 NOT NULL,
    "expires_at" timestamp with time zone NOT NULL,
    "consumed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "settings_verification_one_listing" CHECK (((("property_id" IS NOT NULL) AND ("parking_id" IS NULL)) OR (("property_id" IS NULL) AND ("parking_id" IS NOT NULL))))
);


ALTER TABLE "public"."settings_verification_challenges" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."social_channel_connections" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "platform" "text" NOT NULL,
    "external_account_id" "text" NOT NULL,
    "display_name" "text",
    "profile_image_url" "text",
    "encrypted_access_token" "text",
    "token_expires_at" timestamp with time zone,
    "meta_page_id" "text",
    "meta_ig_user_id" "text",
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "webhook_subscribed_at" timestamp with time zone,
    "last_sync_at" timestamp with time zone,
    "error_message" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "meta_backfill_phase" "text",
    "meta_backfill_done" boolean DEFAULT false NOT NULL,
    "property_id" "uuid",
    "parking_id" "uuid",
    "webhook_last_verified_at" timestamp with time zone,
    "webhook_verify_attempts" integer DEFAULT 0 NOT NULL,
    "meta_backfill_cursor" "text",
    CONSTRAINT "social_channel_connections_meta_backfill_phase_check" CHECK ((("meta_backfill_phase" IS NULL) OR ("meta_backfill_phase" = ANY (ARRAY['messenger'::"text", 'instagram'::"text"])))),
    CONSTRAINT "social_channel_connections_platform_check" CHECK (("platform" = ANY (ARRAY['facebook'::"text", 'instagram'::"text", 'tiktok'::"text", 'airbnb'::"text", 'web'::"text"]))),
    CONSTRAINT "social_channel_connections_scope_check" CHECK ((NOT (("property_id" IS NOT NULL) AND ("parking_id" IS NOT NULL)))),
    CONSTRAINT "social_channel_connections_status_check" CHECK (("status" = ANY (ARRAY['connected'::"text", 'disconnected'::"text", 'error'::"text", 'pending'::"text"])))
);


ALTER TABLE "public"."social_channel_connections" OWNER TO "postgres";


COMMENT ON TABLE "public"."social_channel_connections" IS 'Org-scoped OAuth connections to social platforms (Meta, future TikTok/Airbnb).';



COMMENT ON COLUMN "public"."social_channel_connections"."meta_backfill_phase" IS 'Active Meta inbox backfill phase; NULL when fully synced.';



COMMENT ON COLUMN "public"."social_channel_connections"."meta_backfill_done" IS 'True when all Messenger/Instagram Graph conversation pages have been synced.';



COMMENT ON COLUMN "public"."social_channel_connections"."property_id" IS 'When set, this Meta connection is a property-level override. NULL = org default (or parking override).';



COMMENT ON COLUMN "public"."social_channel_connections"."parking_id" IS 'When set, this Meta connection is a parking-level override. NULL = org default (or property override).';



COMMENT ON COLUMN "public"."social_channel_connections"."meta_backfill_cursor" IS 'Opaque Graph paging cursor for the Meta conversation import. Never a URL: a Graph paging URL carries the Page access token.';



CREATE TABLE IF NOT EXISTS "public"."social_conversations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "connection_id" "uuid" NOT NULL,
    "platform" "text" NOT NULL,
    "conversation_type" "text" DEFAULT 'dm'::"text" NOT NULL,
    "external_thread_id" "text" NOT NULL,
    "external_participant_id" "text",
    "participant_name" "text",
    "participant_avatar_url" "text",
    "subject_preview" "text",
    "last_message_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "last_inbound_at" timestamp with time zone,
    "unread_count" integer DEFAULT 0 NOT NULL,
    "reply_status" "text" DEFAULT 'none'::"text" NOT NULL,
    "messaging_window_expires_at" timestamp with time zone,
    "linked_post_id" "text",
    "linked_post_url" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "property_id" "uuid",
    "guest_user_id" "uuid",
    "inquiry_check_in" "date",
    "inquiry_check_out" "date",
    "guest_last_read_at" timestamp with time zone,
    "host_last_read_at" timestamp with time zone,
    "guest_unread_count" integer DEFAULT 0 NOT NULL,
    "parking_id" "uuid",
    "ai_handoff_at" timestamp with time zone,
    "ai_handoff_reason" "text",
    "external_updated_at" timestamp with time zone,
    "history_imported_at" timestamp with time zone,
    "history_gap_at" timestamp with time zone,
    "meta_message_count" integer,
    "thread_owner" "text",
    "last_message_direction" "text",
    "profile_refreshed_at" timestamp with time zone,
    "referral" "jsonb",
    "referral_at" timestamp with time zone,
    "booking_id" "uuid",
    CONSTRAINT "social_conversations_platform_check" CHECK (("platform" = ANY (ARRAY['facebook'::"text", 'instagram'::"text", 'tiktok'::"text", 'airbnb'::"text", 'web'::"text"]))),
    CONSTRAINT "social_conversations_reply_status_check" CHECK (("reply_status" = ANY (ARRAY['pending'::"text", 'replied'::"text", 'none'::"text"]))),
    CONSTRAINT "social_conversations_type_check" CHECK (("conversation_type" = ANY (ARRAY['dm'::"text", 'comment'::"text"])))
);

ALTER TABLE ONLY "public"."social_conversations" REPLICA IDENTITY FULL;


ALTER TABLE "public"."social_conversations" OWNER TO "postgres";


COMMENT ON COLUMN "public"."social_conversations"."property_id" IS 'Property scope for platform=web guest chat threads.';



COMMENT ON COLUMN "public"."social_conversations"."guest_user_id" IS 'Authenticated guest user for platform=web threads.';



COMMENT ON COLUMN "public"."social_conversations"."inquiry_check_in" IS 'Guest-selected check-in date when opening web chat from property page.';



COMMENT ON COLUMN "public"."social_conversations"."inquiry_check_out" IS 'Guest-selected check-out date when opening web chat from property page.';



COMMENT ON COLUMN "public"."social_conversations"."guest_last_read_at" IS 'When the guest last opened the thread and marked host messages read.';



COMMENT ON COLUMN "public"."social_conversations"."host_last_read_at" IS 'When an org operator last opened the thread and marked guest messages read.';



COMMENT ON COLUMN "public"."social_conversations"."guest_unread_count" IS 'Unread host/AI outbound messages for the signed-in guest (web chat).';



COMMENT ON COLUMN "public"."social_conversations"."parking_id" IS 'Parking scope for platform=web guest chat threads (future). Meta threads leave this null.';



COMMENT ON COLUMN "public"."social_conversations"."ai_handoff_at" IS 'Set when the AI receptionist asked for the host; cleared when a human replies.';



COMMENT ON COLUMN "public"."social_conversations"."ai_handoff_reason" IS 'Short, sanitized reason the AI gave for the handoff (shown to the host).';



COMMENT ON COLUMN "public"."social_conversations"."external_updated_at" IS 'Meta conversation updated_time. The per-thread watermark reconciliation compares against.';



COMMENT ON COLUMN "public"."social_conversations"."history_gap_at" IS 'Set when Meta returned no message we already had. Meta will not return anything older, so the thread shows a gap divider.';



COMMENT ON COLUMN "public"."social_conversations"."thread_owner" IS 'Which app owns the chat: us, Meta Business AI, or another app. From GET /{page-id}/thread_owner.';



COMMENT ON COLUMN "public"."social_conversations"."profile_refreshed_at" IS 'When the guest name and avatar were last read from Graph. Meta CDN avatar URLs expire.';



COMMENT ON COLUMN "public"."social_conversations"."referral" IS 'Where the guest came from: an ad, an m.me link, or a post. From the Meta referral payload.';



COMMENT ON COLUMN "public"."social_conversations"."booking_id" IS 'Booking this web chat thread is about. NULL for Meta threads and for pre-booking inquiries. Set on web chat start/resume when the guest has an active or upcoming booking for the property.';



CREATE TABLE IF NOT EXISTS "public"."social_inbox_settings" (
    "organization_id" "uuid" NOT NULL,
    "auto_reply_enabled" boolean DEFAULT false NOT NULL,
    "auto_reply_mode" "text" DEFAULT 'draft'::"text" NOT NULL,
    "ai_system_prompt" "text",
    "platform_toggles" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "parking_id" "uuid",
    "mark_seen_on_open" boolean DEFAULT true NOT NULL,
    CONSTRAINT "social_inbox_settings_auto_reply_mode_check" CHECK (("auto_reply_mode" = ANY (ARRAY['draft'::"text", 'send'::"text"])))
);


ALTER TABLE "public"."social_inbox_settings" OWNER TO "postgres";


COMMENT ON COLUMN "public"."social_inbox_settings"."parking_id" IS 'Set for a parking-specific automation settings row; NULL row is the org default (used by property).';



COMMENT ON COLUMN "public"."social_inbox_settings"."mark_seen_on_open" IS 'Mark a Meta chat as seen when a host opens the thread, the way Business Suite does. Off keeps the guest on unread.';



CREATE TABLE IF NOT EXISTS "public"."social_reply_templates" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "body_text" "text" NOT NULL,
    "platform" "text",
    "conversation_type" "text" DEFAULT 'all'::"text" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "parking_id" "uuid",
    CONSTRAINT "social_reply_templates_platform_check" CHECK ((("platform" IS NULL) OR ("platform" = ANY (ARRAY['facebook'::"text", 'instagram'::"text", 'tiktok'::"text", 'airbnb'::"text", 'web'::"text"])))),
    CONSTRAINT "social_reply_templates_type_check" CHECK (("conversation_type" = ANY (ARRAY['dm'::"text", 'comment'::"text", 'all'::"text"])))
);


ALTER TABLE "public"."social_reply_templates" OWNER TO "postgres";


COMMENT ON COLUMN "public"."social_reply_templates"."parking_id" IS 'Set for parking-scoped quick replies; NULL rows are org-wide (used by property).';



CREATE TABLE IF NOT EXISTS "public"."super_admin_audit_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "actor_user_id" "uuid",
    "actor_email" "text" NOT NULL,
    "action" "text" NOT NULL,
    "target_type" "text",
    "target_id" "text",
    "summary" "text" NOT NULL,
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."super_admin_audit_events" OWNER TO "postgres";


COMMENT ON TABLE "public"."super_admin_audit_events" IS 'Append-only super-admin action log. Human-readable `summary`; structured before/after in `metadata`.';



CREATE TABLE IF NOT EXISTS "public"."super_admin_verification_challenges" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "requested_by" "uuid" NOT NULL,
    "requested_email" "text" NOT NULL,
    "action" "text" DEFAULT 'super_admin_step_up'::"text" NOT NULL,
    "code_hash" "text" NOT NULL,
    "failed_attempts" integer DEFAULT 0 NOT NULL,
    "expires_at" timestamp with time zone NOT NULL,
    "consumed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."super_admin_verification_challenges" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."superhost_assessment_runs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "assessment_key" "text" NOT NULL,
    "assessed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "earned" boolean NOT NULL,
    "criteria" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "previous_earned" boolean,
    "trigger" "text" DEFAULT 'cron'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "superhost_assessment_runs_trigger_check" CHECK (("trigger" = ANY (ARRAY['cron'::"text", 'manual'::"text"])))
);


ALTER TABLE "public"."superhost_assessment_runs" OWNER TO "postgres";


COMMENT ON TABLE "public"."superhost_assessment_runs" IS 'Quarterly Superhost assessment outcomes (e.g. assessment_key 2026-Q3). One row per org per quarter.';



CREATE TABLE IF NOT EXISTS "public"."support_ticket_messages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "ticket_id" "uuid" NOT NULL,
    "sender_type" "text" NOT NULL,
    "sender_user_id" "uuid",
    "sender_name" "text" NOT NULL,
    "body" "text" NOT NULL,
    "attachments" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "support_ticket_messages_sender_type_check" CHECK (("sender_type" = ANY (ARRAY['host'::"text", 'guest'::"text", 'admin'::"text"])))
);


ALTER TABLE "public"."support_ticket_messages" OWNER TO "postgres";


COMMENT ON TABLE "public"."support_ticket_messages" IS 'Ticket reply thread. First row is the initial submission (sender_type host or guest). attachments: [{ name, mimeType, size, path }] in private support-ticket-attachments bucket.';



CREATE TABLE IF NOT EXISTS "public"."support_tickets" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid",
    "property_id" "uuid",
    "parking_id" "uuid",
    "submitted_by_user_id" "uuid" NOT NULL,
    "submitted_by_name" "text" NOT NULL,
    "submitted_by_email" "text" NOT NULL,
    "category" "text" NOT NULL,
    "subject" "text" NOT NULL,
    "status" "text" DEFAULT 'open'::"text" NOT NULL,
    "priority" "text",
    "category_fields" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "channel" "text" DEFAULT 'host'::"text" NOT NULL,
    CONSTRAINT "support_tickets_category_check" CHECK (("category" = ANY (ARRAY['bug_report'::"text", 'feature_suggestion'::"text", 'general_inquiry'::"text", 'business_inquiry'::"text"]))),
    CONSTRAINT "support_tickets_channel_check" CHECK (("channel" = ANY (ARRAY['host'::"text", 'guest'::"text"]))),
    CONSTRAINT "support_tickets_channel_org_check" CHECK (((("channel" = 'host'::"text") AND ("organization_id" IS NOT NULL)) OR (("channel" = 'guest'::"text") AND ("organization_id" IS NULL) AND ("property_id" IS NULL) AND ("parking_id" IS NULL)))),
    CONSTRAINT "support_tickets_priority_check" CHECK ((("priority" IS NULL) OR ("priority" = ANY (ARRAY['low'::"text", 'medium'::"text", 'high'::"text"])))),
    CONSTRAINT "support_tickets_status_check" CHECK (("status" = ANY (ARRAY['open'::"text", 'in_progress'::"text", 'resolved'::"text", 'closed'::"text"])))
);


ALTER TABLE "public"."support_tickets" OWNER TO "postgres";


COMMENT ON TABLE "public"."support_tickets" IS 'Support tickets from hosts (org-scoped) or explore guests (channel=guest, no org). category_fields holds per-category dynamic fields.';



COMMENT ON COLUMN "public"."support_tickets"."channel" IS 'host = org/property/parking Help & Support; guest = explore Contact /account/tickets (organization_id null).';



CREATE TABLE IF NOT EXISTS "public"."system_health_probe_results" (
    "probe_id" "text" NOT NULL,
    "status" "text" NOT NULL,
    "detail" "text",
    "latency_ms" integer,
    "meta" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "checked_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "system_health_probe_results_status_check" CHECK (("status" = ANY (ARRAY['ok'::"text", 'warn'::"text", 'error'::"text", 'off'::"text", 'unknown'::"text"])))
);


ALTER TABLE "public"."system_health_probe_results" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."system_job_heartbeats" (
    "job_name" "text" NOT NULL,
    "last_started_at" timestamp with time zone,
    "last_finished_at" timestamp with time zone,
    "last_success_at" timestamp with time zone,
    "last_failure_at" timestamp with time zone,
    "last_status" "text",
    "last_error" "text",
    "last_duration_ms" integer,
    "consecutive_failures" integer DEFAULT 0 NOT NULL,
    "total_runs" bigint DEFAULT 0 NOT NULL,
    "total_failures" bigint DEFAULT 0 NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "system_job_heartbeats_last_status_check" CHECK (("last_status" = ANY (ARRAY['ok'::"text", 'error'::"text"])))
);


ALTER TABLE "public"."system_job_heartbeats" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."telegram_admin_notification_log" (
    "id" bigint NOT NULL,
    "booking_id" "uuid" NOT NULL,
    "notification_type" "text" NOT NULL,
    "hour_bucket" "text" NOT NULL,
    "sent_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "telegram_admin_notification_log_notification_type_check" CHECK (("notification_type" = ANY (ARRAY['new_booking'::"text", 'pending_docs'::"text", 'balance_receipt'::"text", 'balance_receipt_uploaded'::"text", 'sd_refund_pending'::"text"])))
);


ALTER TABLE "public"."telegram_admin_notification_log" OWNER TO "postgres";


COMMENT ON TABLE "public"."telegram_admin_notification_log" IS 'Idempotency log for hourly admin Telegram alerts (Manila hour bucket).';



COMMENT ON COLUMN "public"."telegram_admin_notification_log"."hour_bucket" IS 'Manila hour bucket for hourly alerts (e.g. 2026-06-21T15). For balance_receipt_uploaded, storage path / receipt URL suffix.';



CREATE SEQUENCE IF NOT EXISTS "public"."telegram_admin_notification_log_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."telegram_admin_notification_log_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."telegram_admin_notification_log_id_seq" OWNED BY "public"."telegram_admin_notification_log"."id";



CREATE SEQUENCE IF NOT EXISTS "public"."telegram_admin_settings_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."telegram_admin_settings_id_seq" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."telegram_admin_settings" (
    "id" integer DEFAULT "nextval"('"public"."telegram_admin_settings_id_seq"'::"regclass") NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "enabled" boolean DEFAULT false NOT NULL,
    "notify_on_new_booking" boolean DEFAULT true NOT NULL,
    "notify_on_sd_form_submitted" boolean DEFAULT true NOT NULL,
    "notify_pending_docs_hourly" boolean DEFAULT true NOT NULL,
    "notify_balance_receipt_hourly" boolean DEFAULT true NOT NULL,
    "notify_sd_refund_pending_hourly" boolean DEFAULT true NOT NULL,
    "new_booking_template" "text" NOT NULL,
    "pending_docs_template" "text" NOT NULL,
    "balance_receipt_template" "text" NOT NULL,
    "sd_form_submitted_template" "text" NOT NULL,
    "sd_refund_pending_template" "text" NOT NULL,
    "notify_on_balance_receipt_uploaded" boolean DEFAULT true NOT NULL,
    "balance_receipt_uploaded_template" "text" DEFAULT '💳 Balance Receipt Uploaded

Guest: {{primary_guest_name}}
Balance due: {{total_guest_balance}}

Balance receipt AI
Verdict: {{balance_receipt_ai_verdict}}
{{balance_receipt_ai_summary}}

{{booking_link}}'::"text" NOT NULL,
    "bot_token_encrypted" "text",
    "chat_id_encrypted" "text",
    "property_id" "uuid",
    "parking_id" "uuid",
    CONSTRAINT "telegram_admin_settings_asset_scope_check" CHECK ((((("property_id" IS NOT NULL))::integer + (("parking_id" IS NOT NULL))::integer) = 1))
);


ALTER TABLE "public"."telegram_admin_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."telegram_admin_settings" IS 'Single-row admin ops notification config. Event + hourly Telegram alerts for booking workflow.';



COMMENT ON COLUMN "public"."telegram_admin_settings"."notify_on_balance_receipt_uploaded" IS 'Instant alert when admin uploads a guest balance payment receipt.';



COMMENT ON COLUMN "public"."telegram_admin_settings"."balance_receipt_uploaded_template" IS 'Template for instant balance receipt upload alerts (includes AI verdict placeholders).';



CREATE SEQUENCE IF NOT EXISTS "public"."telegram_chat_settings_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."telegram_chat_settings_id_seq" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."telegram_chat_settings" (
    "id" integer DEFAULT "nextval"('"public"."telegram_chat_settings_id_seq"'::"regclass") NOT NULL,
    "property_id" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "enabled" boolean DEFAULT false NOT NULL,
    "notify_on_new_message" boolean DEFAULT true NOT NULL,
    "new_message_template" "text" NOT NULL,
    "bot_token_encrypted" "text",
    "chat_id_encrypted" "text",
    "parking_id" "uuid",
    CONSTRAINT "telegram_chat_settings_asset_scope_check" CHECK ((((("property_id" IS NOT NULL))::integer + (("parking_id" IS NOT NULL))::integer) = 1))
);


ALTER TABLE "public"."telegram_chat_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."telegram_chat_settings" IS 'Per-property Telegram alerts for inbound guest web chat messages.';



COMMENT ON COLUMN "public"."telegram_chat_settings"."notify_on_new_message" IS 'When true (and enabled), send Telegram on every inbound guest web chat message.';



COMMENT ON COLUMN "public"."telegram_chat_settings"."new_message_template" IS 'Telegram message body for each inbound guest chat message. Placeholders: guest_name, property_name, chat_source, chat_content, attachment_summary, attachment_line, conversation_link, check_in_date, check_out_date, sent_at.';



COMMENT ON COLUMN "public"."telegram_chat_settings"."bot_token_encrypted" IS 'AES-256-GCM encrypted Telegram bot token (property-scoped).';



COMMENT ON COLUMN "public"."telegram_chat_settings"."chat_id_encrypted" IS 'AES-256-GCM encrypted Telegram chat id (property-scoped).';



COMMENT ON COLUMN "public"."telegram_chat_settings"."parking_id" IS 'Parking-scoped guest chat Telegram alerts. Mutually exclusive with property_id.';



CREATE TABLE IF NOT EXISTS "public"."telegram_delivery_control" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "property_id" "uuid",
    "parking_id" "uuid",
    "enabled" boolean DEFAULT true NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    CONSTRAINT "telegram_delivery_control_scope_check" CHECK (((("property_id" IS NOT NULL) AND ("parking_id" IS NULL)) OR (("property_id" IS NULL) AND ("parking_id" IS NOT NULL))))
);


ALTER TABLE "public"."telegram_delivery_control" OWNER TO "postgres";


COMMENT ON TABLE "public"."telegram_delivery_control" IS 'Master Telegram kill switch per property/parking. No row = delivery enabled.';



CREATE SEQUENCE IF NOT EXISTS "public"."telegram_finance_settings_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."telegram_finance_settings_id_seq" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."telegram_finance_settings" (
    "id" integer DEFAULT "nextval"('"public"."telegram_finance_settings_id_seq"'::"regclass") NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "enabled" boolean DEFAULT false NOT NULL,
    "default_reminder_template" "text" NOT NULL,
    "daily_check_time_manila" "jsonb" DEFAULT '{"hour": 9, "minute": 0}'::"jsonb" NOT NULL,
    "bot_token_encrypted" "text",
    "chat_id_encrypted" "text",
    "property_id" "uuid",
    "notify_on_default_reminder" boolean DEFAULT true NOT NULL,
    "parking_id" "uuid",
    CONSTRAINT "telegram_finance_settings_asset_scope_check" CHECK ((((("property_id" IS NOT NULL))::integer + (("parking_id" IS NOT NULL))::integer) = 1))
);


ALTER TABLE "public"."telegram_finance_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."telegram_finance_settings" IS 'Single-row finance Telegram reminder config. Due-date alerts for finance_line_items.';



COMMENT ON COLUMN "public"."telegram_finance_settings"."notify_on_default_reminder" IS 'When true, finance cron sends default_reminder_template for eligible line items.';



CREATE SEQUENCE IF NOT EXISTS "public"."telegram_maintenance_settings_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."telegram_maintenance_settings_id_seq" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."telegram_maintenance_settings" (
    "id" integer DEFAULT "nextval"('"public"."telegram_maintenance_settings_id_seq"'::"regclass") NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "enabled" boolean DEFAULT false NOT NULL,
    "default_reminder_template" "text" NOT NULL,
    "daily_check_time_manila" "jsonb" DEFAULT '{"hour": 9, "minute": 0}'::"jsonb" NOT NULL,
    "bot_token_encrypted" "text",
    "chat_id_encrypted" "text",
    "property_id" "uuid",
    "notify_on_default_reminder" boolean DEFAULT true NOT NULL,
    "parking_id" "uuid",
    CONSTRAINT "telegram_maintenance_settings_asset_scope_check" CHECK ((((("property_id" IS NOT NULL))::integer + (("parking_id" IS NOT NULL))::integer) = 1))
);


ALTER TABLE "public"."telegram_maintenance_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."telegram_maintenance_settings" IS 'Single-row maintenance Telegram reminder config for maintenance_items.';



COMMENT ON COLUMN "public"."telegram_maintenance_settings"."notify_on_default_reminder" IS 'When true, maintenance cron sends default_reminder_template for eligible items.';



CREATE SEQUENCE IF NOT EXISTS "public"."telegram_marketing_settings_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."telegram_marketing_settings_id_seq" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."telegram_marketing_settings" (
    "id" integer DEFAULT "nextval"('"public"."telegram_marketing_settings_id_seq"'::"regclass") NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "enabled" boolean DEFAULT false NOT NULL,
    "notify_on_new_booking" boolean DEFAULT true NOT NULL,
    "notify_on_cancellation" boolean DEFAULT true NOT NULL,
    "urgency_days_threshold" integer DEFAULT 5 NOT NULL,
    "new_booking_dates_limit" integer DEFAULT 8 NOT NULL,
    "daily_default_template" "text" NOT NULL,
    "daily_urgency_template" "text" NOT NULL,
    "new_booking_template" "text" NOT NULL,
    "cancellation_template" "text" NOT NULL,
    "daily_reminder_times_manila" "jsonb" DEFAULT '[{"hour": 10, "minute": 0}, {"hour": 15, "minute": 0}, {"hour": 21, "minute": 0}]'::"jsonb" NOT NULL,
    "bot_token_encrypted" "text",
    "chat_id_encrypted" "text",
    "property_id" "uuid",
    "notify_on_daily_default" boolean DEFAULT true NOT NULL,
    "notify_on_daily_urgency" boolean DEFAULT true NOT NULL,
    "parking_id" "uuid",
    CONSTRAINT "telegram_marketing_settings_asset_scope_check" CHECK ((((("property_id" IS NOT NULL))::integer + (("parking_id" IS NOT NULL))::integer) = 1)),
    CONSTRAINT "telegram_marketing_settings_new_booking_dates_limit_check" CHECK ((("new_booking_dates_limit" >= 1) AND ("new_booking_dates_limit" <= 31))),
    CONSTRAINT "telegram_marketing_settings_urgency_days_threshold_check" CHECK ((("urgency_days_threshold" >= 1) AND ("urgency_days_threshold" <= 30)))
);


ALTER TABLE "public"."telegram_marketing_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."telegram_marketing_settings" IS 'Single-row marketing copy for Telegram. Placeholders: {{available_dates}}, {{month_name}}, {{dates_list}}, {{cancellation_dates}}, {{urgency_text}}.';



COMMENT ON COLUMN "public"."telegram_marketing_settings"."daily_reminder_times_manila" IS 'Array of objects {"hour":0-23,"minute":0-59} Manila local — synced to pg_cron as separate daily jobs telegram-marketing-daily-slot-* (UTC minute hour * * *).';



COMMENT ON COLUMN "public"."telegram_marketing_settings"."bot_token_encrypted" IS 'AES-256-GCM encrypted Telegram bot token (property-scoped). Env TELEGRAM_BOT_TOKEN fallback.';



COMMENT ON COLUMN "public"."telegram_marketing_settings"."chat_id_encrypted" IS 'AES-256-GCM encrypted Telegram chat id (property-scoped). Env TELEGRAM_CHAT_ID fallback.';



COMMENT ON COLUMN "public"."telegram_marketing_settings"."notify_on_daily_default" IS 'When true, daily cron sends daily_default_template at configured Manila times.';



COMMENT ON COLUMN "public"."telegram_marketing_settings"."notify_on_daily_urgency" IS 'When true, daily cron also sends daily_urgency_template when calendar is within urgency_days_threshold.';



COMMENT ON COLUMN "public"."telegram_marketing_settings"."parking_id" IS 'Parking-scoped Telegram marketing settings. Mutually exclusive with property_id.';



CREATE TABLE IF NOT EXISTS "public"."telegram_message_log" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "property_id" "uuid",
    "parking_id" "uuid",
    "module" "text" NOT NULL,
    "message_text" "text" NOT NULL,
    "status" "text" DEFAULT 'sent'::"text" NOT NULL,
    "error_message" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "telegram_message_log_scope_check" CHECK ((("property_id" IS NOT NULL) OR ("parking_id" IS NOT NULL))),
    CONSTRAINT "telegram_message_log_status_check" CHECK (("status" = ANY (ARRAY['sent'::"text", 'failed'::"text"])))
);


ALTER TABLE "public"."telegram_message_log" OWNER TO "postgres";


COMMENT ON TABLE "public"."telegram_message_log" IS 'Read-only archive of Telegram sends. 15-day read window; pruned by telegram_message_log_prune().';



CREATE TABLE IF NOT EXISTS "public"."telegram_parking_settings" (
    "parking_id" "uuid" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "enabled" boolean DEFAULT false NOT NULL,
    "bot_token_encrypted" "text",
    "chat_id_encrypted" "text",
    "reservation_request_template" "text" DEFAULT 'New parking reservation request for {{slot_label}}.'::"text" NOT NULL,
    "check_in_reminder_template" "text" DEFAULT 'Parking check-in reminder: {{slot_label}} on {{check_in_date}}.'::"text" NOT NULL,
    "payment_received_template" "text" DEFAULT 'Payment received for parking {{slot_label}}.'::"text" NOT NULL,
    "notify_on_reservation_request" boolean DEFAULT true NOT NULL,
    "notify_on_check_in_reminder" boolean DEFAULT true NOT NULL,
    "notify_on_payment_received" boolean DEFAULT true NOT NULL,
    "request_cancelled_template" "text" DEFAULT 'Guest cancelled parking {{slot_label}} for {{check_in_date}}.'::"text" NOT NULL,
    "payment_expired_template" "text" DEFAULT 'Payment window expired for parking {{slot_label}}. The request is searching again.'::"text" NOT NULL,
    "endorsement_failed_template" "text" DEFAULT 'Endorsement failed for {{slot_label}} at {{residence_name}}. Add the PMO email and resend.'::"text" NOT NULL,
    "notify_on_request_cancelled" boolean DEFAULT true NOT NULL,
    "notify_on_payment_expired" boolean DEFAULT true NOT NULL,
    "notify_on_endorsement_failed" boolean DEFAULT true NOT NULL
);


ALTER TABLE "public"."telegram_parking_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."telegram_parking_settings" IS 'Per-parking Telegram bot credentials and notification message templates.';



COMMENT ON COLUMN "public"."telegram_parking_settings"."request_cancelled_template" IS 'Telegram alert when a guest cancels a parking request or an unpaid claim.';



COMMENT ON COLUMN "public"."telegram_parking_settings"."payment_expired_template" IS 'Telegram alert when a guest payment window lapses and the request resumes searching.';



COMMENT ON COLUMN "public"."telegram_parking_settings"."endorsement_failed_template" IS 'Telegram alert when the PMO endorsement email fails and the host must add the PMO email.';



CREATE TABLE IF NOT EXISTS "public"."telegram_staff_notification_log" (
    "id" bigint NOT NULL,
    "booking_id" "uuid" NOT NULL,
    "notification_type" "text" NOT NULL,
    "sent_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "telegram_staff_notification_log_notification_type_check" CHECK (("notification_type" = 'same_day_checkin'::"text"))
);


ALTER TABLE "public"."telegram_staff_notification_log" OWNER TO "postgres";


COMMENT ON TABLE "public"."telegram_staff_notification_log" IS 'One-time idempotency log for instant staff Telegram alerts.';



CREATE SEQUENCE IF NOT EXISTS "public"."telegram_staff_notification_log_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."telegram_staff_notification_log_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."telegram_staff_notification_log_id_seq" OWNED BY "public"."telegram_staff_notification_log"."id";



CREATE SEQUENCE IF NOT EXISTS "public"."telegram_staff_settings_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."telegram_staff_settings_id_seq" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."telegram_staff_settings" (
    "id" integer DEFAULT "nextval"('"public"."telegram_staff_settings_id_seq"'::"regclass") NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "enabled" boolean DEFAULT false NOT NULL,
    "daily_summary_template" "text" NOT NULL,
    "daily_summary_time_manila" "jsonb" DEFAULT '{"hour": 8, "minute": 0}'::"jsonb" NOT NULL,
    "bot_token_encrypted" "text",
    "chat_id_encrypted" "text",
    "property_id" "uuid",
    "notify_on_same_day_checkin" boolean DEFAULT true NOT NULL,
    "same_day_checkin_template" "text" DEFAULT '🚨 Same-Day Check-In Alert

Guest: {{primary_guest_name}}
Phone: {{guest_phone}}

Check-in: {{check_in_date}} at {{check_in_time}}
Check-out: {{check_out_date}} at {{check_out_time}}
{{nights}} night/s · {{pax}} pax

Has decor: {{decor_status}}
Has pets: {{pet_status}}
Special requests: {{special_requests}}
Balance due: {{total_guest_balance}}'::"text" NOT NULL,
    "daily_summary_no_bookings_template" "text" DEFAULT '📋 No bookings for today.

Kindly do a general cleaning, especially the following items:

* Clean the aircon filter
* Clean the tower fan
* Clean behind the sofa
* Clean the exhaust fan
* Remove dust and cobwebs from the ceiling
* Clean the balcony (including underneath the grass)
* Clean the bathroom tiles & shower head
* Clean the walls and cabinets

Next Bookings
{{next_bookings}}'::"text" NOT NULL,
    "notify_on_daily_summary" boolean DEFAULT true NOT NULL,
    "notify_on_daily_summary_no_bookings" boolean DEFAULT true NOT NULL,
    "parking_id" "uuid",
    CONSTRAINT "telegram_staff_settings_asset_scope_check" CHECK ((((("property_id" IS NOT NULL))::integer + (("parking_id" IS NOT NULL))::integer) = 1))
);


ALTER TABLE "public"."telegram_staff_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."telegram_staff_settings" IS 'Single-row staff notification config. Daily booking summary sent to staff/cleaner Telegram group.';



COMMENT ON COLUMN "public"."telegram_staff_settings"."notify_on_daily_summary" IS 'When true, daily cron sends daily_summary_template when there are check-ins today.';



COMMENT ON COLUMN "public"."telegram_staff_settings"."notify_on_daily_summary_no_bookings" IS 'When true, daily cron sends daily_summary_no_bookings_template when there are no check-ins today.';



CREATE TABLE IF NOT EXISTS "public"."user_ui_preferences" (
    "user_id" "uuid" NOT NULL,
    "dashboard_mode" "text" DEFAULT 'advanced'::"text" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "user_ui_preferences_dashboard_mode_check" CHECK (("dashboard_mode" = ANY (ARRAY['advanced'::"text", 'ai'::"text"])))
);


ALTER TABLE "public"."user_ui_preferences" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."voice_receptionist_start_attempts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "property_id" "uuid" NOT NULL,
    "guest_user_id" "uuid" NOT NULL,
    "outcome" "text" NOT NULL,
    "failure_code" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "reservation_latency_ms" integer,
    "mint_latency_ms" integer,
    CONSTRAINT "voice_receptionist_start_attempts_mint_latency_check" CHECK ((("mint_latency_ms" IS NULL) OR ("mint_latency_ms" >= 0))),
    CONSTRAINT "voice_receptionist_start_attempts_outcome_check" CHECK (("outcome" = ANY (ARRAY['started'::"text", 'provider_failed'::"text", 'cap_denied'::"text", 'gate_denied'::"text"]))),
    CONSTRAINT "voice_receptionist_start_attempts_reservation_latency_check" CHECK ((("reservation_latency_ms" IS NULL) OR ("reservation_latency_ms" >= 0)))
);


ALTER TABLE "public"."voice_receptionist_start_attempts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."voice_receptionist_tool_metrics" (
    "id" bigint NOT NULL,
    "session_id" "uuid" NOT NULL,
    "tool_name" "text" NOT NULL,
    "duration_ms" integer NOT NULL,
    "outcome" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "voice_receptionist_tool_metrics_duration_ms_check" CHECK ((("duration_ms" >= 0) AND ("duration_ms" <= 600000))),
    CONSTRAINT "voice_receptionist_tool_metrics_outcome_check" CHECK (("outcome" = ANY (ARRAY['success'::"text", 'failed'::"text"])))
);


ALTER TABLE "public"."voice_receptionist_tool_metrics" OWNER TO "postgres";


ALTER TABLE "public"."voice_receptionist_tool_metrics" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."voice_receptionist_tool_metrics_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."voice_receptionist_transcript_turns" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "session_id" "uuid" NOT NULL,
    "sequence" integer NOT NULL,
    "role" "text" NOT NULL,
    "text" "text" NOT NULL,
    "occurred_at" timestamp with time zone,
    "source" "text" DEFAULT 'client_reported'::"text" NOT NULL,
    "trust" "text" DEFAULT 'unverified'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "voice_receptionist_transcript_turns_role_check" CHECK (("role" = ANY (ARRAY['guest'::"text", 'assistant'::"text"]))),
    CONSTRAINT "voice_receptionist_transcript_turns_sequence_check" CHECK ((("sequence" >= 0) AND ("sequence" < 200))),
    CONSTRAINT "voice_receptionist_transcript_turns_source_check" CHECK (("source" = 'client_reported'::"text")),
    CONSTRAINT "voice_receptionist_transcript_turns_text_check" CHECK ((("char_length"("text") >= 1) AND ("char_length"("text") <= 2000))),
    CONSTRAINT "voice_receptionist_transcript_turns_trust_check" CHECK (("trust" = 'unverified'::"text"))
);


ALTER TABLE "public"."voice_receptionist_transcript_turns" OWNER TO "postgres";


COMMENT ON TABLE "public"."voice_receptionist_transcript_turns" IS 'Bounded, unverified client evidence. Never authoritative outbound assistant messages.';



ALTER TABLE ONLY "public"."org_settings" ALTER COLUMN "id" SET DEFAULT "nextval"('"public"."org_settings_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."parking_pricing_date_overrides" ALTER COLUMN "id" SET DEFAULT "nextval"('"public"."parking_pricing_date_overrides_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."property_pricing_date_overrides" ALTER COLUMN "id" SET DEFAULT "nextval"('"public"."property_pricing_date_overrides_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."telegram_admin_notification_log" ALTER COLUMN "id" SET DEFAULT "nextval"('"public"."telegram_admin_notification_log_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."telegram_staff_notification_log" ALTER COLUMN "id" SET DEFAULT "nextval"('"public"."telegram_staff_notification_log_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."activity_log"
    ADD CONSTRAINT "activity_log_pkey" PRIMARY KEY ("id", "created_at");



ALTER TABLE ONLY "public"."ai_assistant_eval_runs"
    ADD CONSTRAINT "ai_assistant_eval_runs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_dashboard_assistant_action_audit"
    ADD CONSTRAINT "ai_dashboard_assistant_action_audit_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_dashboard_assistant_action_plans"
    ADD CONSTRAINT "ai_dashboard_assistant_action_plans_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_dashboard_assistant_conversations"
    ADD CONSTRAINT "ai_dashboard_assistant_conversations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_dashboard_assistant_feedback"
    ADD CONSTRAINT "ai_dashboard_assistant_feedback_one_per_user" UNIQUE ("message_id", "user_id");



ALTER TABLE ONLY "public"."ai_dashboard_assistant_feedback"
    ADD CONSTRAINT "ai_dashboard_assistant_feedback_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_dashboard_assistant_global_settings"
    ADD CONSTRAINT "ai_dashboard_assistant_global_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_dashboard_assistant_knowledge_base"
    ADD CONSTRAINT "ai_dashboard_assistant_knowledge__route_guide_path_question_key" UNIQUE ("route_guide_path", "question");



ALTER TABLE ONLY "public"."ai_dashboard_assistant_knowledge_base"
    ADD CONSTRAINT "ai_dashboard_assistant_knowledge_base_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_dashboard_assistant_messages"
    ADD CONSTRAINT "ai_dashboard_assistant_messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_dashboard_assistant_org_settings"
    ADD CONSTRAINT "ai_dashboard_assistant_org_settings_organization_id_key" UNIQUE ("organization_id");



ALTER TABLE ONLY "public"."ai_dashboard_assistant_org_settings"
    ADD CONSTRAINT "ai_dashboard_assistant_org_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_dashboard_assistant_pending_actions"
    ADD CONSTRAINT "ai_dashboard_assistant_pending_actions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_dashboard_assistant_usage_daily"
    ADD CONSTRAINT "ai_dashboard_assistant_usage_dai_organization_id_usage_date_key" UNIQUE ("organization_id", "usage_date");



ALTER TABLE ONLY "public"."ai_dashboard_assistant_usage_daily"
    ADD CONSTRAINT "ai_dashboard_assistant_usage_daily_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_limit_assignments"
    ADD CONSTRAINT "ai_limit_assignments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_limit_assignments"
    ADD CONSTRAINT "ai_limit_assignments_unique_scope" UNIQUE ("scope", "scope_id");



ALTER TABLE ONLY "public"."ai_limit_profiles"
    ADD CONSTRAINT "ai_limit_profiles_code_key" UNIQUE ("code");



ALTER TABLE ONLY "public"."ai_limit_profiles"
    ADD CONSTRAINT "ai_limit_profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_platform_global_settings"
    ADD CONSTRAINT "ai_platform_global_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_platform_org_credit_ledger"
    ADD CONSTRAINT "ai_platform_org_credit_ledger_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_platform_org_credit_wallet"
    ADD CONSTRAINT "ai_platform_org_credit_wallet_pkey" PRIMARY KEY ("organization_id");



ALTER TABLE ONLY "public"."ai_platform_org_settings"
    ADD CONSTRAINT "ai_platform_org_settings_pkey" PRIMARY KEY ("organization_id");



ALTER TABLE ONLY "public"."ai_platform_property_settings"
    ADD CONSTRAINT "ai_platform_property_settings_pkey" PRIMARY KEY ("property_id");



ALTER TABLE ONLY "public"."ai_platform_property_usage_daily"
    ADD CONSTRAINT "ai_platform_property_usage_daily_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_platform_property_usage_daily"
    ADD CONSTRAINT "ai_platform_property_usage_daily_property_id_usage_date_key" UNIQUE ("property_id", "usage_date");



ALTER TABLE ONLY "public"."ai_platform_response_cache"
    ADD CONSTRAINT "ai_platform_response_cache_feature_fingerprint_key" UNIQUE ("feature", "fingerprint");



ALTER TABLE ONLY "public"."ai_platform_response_cache"
    ADD CONSTRAINT "ai_platform_response_cache_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_platform_usage_daily"
    ADD CONSTRAINT "ai_platform_usage_daily_organization_id_usage_date_key" UNIQUE ("organization_id", "usage_date");



ALTER TABLE ONLY "public"."ai_platform_usage_daily"
    ADD CONSTRAINT "ai_platform_usage_daily_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_platform_usage_events"
    ADD CONSTRAINT "ai_platform_usage_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ai_voice_receptionist_org_settings"
    ADD CONSTRAINT "ai_voice_receptionist_org_settings_pkey" PRIMARY KEY ("organization_id");



ALTER TABLE ONLY "public"."app_settings"
    ADD CONSTRAINT "app_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."booking_ai_reviews"
    ADD CONSTRAINT "booking_ai_reviews_booking_id_key" UNIQUE ("booking_id");



ALTER TABLE ONLY "public"."booking_ai_reviews"
    ADD CONSTRAINT "booking_ai_reviews_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."booking_cancellation_requests"
    ADD CONSTRAINT "booking_cancellation_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."booking_refunds"
    ADD CONSTRAINT "booking_refunds_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."booking_review_windows"
    ADD CONSTRAINT "booking_review_windows_pkey" PRIMARY KEY ("booking_id");



ALTER TABLE ONLY "public"."calendar_export_reads"
    ADD CONSTRAINT "calendar_export_reads_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."calendar_export_reads"
    ADD CONSTRAINT "calendar_export_reads_property_id_channel_ranges_hash_key" UNIQUE ("property_id", "channel", "ranges_hash");



ALTER TABLE ONLY "public"."calendar_sync_events"
    ADD CONSTRAINT "calendar_sync_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."calendar_sync_runs"
    ADD CONSTRAINT "calendar_sync_runs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."custom_pages"
    ADD CONSTRAINT "custom_pages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."custom_pages"
    ADD CONSTRAINT "custom_pages_property_page_type_unique" UNIQUE ("property_id", "page_type");



ALTER TABLE ONLY "public"."developments"
    ADD CONSTRAINT "developments_name_key" UNIQUE ("name");



ALTER TABLE ONLY "public"."developments"
    ADD CONSTRAINT "developments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."developments"
    ADD CONSTRAINT "developments_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."email_suppressions"
    ADD CONSTRAINT "email_suppressions_pkey" PRIMARY KEY ("email");



ALTER TABLE ONLY "public"."feature_availability_overrides"
    ADD CONSTRAINT "feature_availability_overrides_pkey" PRIMARY KEY ("feature_key");



ALTER TABLE ONLY "public"."finance_line_items"
    ADD CONSTRAINT "finance_line_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."finance_telegram_reminder_log"
    ADD CONSTRAINT "finance_telegram_reminder_log_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."guest_chat_ai_feedback"
    ADD CONSTRAINT "guest_chat_ai_feedback_one_per_user" UNIQUE ("message_id", "user_id");



ALTER TABLE ONLY "public"."guest_chat_ai_feedback"
    ADD CONSTRAINT "guest_chat_ai_feedback_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."guest_profiles"
    ADD CONSTRAINT "guest_profiles_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."guest_requests"
    ADD CONSTRAINT "guest_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."guest_reviews"
    ADD CONSTRAINT "guest_reviews_booking_unique" UNIQUE ("booking_id");



ALTER TABLE ONLY "public"."guest_reviews"
    ADD CONSTRAINT "guest_reviews_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."guest_saved_properties"
    ADD CONSTRAINT "guest_saved_properties_pkey" PRIMARY KEY ("user_id", "property_slug");



ALTER TABLE "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_balance_nonneg" CHECK ((("balance" IS NULL) OR ("balance" >= (0)::numeric))) NOT VALID;



ALTER TABLE "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_booking_rate_nonneg" CHECK ((("booking_rate" IS NULL) OR ("booking_rate" >= (0)::numeric))) NOT VALID;



ALTER TABLE "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_down_payment_nonneg" CHECK ((("down_payment" IS NULL) OR ("down_payment" >= (0)::numeric))) NOT VALID;



ALTER TABLE "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_guest_additional_fee_nonneg" CHECK ((("guest_additional_fee" IS NULL) OR ("guest_additional_fee" >= (0)::numeric))) NOT VALID;



ALTER TABLE "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_guest_balance_paid_amount_nonneg" CHECK ((("guest_balance_paid_amount" IS NULL) OR ("guest_balance_paid_amount" >= (0)::numeric))) NOT VALID;



ALTER TABLE "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_parking_rate_guest_nonneg" CHECK ((("parking_rate_guest" IS NULL) OR ("parking_rate_guest" >= (0)::numeric))) NOT VALID;



ALTER TABLE "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_pet_fee_nonneg" CHECK ((("pet_fee" IS NULL) OR ("pet_fee" >= (0)::numeric))) NOT VALID;



ALTER TABLE ONLY "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_pkey" PRIMARY KEY ("id");



ALTER TABLE "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_security_deposit_nonneg" CHECK ((("security_deposit" IS NULL) OR ("security_deposit" >= (0)::numeric))) NOT VALID;



ALTER TABLE ONLY "public"."help_center_faqs"
    ADD CONSTRAINT "help_center_faqs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."host_guest_reviews"
    ADD CONSTRAINT "host_guest_reviews_booking_unique" UNIQUE ("booking_id");



ALTER TABLE ONLY "public"."host_guest_reviews"
    ADD CONSTRAINT "host_guest_reviews_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."host_playbook_articles"
    ADD CONSTRAINT "host_playbook_articles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."host_playbook_articles"
    ADD CONSTRAINT "host_playbook_articles_slug_unique" UNIQUE ("slug");



ALTER TABLE ONLY "public"."identity_verification_sessions"
    ADD CONSTRAINT "identity_verification_sessions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."identity_verification_sessions"
    ADD CONSTRAINT "identity_verification_sessions_token_hash_key" UNIQUE ("token_hash");



ALTER TABLE ONLY "public"."identity_verifications"
    ADD CONSTRAINT "identity_verifications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."import_batch_rows"
    ADD CONSTRAINT "import_batch_rows_batch_id_row_index_key" UNIQUE ("batch_id", "row_index");



ALTER TABLE ONLY "public"."import_batch_rows"
    ADD CONSTRAINT "import_batch_rows_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."import_batches"
    ADD CONSTRAINT "import_batches_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."inbox_thread_metrics"
    ADD CONSTRAINT "inbox_thread_metrics_conversation_unique" UNIQUE ("conversation_id");



ALTER TABLE ONLY "public"."inbox_thread_metrics"
    ADD CONSTRAINT "inbox_thread_metrics_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."listing_slug_redirects"
    ADD CONSTRAINT "listing_slug_redirects_pkey" PRIMARY KEY ("family", "old_slug");



ALTER TABLE ONLY "public"."maintenance_items"
    ADD CONSTRAINT "maintenance_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."maintenance_telegram_reminder_log"
    ADD CONSTRAINT "maintenance_telegram_reminder_log_item_id_sent_on_date_key" UNIQUE ("item_id", "sent_on_date");



ALTER TABLE ONLY "public"."maintenance_telegram_reminder_log"
    ADD CONSTRAINT "maintenance_telegram_reminder_log_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."marketing_ai_post_versions"
    ADD CONSTRAINT "marketing_ai_post_versions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."marketing_ai_sessions"
    ADD CONSTRAINT "marketing_ai_sessions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."marketing_calendar_events"
    ADD CONSTRAINT "marketing_calendar_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."marketing_generation_jobs"
    ADD CONSTRAINT "marketing_generation_jobs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."marketing_generation_references"
    ADD CONSTRAINT "marketing_generation_references_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."marketing_generation_references"
    ADD CONSTRAINT "marketing_generation_references_storage_path_key" UNIQUE ("storage_path");



ALTER TABLE ONLY "public"."marketing_media_assets"
    ADD CONSTRAINT "marketing_media_assets_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."marketing_plan_items"
    ADD CONSTRAINT "marketing_plan_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."marketing_planner_settings"
    ADD CONSTRAINT "marketing_planner_settings_pkey" PRIMARY KEY ("property_id");



ALTER TABLE ONLY "public"."marketing_plans"
    ADD CONSTRAINT "marketing_plans_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."marketing_post_metrics"
    ADD CONSTRAINT "marketing_post_metrics_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."marketing_post_metrics"
    ADD CONSTRAINT "marketing_post_metrics_publication_id_age_bucket_metric_ver_key" UNIQUE ("publication_id", "age_bucket", "metric_version");



ALTER TABLE ONLY "public"."marketing_publications"
    ADD CONSTRAINT "marketing_publications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."marketing_templates"
    ADD CONSTRAINT "marketing_templates_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."marketing_themes"
    ADD CONSTRAINT "marketing_themes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."marketing_trend_manual_topics"
    ADD CONSTRAINT "marketing_trend_manual_topics_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."marketing_trend_overrides"
    ADD CONSTRAINT "marketing_trend_overrides_pkey" PRIMARY KEY ("topic_key");



ALTER TABLE ONLY "public"."marketing_trend_runs"
    ADD CONSTRAINT "marketing_trend_runs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."marketing_trend_source_cache"
    ADD CONSTRAINT "marketing_trend_source_cache_pkey" PRIMARY KEY ("source", "period_start");



ALTER TABLE ONLY "public"."marketing_trend_topics"
    ADD CONSTRAINT "marketing_trend_topics_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."meta_inbox_oauth_state"
    ADD CONSTRAINT "meta_inbox_oauth_state_pkey" PRIMARY KEY ("state");



ALTER TABLE ONLY "public"."meta_sync_state"
    ADD CONSTRAINT "meta_sync_state_connection_unique" UNIQUE ("connection_id");



ALTER TABLE ONLY "public"."meta_sync_state"
    ADD CONSTRAINT "meta_sync_state_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."meta_webhook_events"
    ADD CONSTRAINT "meta_webhook_events_event_key_unique" UNIQUE ("event_key");



ALTER TABLE ONLY "public"."meta_webhook_events"
    ADD CONSTRAINT "meta_webhook_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."notification_preferences"
    ADD CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."notification_reads"
    ADD CONSTRAINT "notification_reads_notification_user_unique" UNIQUE ("notification_id", "user_id");



ALTER TABLE ONLY "public"."notification_reads"
    ADD CONSTRAINT "notification_reads_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ops_reports"
    ADD CONSTRAINT "ops_reports_environment_period_start_period_end_key" UNIQUE ("environment", "period_start", "period_end");



ALTER TABLE ONLY "public"."ops_reports"
    ADD CONSTRAINT "ops_reports_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."org_billing_details"
    ADD CONSTRAINT "org_billing_details_pkey" PRIMARY KEY ("organization_id");



ALTER TABLE ONLY "public"."org_billing_ledger"
    ADD CONSTRAINT "org_billing_ledger_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."org_billing_notifications"
    ADD CONSTRAINT "org_billing_notifications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."org_payment_transactions"
    ADD CONSTRAINT "org_payment_transactions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."org_settings"
    ADD CONSTRAINT "org_settings_organization_id_unique" UNIQUE ("organization_id");



ALTER TABLE ONLY "public"."org_settings"
    ADD CONSTRAINT "org_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."org_subscription_events"
    ADD CONSTRAINT "org_subscription_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."org_subscription_properties"
    ADD CONSTRAINT "org_subscription_properties_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."org_subscriptions"
    ADD CONSTRAINT "org_subscriptions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."organization_custom_roles"
    ADD CONSTRAINT "organization_custom_roles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."organization_invitations"
    ADD CONSTRAINT "organization_invitations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."organization_invitations"
    ADD CONSTRAINT "organization_invitations_token_unique" UNIQUE ("token");



ALTER TABLE ONLY "public"."organization_members"
    ADD CONSTRAINT "organization_members_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."organizations"
    ADD CONSTRAINT "organizations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."organizations"
    ADD CONSTRAINT "organizations_slug_unique" UNIQUE ("slug");



ALTER TABLE ONLY "public"."parking_blocked_dates"
    ADD CONSTRAINT "parking_blocked_dates_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."parking_booking_broadcasts"
    ADD CONSTRAINT "parking_booking_broadcasts_booking_id_parking_id_key" UNIQUE ("booking_id", "parking_id");



ALTER TABLE ONLY "public"."parking_booking_broadcasts"
    ADD CONSTRAINT "parking_booking_broadcasts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."parking_custom_roles"
    ADD CONSTRAINT "parking_custom_roles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."parking_invitations"
    ADD CONSTRAINT "parking_invitations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."parking_invitations"
    ADD CONSTRAINT "parking_invitations_token_unique" UNIQUE ("token");



ALTER TABLE ONLY "public"."parking_members"
    ADD CONSTRAINT "parking_members_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."parking_payment_transactions"
    ADD CONSTRAINT "parking_payment_transactions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."parking_pricing_date_overrides"
    ADD CONSTRAINT "parking_pricing_date_overrides_parking_id_pricing_date_key" UNIQUE ("parking_id", "pricing_date");



ALTER TABLE ONLY "public"."parking_pricing_date_overrides"
    ADD CONSTRAINT "parking_pricing_date_overrides_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."parking_settings"
    ADD CONSTRAINT "parking_settings_pkey" PRIMARY KEY ("parking_id");



ALTER TABLE ONLY "public"."parkings"
    ADD CONSTRAINT "parkings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."parkings"
    ADD CONSTRAINT "parkings_slot_location_unique" UNIQUE ("residence_name", "tower", "level", "slot_label");



ALTER TABLE ONLY "public"."parkings"
    ADD CONSTRAINT "parkings_slug_unique" UNIQUE ("slug");



ALTER TABLE ONLY "public"."plan_price_migrations"
    ADD CONSTRAINT "plan_price_migrations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."platform_analytics_benchmark_cache"
    ADD CONSTRAINT "platform_analytics_benchmark_cache_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."platform_host_settings"
    ADD CONSTRAINT "platform_host_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."platform_parking_settings"
    ADD CONSTRAINT "platform_parking_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."platform_payment_settings"
    ADD CONSTRAINT "platform_payment_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."platform_settings"
    ADD CONSTRAINT "platform_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."platform_super_admins"
    ADD CONSTRAINT "platform_super_admins_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."pricing_plans"
    ADD CONSTRAINT "pricing_plans_code_key" UNIQUE ("code");



ALTER TABLE ONLY "public"."pricing_plans"
    ADD CONSTRAINT "pricing_plans_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."processed_emails"
    ADD CONSTRAINT "processed_emails_pkey" PRIMARY KEY ("message_id");



ALTER TABLE ONLY "public"."processed_paymongo_events"
    ADD CONSTRAINT "processed_paymongo_events_event_id_key" UNIQUE ("event_id");



ALTER TABLE ONLY "public"."processed_paymongo_events"
    ADD CONSTRAINT "processed_paymongo_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."properties"
    ADD CONSTRAINT "properties_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."properties"
    ADD CONSTRAINT "properties_slug_unique" UNIQUE ("slug");



ALTER TABLE ONLY "public"."property_analytics_reviews"
    ADD CONSTRAINT "property_analytics_reviews_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."property_blocked_dates"
    ADD CONSTRAINT "property_blocked_dates_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."property_calendar_export"
    ADD CONSTRAINT "property_calendar_export_pkey" PRIMARY KEY ("property_id");



ALTER TABLE ONLY "public"."property_calendar_feeds"
    ADD CONSTRAINT "property_calendar_feeds_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."property_cancellation_policy_versions"
    ADD CONSTRAINT "property_cancellation_policy_versions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."property_custom_roles"
    ADD CONSTRAINT "property_custom_roles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."property_guest_essentials"
    ADD CONSTRAINT "property_guest_essentials_pkey" PRIMARY KEY ("property_id");



ALTER TABLE ONLY "public"."property_invitations"
    ADD CONSTRAINT "property_invitations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."property_invitations"
    ADD CONSTRAINT "property_invitations_token_unique" UNIQUE ("token");



ALTER TABLE ONLY "public"."property_members"
    ADD CONSTRAINT "property_members_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."property_page_views"
    ADD CONSTRAINT "property_page_views_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."property_pricing_date_overrides"
    ADD CONSTRAINT "property_pricing_date_overrides_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."property_pricing_date_overrides"
    ADD CONSTRAINT "property_pricing_date_overrides_property_id_pricing_date_key" UNIQUE ("property_id", "pricing_date");



ALTER TABLE ONLY "public"."property_settings_copy_log"
    ADD CONSTRAINT "property_settings_copy_log_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."property_smart_pricing_recommendations"
    ADD CONSTRAINT "property_smart_pricing_recommendations_pkey" PRIMARY KEY ("property_id", "pricing_date");



ALTER TABLE ONLY "public"."property_smart_pricing_runs"
    ADD CONSTRAINT "property_smart_pricing_runs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."property_smart_pricing_settings"
    ADD CONSTRAINT "property_smart_pricing_settings_pkey" PRIMARY KEY ("property_id");



ALTER TABLE ONLY "public"."property_template_contents"
    ADD CONSTRAINT "property_template_contents_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."property_template_contents"
    ADD CONSTRAINT "property_template_contents_property_key_unique" UNIQUE ("property_id", "template_key");



ALTER TABLE ONLY "public"."property_template_folders"
    ADD CONSTRAINT "property_template_folders_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."public_listing_catalog_version"
    ADD CONSTRAINT "public_listing_catalog_version_pkey" PRIMARY KEY ("family");



ALTER TABLE ONLY "public"."public_listing_search"
    ADD CONSTRAINT "public_listing_search_pkey" PRIMARY KEY ("family", "id");



ALTER TABLE ONLY "public"."public_page_configs"
    ADD CONSTRAINT "public_page_configs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."public_page_configs"
    ADD CONSTRAINT "public_page_configs_property_page_type_unique" UNIQUE ("property_id", "page_type");



ALTER TABLE ONLY "public"."push_subscriptions"
    ADD CONSTRAINT "push_subscriptions_endpoint_key" UNIQUE ("endpoint");



ALTER TABLE ONLY "public"."push_subscriptions"
    ADD CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."query_cache"
    ADD CONSTRAINT "query_cache_pkey" PRIMARY KEY ("cache_key");



ALTER TABLE ONLY "public"."rate_limit_blocks"
    ADD CONSTRAINT "rate_limit_blocks_identity_key" UNIQUE ("identity");



ALTER TABLE ONLY "public"."rate_limit_blocks"
    ADD CONSTRAINT "rate_limit_blocks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."request_idempotency"
    ADD CONSTRAINT "request_idempotency_pkey" PRIMARY KEY ("key");



ALTER TABLE ONLY "public"."request_rate_limits"
    ADD CONSTRAINT "request_rate_limits_pkey" PRIMARY KEY ("scope", "identity", "window_start");



ALTER TABLE ONLY "public"."review_automation_rules"
    ADD CONSTRAINT "review_automation_rules_pkey" PRIMARY KEY ("property_id");



ALTER TABLE ONLY "public"."review_reports"
    ADD CONSTRAINT "review_reports_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."settings_verification_challenges"
    ADD CONSTRAINT "settings_verification_challenges_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."social_channel_connections"
    ADD CONSTRAINT "social_channel_connections_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."social_conversations"
    ADD CONSTRAINT "social_conversations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."social_inbox_settings"
    ADD CONSTRAINT "social_inbox_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."social_messages"
    ADD CONSTRAINT "social_messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."social_reply_templates"
    ADD CONSTRAINT "social_reply_templates_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."super_admin_audit_events"
    ADD CONSTRAINT "super_admin_audit_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."super_admin_verification_challenges"
    ADD CONSTRAINT "super_admin_verification_challenges_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."superhost_assessment_runs"
    ADD CONSTRAINT "superhost_assessment_runs_org_key_unique" UNIQUE ("organization_id", "assessment_key");



ALTER TABLE ONLY "public"."superhost_assessment_runs"
    ADD CONSTRAINT "superhost_assessment_runs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."support_ticket_messages"
    ADD CONSTRAINT "support_ticket_messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."support_tickets"
    ADD CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."system_health_probe_results"
    ADD CONSTRAINT "system_health_probe_results_pkey" PRIMARY KEY ("probe_id");



ALTER TABLE ONLY "public"."system_job_heartbeats"
    ADD CONSTRAINT "system_job_heartbeats_pkey" PRIMARY KEY ("job_name");



ALTER TABLE ONLY "public"."telegram_admin_notification_log"
    ADD CONSTRAINT "telegram_admin_notification_l_booking_id_notification_type__key" UNIQUE ("booking_id", "notification_type", "hour_bucket");



ALTER TABLE ONLY "public"."telegram_admin_notification_log"
    ADD CONSTRAINT "telegram_admin_notification_log_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."telegram_admin_settings"
    ADD CONSTRAINT "telegram_admin_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."telegram_chat_settings"
    ADD CONSTRAINT "telegram_chat_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."telegram_chat_settings"
    ADD CONSTRAINT "telegram_chat_settings_property_id_unique" UNIQUE ("property_id");



ALTER TABLE ONLY "public"."telegram_delivery_control"
    ADD CONSTRAINT "telegram_delivery_control_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."telegram_finance_settings"
    ADD CONSTRAINT "telegram_finance_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."telegram_maintenance_settings"
    ADD CONSTRAINT "telegram_maintenance_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."telegram_marketing_settings"
    ADD CONSTRAINT "telegram_marketing_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."telegram_message_log"
    ADD CONSTRAINT "telegram_message_log_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."telegram_parking_settings"
    ADD CONSTRAINT "telegram_parking_settings_pkey" PRIMARY KEY ("parking_id");



ALTER TABLE ONLY "public"."telegram_staff_notification_log"
    ADD CONSTRAINT "telegram_staff_notification_lo_booking_id_notification_type_key" UNIQUE ("booking_id", "notification_type");



ALTER TABLE ONLY "public"."telegram_staff_notification_log"
    ADD CONSTRAINT "telegram_staff_notification_log_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."telegram_staff_settings"
    ADD CONSTRAINT "telegram_staff_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_ui_preferences"
    ADD CONSTRAINT "user_ui_preferences_pkey" PRIMARY KEY ("user_id");



ALTER TABLE "public"."guest_submissions"
    ADD CONSTRAINT "valid_times" CHECK ((("check_in_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'::"text") AND ("check_out_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'::"text"))) NOT VALID;



ALTER TABLE ONLY "public"."voice_receptionist_sessions"
    ADD CONSTRAINT "voice_receptionist_sessions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."voice_receptionist_start_attempts"
    ADD CONSTRAINT "voice_receptionist_start_attempts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."voice_receptionist_tool_metrics"
    ADD CONSTRAINT "voice_receptionist_tool_metrics_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."voice_receptionist_transcript_turns"
    ADD CONSTRAINT "voice_receptionist_transcript_turns_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."voice_receptionist_transcript_turns"
    ADD CONSTRAINT "voice_receptionist_transcript_turns_session_id_sequence_key" UNIQUE ("session_id", "sequence");



CREATE UNIQUE INDEX "ai_limit_profiles_one_default_idx" ON "public"."ai_limit_profiles" USING "btree" ("is_default") WHERE ("is_default" = true);



CREATE UNIQUE INDEX "app_settings_property_id_unique" ON "public"."app_settings" USING "btree" ("property_id") WHERE ("property_id" IS NOT NULL);



CREATE INDEX "app_settings_property_weekday_rate_idx" ON "public"."app_settings" USING "btree" ("property_id", "weekday_nightly_rate");



CREATE UNIQUE INDEX "booking_cancellation_requests_one_open_per_booking" ON "public"."booking_cancellation_requests" USING "btree" ("booking_id") WHERE ("status" = 'open'::"text");



CREATE UNIQUE INDEX "booking_refunds_one_cancellation_per_booking" ON "public"."booking_refunds" USING "btree" ("booking_id") WHERE ("kind" = 'cancellation'::"text");



CREATE INDEX "calendar_export_reads_recent_idx" ON "public"."calendar_export_reads" USING "btree" ("property_id", "channel", "last_read_at" DESC);



CREATE INDEX "calendar_sync_events_feed_created_idx" ON "public"."calendar_sync_events" USING "btree" ("feed_id", "created_at" DESC);



CREATE INDEX "calendar_sync_events_run_idx" ON "public"."calendar_sync_events" USING "btree" ("run_id");



CREATE INDEX "calendar_sync_runs_feed_idx" ON "public"."calendar_sync_runs" USING "btree" ("feed_id", "started_at" DESC);



CREATE INDEX "calendar_sync_runs_property_idx" ON "public"."calendar_sync_runs" USING "btree" ("property_id", "started_at" DESC);



CREATE INDEX "calendar_sync_runs_provider_idx" ON "public"."calendar_sync_runs" USING "btree" ("provider", "started_at" DESC);



CREATE INDEX "custom_pages_property_id_idx" ON "public"."custom_pages" USING "btree" ("property_id");



CREATE INDEX "developments_city_idx" ON "public"."developments" USING "btree" ("city");



CREATE INDEX "developments_city_trgm_idx" ON "public"."developments" USING "gin" ("city" "extensions"."gin_trgm_ops");



CREATE INDEX "developments_location_trgm_idx" ON "public"."developments" USING "gin" ("location" "extensions"."gin_trgm_ops");



CREATE INDEX "developments_name_key_idx" ON "public"."developments" USING "btree" ("lower"("public"."pls_trim"("name"))) WHERE ("status" = 'ACTIVE'::"text");



CREATE INDEX "developments_name_trgm_idx" ON "public"."developments" USING "gin" ("name" "extensions"."gin_trgm_ops");



CREATE INDEX "developments_status_created_at_idx" ON "public"."developments" USING "btree" ("status", "created_at" DESC) WHERE ("status" = 'ACTIVE'::"text");



CREATE INDEX "developments_status_idx" ON "public"."developments" USING "btree" ("status");



CREATE INDEX "developments_status_type_idx" ON "public"."developments" USING "btree" ("status", "type") WHERE ("status" = 'ACTIVE'::"text");



CREATE INDEX "guest_submissions_applied_voucher_source_idx" ON "public"."guest_submissions" USING "btree" ("applied_voucher_source_booking_id") WHERE ("applied_voucher_source_booking_id" IS NOT NULL);



CREATE INDEX "guest_submissions_external_feed_idx" ON "public"."guest_submissions" USING "btree" ("external_feed_id") WHERE ("external_feed_id" IS NOT NULL);



CREATE UNIQUE INDEX "guest_submissions_external_feed_uid_key" ON "public"."guest_submissions" USING "btree" ("external_feed_id", "external_uid") WHERE ("external_feed_id" IS NOT NULL);



CREATE UNIQUE INDEX "guest_submissions_guest_form_token_key" ON "public"."guest_submissions" USING "btree" ("guest_form_token") WHERE ("guest_form_token" IS NOT NULL);



CREATE INDEX "guest_submissions_linked_property_booking_id_idx" ON "public"."guest_submissions" USING "btree" ("linked_property_booking_id") WHERE ("linked_property_booking_id" IS NOT NULL);



CREATE INDEX "guest_submissions_parking_broadcast_expiry_idx" ON "public"."guest_submissions" USING "btree" ("parking_broadcast_expires_at") WHERE ("status" = 'PENDING_HOST_ACCEPTANCE'::"text");



CREATE INDEX "guest_submissions_parking_payment_expiry_idx" ON "public"."guest_submissions" USING "btree" ("parking_payment_expires_at") WHERE ("status" = 'PENDING_PAYMENT'::"text");



CREATE INDEX "guest_submissions_pending_review_sweep_idx" ON "public"."guest_submissions" USING "btree" ("created_at") WHERE (("status" = 'PENDING_REVIEW'::"text") AND ("parking_id" IS NULL));



CREATE INDEX "guest_submissions_pre_arrival_pending_idx" ON "public"."guest_submissions" USING "btree" ("check_in_date") WHERE (("pre_arrival_emailed_at" IS NULL) AND ("parking_id" IS NULL));



CREATE INDEX "guest_submissions_voucher_wallet_idx" ON "public"."guest_submissions" USING "btree" ("guest_user_id", "next_stay_voucher_awarded_at" DESC) WHERE (("next_stay_voucher_code" IS NOT NULL) AND ("next_stay_voucher_redeemed_at" IS NULL));



CREATE INDEX "identity_verification_sessions_booking" ON "public"."identity_verification_sessions" USING "btree" ("booking_id", "created_at" DESC) WHERE ("booking_id" IS NOT NULL);



CREATE INDEX "identity_verification_sessions_expiry" ON "public"."identity_verification_sessions" USING "btree" ("expires_at");



CREATE UNIQUE INDEX "identity_verifications_booking_slot_active" ON "public"."identity_verifications" USING "btree" ("booking_id", COALESCE(("guest_slot")::integer, 1)) WHERE (("booking_id" IS NOT NULL) AND ("verdict" = ANY (ARRAY['verified'::"text", 'partially_verified'::"text"])));



CREATE INDEX "identity_verifications_document_hash" ON "public"."identity_verifications" USING "btree" ("document_number_hash") WHERE ("document_number_hash" IS NOT NULL);



CREATE INDEX "identity_verifications_email_lookup" ON "public"."identity_verifications" USING "btree" ("subject_email_hash", "created_at" DESC);



CREATE INDEX "identity_verifications_expiry" ON "public"."identity_verifications" USING "btree" ("expires_at") WHERE ("verdict" = ANY (ARRAY['verified'::"text", 'partially_verified'::"text"]));



CREATE UNIQUE INDEX "identity_verifications_guest_active" ON "public"."identity_verifications" USING "btree" ("guest_user_id") WHERE (("guest_user_id" IS NOT NULL) AND ("verdict" = ANY (ARRAY['verified'::"text", 'partially_verified'::"text"])));



CREATE UNIQUE INDEX "identity_verifications_org_active" ON "public"."identity_verifications" USING "btree" ("organization_id") WHERE (("organization_id" IS NOT NULL) AND ("verdict" = ANY (ARRAY['verified'::"text", 'partially_verified'::"text"])));



CREATE UNIQUE INDEX "identity_verifications_owner_active" ON "public"."identity_verifications" USING "btree" ("owner_user_id") WHERE (("owner_user_id" IS NOT NULL) AND ("verdict" = ANY (ARRAY['verified'::"text", 'partially_verified'::"text"])));



CREATE INDEX "identity_verifications_owner_pending" ON "public"."identity_verifications" USING "btree" ("owner_user_id", "created_at" DESC) WHERE (("owner_user_id" IS NOT NULL) AND ("organization_id" IS NULL));



CREATE INDEX "idx_activity_log_actor" ON "public"."activity_log" USING "btree" ("organization_id", "actor_user_id", "created_at" DESC);



CREATE INDEX "idx_activity_log_category" ON "public"."activity_log" USING "btree" ("organization_id", "category", "created_at" DESC);



CREATE INDEX "idx_activity_log_created_brin" ON "public"."activity_log" USING "brin" ("created_at");



CREATE INDEX "idx_activity_log_destructive" ON "public"."activity_log" USING "btree" ("organization_id", "created_at" DESC) WHERE ("severity" = 'destructive'::"text");



CREATE INDEX "idx_activity_log_org_feed" ON "public"."activity_log" USING "btree" ("organization_id", "created_at" DESC, "id" DESC);



CREATE INDEX "idx_activity_log_parking_feed" ON "public"."activity_log" USING "btree" ("organization_id", "parking_id", "created_at" DESC, "id" DESC) WHERE ("parking_id" IS NOT NULL);



CREATE INDEX "idx_activity_log_property_feed" ON "public"."activity_log" USING "btree" ("organization_id", "property_id", "created_at" DESC, "id" DESC) WHERE ("property_id" IS NOT NULL);



CREATE INDEX "idx_activity_log_target" ON "public"."activity_log" USING "btree" ("organization_id", "target_type", "target_id", "created_at" DESC);



CREATE INDEX "idx_ai_assistant_eval_runs_created" ON "public"."ai_assistant_eval_runs" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_ai_dashboard_assistant_action_audit_booking_created" ON "public"."ai_dashboard_assistant_action_audit" USING "btree" ("booking_id", "created_at" DESC);



CREATE INDEX "idx_ai_dashboard_assistant_action_audit_conversation_id" ON "public"."ai_dashboard_assistant_action_audit" USING "btree" ("conversation_id");



CREATE INDEX "idx_ai_dashboard_assistant_action_audit_message_id" ON "public"."ai_dashboard_assistant_action_audit" USING "btree" ("message_id");



CREATE INDEX "idx_ai_dashboard_assistant_action_audit_org_created" ON "public"."ai_dashboard_assistant_action_audit" USING "btree" ("organization_id", "created_at" DESC);



CREATE INDEX "idx_ai_dashboard_assistant_action_audit_property_id" ON "public"."ai_dashboard_assistant_action_audit" USING "btree" ("property_id") WHERE ("property_id" IS NOT NULL);



CREATE INDEX "idx_ai_dashboard_assistant_action_audit_user_id" ON "public"."ai_dashboard_assistant_action_audit" USING "btree" ("user_id");



CREATE INDEX "idx_ai_dashboard_assistant_action_plans_user_status" ON "public"."ai_dashboard_assistant_action_plans" USING "btree" ("user_id", "status");



CREATE INDEX "idx_ai_dashboard_assistant_conversations_history" ON "public"."ai_dashboard_assistant_conversations" USING "btree" ("organization_id", "user_id", "pinned_at" DESC NULLS LAST, "last_message_at" DESC) WHERE ("archived_at" IS NULL);



CREATE INDEX "idx_ai_dashboard_assistant_conversations_org_user_last_message" ON "public"."ai_dashboard_assistant_conversations" USING "btree" ("organization_id", "user_id", "last_message_at" DESC);



CREATE INDEX "idx_ai_dashboard_assistant_conversations_property_id" ON "public"."ai_dashboard_assistant_conversations" USING "btree" ("property_id") WHERE ("property_id" IS NOT NULL);



CREATE INDEX "idx_ai_dashboard_assistant_feedback_conversation_id" ON "public"."ai_dashboard_assistant_feedback" USING "btree" ("conversation_id");



CREATE INDEX "idx_ai_dashboard_assistant_feedback_created_at" ON "public"."ai_dashboard_assistant_feedback" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_ai_dashboard_assistant_knowledge_base_fts" ON "public"."ai_dashboard_assistant_knowledge_base" USING "gin" ("to_tsvector"('"english"'::"regconfig", (("question" || ' '::"text") || "answer")));



CREATE INDEX "idx_ai_dashboard_assistant_messages_conversation_created" ON "public"."ai_dashboard_assistant_messages" USING "btree" ("conversation_id", "created_at");



CREATE INDEX "idx_ai_dashboard_assistant_messages_latency_created" ON "public"."ai_dashboard_assistant_messages" USING "btree" ("created_at" DESC) WHERE (("role" = 'assistant'::"text") AND ("latency_breakdown" IS NOT NULL));



CREATE INDEX "idx_ai_dashboard_assistant_pending_actions_conversation_id" ON "public"."ai_dashboard_assistant_pending_actions" USING "btree" ("conversation_id");



CREATE INDEX "idx_ai_dashboard_assistant_pending_actions_message_id" ON "public"."ai_dashboard_assistant_pending_actions" USING "btree" ("message_id");



CREATE INDEX "idx_ai_dashboard_assistant_pending_actions_plan" ON "public"."ai_dashboard_assistant_pending_actions" USING "btree" ("plan_id", "step_index") WHERE ("plan_id" IS NOT NULL);



CREATE INDEX "idx_ai_dashboard_assistant_pending_actions_user_status" ON "public"."ai_dashboard_assistant_pending_actions" USING "btree" ("user_id", "status");



CREATE INDEX "idx_ai_dashboard_assistant_usage_daily_organization_id" ON "public"."ai_dashboard_assistant_usage_daily" USING "btree" ("organization_id");



CREATE INDEX "idx_ai_limit_assignments_profile" ON "public"."ai_limit_assignments" USING "btree" ("profile_id");



CREATE INDEX "idx_ai_platform_org_credit_ledger_org_created" ON "public"."ai_platform_org_credit_ledger" USING "btree" ("organization_id", "created_at" DESC);



CREATE INDEX "idx_ai_platform_org_credit_ledger_related_usage_event_id" ON "public"."ai_platform_org_credit_ledger" USING "btree" ("related_usage_event_id") WHERE ("related_usage_event_id" IS NOT NULL);



CREATE INDEX "idx_ai_platform_property_settings_org" ON "public"."ai_platform_property_settings" USING "btree" ("organization_id");



CREATE INDEX "idx_ai_platform_property_usage_daily_org_date" ON "public"."ai_platform_property_usage_daily" USING "btree" ("organization_id", "usage_date" DESC);



CREATE INDEX "idx_ai_platform_property_usage_daily_prop_date" ON "public"."ai_platform_property_usage_daily" USING "btree" ("property_id", "usage_date" DESC);



CREATE INDEX "idx_ai_platform_response_cache_expires" ON "public"."ai_platform_response_cache" USING "btree" ("expires_at");



CREATE INDEX "idx_ai_platform_usage_daily_org_date" ON "public"."ai_platform_usage_daily" USING "btree" ("organization_id", "usage_date" DESC);



CREATE INDEX "idx_ai_platform_usage_daily_usage_date" ON "public"."ai_platform_usage_daily" USING "btree" ("usage_date");



CREATE INDEX "idx_ai_platform_usage_events_created_brin" ON "public"."ai_platform_usage_events" USING "brin" ("created_at");



CREATE INDEX "idx_ai_platform_usage_events_feature_status_created" ON "public"."ai_platform_usage_events" USING "btree" ("feature", "status", "created_at" DESC);



CREATE INDEX "idx_ai_platform_usage_events_org_created" ON "public"."ai_platform_usage_events" USING "btree" ("organization_id", "created_at" DESC);



CREATE INDEX "idx_ai_platform_usage_events_org_feature_created" ON "public"."ai_platform_usage_events" USING "btree" ("organization_id", "feature", "created_at" DESC);



CREATE INDEX "idx_ai_platform_usage_events_property_id" ON "public"."ai_platform_usage_events" USING "btree" ("property_id") WHERE ("property_id" IS NOT NULL);



CREATE INDEX "idx_booking_ai_reviews_booking_id" ON "public"."booking_ai_reviews" USING "btree" ("booking_id");



CREATE INDEX "idx_booking_ai_reviews_property_id" ON "public"."booking_ai_reviews" USING "btree" ("property_id");



CREATE INDEX "idx_booking_cancellation_requests_property" ON "public"."booking_cancellation_requests" USING "btree" ("property_id", "requested_at" DESC);



CREATE INDEX "idx_booking_refunds_property_status" ON "public"."booking_refunds" USING "btree" ("property_id", "status", "created_at" DESC);



CREATE INDEX "idx_booking_review_windows_open_closes" ON "public"."booking_review_windows" USING "btree" ("closes_at") WHERE ("published_at" IS NULL);



CREATE INDEX "idx_booking_review_windows_property_open" ON "public"."booking_review_windows" USING "btree" ("property_id", "closes_at", "booking_id") WHERE ("published_at" IS NULL);



CREATE INDEX "idx_calendar_sync_events_blocked_date_id" ON "public"."calendar_sync_events" USING "btree" ("blocked_date_id") WHERE ("blocked_date_id" IS NOT NULL);



CREATE INDEX "idx_calendar_sync_events_booking_id" ON "public"."calendar_sync_events" USING "btree" ("booking_id") WHERE ("booking_id" IS NOT NULL);



CREATE INDEX "idx_email_suppressions_suppressed_at" ON "public"."email_suppressions" USING "btree" ("suppressed_at" DESC);



CREATE INDEX "idx_finance_line_items_occurred_on" ON "public"."finance_line_items" USING "btree" ("occurred_on" DESC);



CREATE INDEX "idx_finance_line_items_parking_id" ON "public"."finance_line_items" USING "btree" ("parking_id");



CREATE INDEX "idx_finance_line_items_property_id" ON "public"."finance_line_items" USING "btree" ("property_id");



CREATE INDEX "idx_finance_line_items_property_id_occurred_on" ON "public"."finance_line_items" USING "btree" ("property_id", "occurred_on" DESC) WHERE ("property_id" IS NOT NULL);



CREATE INDEX "idx_finance_line_items_recurrence_series" ON "public"."finance_line_items" USING "btree" ("recurrence_series_id") WHERE ("recurrence_series_id" IS NOT NULL);



CREATE INDEX "idx_finance_telegram_reminder_log_line_item_id" ON "public"."finance_telegram_reminder_log" USING "btree" ("line_item_id");



CREATE INDEX "idx_finance_telegram_reminder_log_line_sent_at" ON "public"."finance_telegram_reminder_log" USING "btree" ("line_item_id", "sent_at" DESC);



CREATE INDEX "idx_guest_chat_ai_feedback_conversation_id" ON "public"."guest_chat_ai_feedback" USING "btree" ("conversation_id");



CREATE INDEX "idx_guest_chat_ai_feedback_created_at" ON "public"."guest_chat_ai_feedback" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_guest_requests_conversation" ON "public"."guest_requests" USING "btree" ("conversation_id");



CREATE INDEX "idx_guest_requests_property_status" ON "public"."guest_requests" USING "btree" ("property_id", "status");



CREATE INDEX "idx_guest_reviews_booking_id" ON "public"."guest_reviews" USING "btree" ("booking_id");



CREATE INDEX "idx_guest_reviews_guest_user" ON "public"."guest_reviews" USING "btree" ("guest_user_id") WHERE ("guest_user_id" IS NOT NULL);



CREATE INDEX "idx_guest_reviews_org_published" ON "public"."guest_reviews" USING "btree" ("organization_id", "published_at" DESC) WHERE ("status" = 'published'::"text");



CREATE INDEX "idx_guest_reviews_property_created" ON "public"."guest_reviews" USING "btree" ("property_id", "created_at" DESC);



CREATE INDEX "idx_guest_reviews_property_published" ON "public"."guest_reviews" USING "btree" ("property_id", "published_at" DESC) WHERE ("status" = 'published'::"text");



CREATE INDEX "idx_guest_saved_properties_property_slug" ON "public"."guest_saved_properties" USING "btree" ("property_slug");



CREATE INDEX "idx_guest_saved_properties_user_id" ON "public"."guest_saved_properties" USING "btree" ("user_id");



CREATE INDEX "idx_guest_submissions_cancellation_requested" ON "public"."guest_submissions" USING "btree" ("property_id", "cancellation_requested_at" DESC) WHERE ("cancellation_requested_at" IS NOT NULL);



CREATE INDEX "idx_guest_submissions_check_in_date_sql" ON "public"."guest_submissions" USING "btree" ("check_in_date_sql");



CREATE INDEX "idx_guest_submissions_check_out_date_sql" ON "public"."guest_submissions" USING "btree" ("check_out_date_sql");



CREATE INDEX "idx_guest_submissions_checkin" ON "public"."guest_submissions" USING "btree" ("check_in_date");



CREATE UNIQUE INDEX "idx_guest_submissions_document_share_token" ON "public"."guest_submissions" USING "btree" ("document_share_token") WHERE ("document_share_token" IS NOT NULL);



CREATE INDEX "idx_guest_submissions_email" ON "public"."guest_submissions" USING "btree" ("guest_email");



CREATE INDEX "idx_guest_submissions_guest_auth_user_id" ON "public"."guest_submissions" USING "btree" ("guest_auth_user_id") WHERE ("guest_auth_user_id" IS NOT NULL);



CREATE INDEX "idx_guest_submissions_guest_user_email" ON "public"."guest_submissions" USING "btree" ("guest_user_id", "guest_email");



CREATE INDEX "idx_guest_submissions_guest_user_id" ON "public"."guest_submissions" USING "btree" ("guest_user_id");



CREATE INDEX "idx_guest_submissions_imported_batch" ON "public"."guest_submissions" USING "btree" ("imported_from_batch_id") WHERE ("imported_from_batch_id" IS NOT NULL);



CREATE INDEX "idx_guest_submissions_parking_id" ON "public"."guest_submissions" USING "btree" ("parking_id") WHERE ("parking_id" IS NOT NULL);



CREATE INDEX "idx_guest_submissions_parking_id_created_at" ON "public"."guest_submissions" USING "btree" ("parking_id", "created_at" DESC) WHERE ("parking_id" IS NOT NULL);



CREATE INDEX "idx_guest_submissions_parking_pinned_id" ON "public"."guest_submissions" USING "btree" ("parking_pinned_id") WHERE ("parking_pinned_id" IS NOT NULL);



CREATE INDEX "idx_guest_submissions_parking_request_org_id" ON "public"."guest_submissions" USING "btree" ("parking_request_organization_id") WHERE ("parking_request_organization_id" IS NOT NULL);



CREATE INDEX "idx_guest_submissions_parking_status" ON "public"."guest_submissions" USING "btree" ("parking_id", "status") WHERE ("parking_id" IS NOT NULL);



CREATE INDEX "idx_guest_submissions_pet_image" ON "public"."guest_submissions" USING "btree" ("has_pets", "pet_image_url") WHERE ("has_pets" = true);



CREATE INDEX "idx_guest_submissions_pet_vaccination" ON "public"."guest_submissions" USING "btree" ("has_pets", "pet_vaccination_url") WHERE ("has_pets" = true);



CREATE INDEX "idx_guest_submissions_property_id" ON "public"."guest_submissions" USING "btree" ("property_id");



CREATE INDEX "idx_guest_submissions_property_id_created_at" ON "public"."guest_submissions" USING "btree" ("property_id", "created_at" DESC) WHERE ("property_id" IS NOT NULL);



CREATE INDEX "idx_guest_submissions_property_id_status" ON "public"."guest_submissions" USING "btree" ("property_id", "status") WHERE ("property_id" IS NOT NULL);



CREATE INDEX "idx_guest_submissions_ready_for_checkin" ON "public"."guest_submissions" USING "btree" ("property_id", "id") WHERE ("status" = 'READY_FOR_CHECKIN'::"text");



CREATE INDEX "idx_guest_submissions_status" ON "public"."guest_submissions" USING "btree" ("status");



CREATE INDEX "idx_guest_submissions_status_updated_at" ON "public"."guest_submissions" USING "btree" ("status_updated_at" DESC NULLS LAST);



CREATE UNIQUE INDEX "idx_guest_submissions_stay_guide_token" ON "public"."guest_submissions" USING "btree" ("stay_guide_token") WHERE ("stay_guide_token" IS NOT NULL);



CREATE INDEX "idx_help_center_faqs_audience_published" ON "public"."help_center_faqs" USING "btree" ("audience", "is_published", "category", "sort_order");



CREATE INDEX "idx_help_center_faqs_category_sort_order" ON "public"."help_center_faqs" USING "btree" ("category", "sort_order");



CREATE UNIQUE INDEX "idx_help_center_faqs_content_key" ON "public"."help_center_faqs" USING "btree" ("content_key");



CREATE INDEX "idx_host_guest_reviews_guest_user_published" ON "public"."host_guest_reviews" USING "btree" ("guest_user_id", "published_at" DESC) WHERE ("status" = 'published'::"text");



CREATE INDEX "idx_host_guest_reviews_identity_published" ON "public"."host_guest_reviews" USING "btree" ("guest_identity_key", "published_at" DESC) WHERE ("status" = 'published'::"text");



CREATE INDEX "idx_host_guest_reviews_org_submitted" ON "public"."host_guest_reviews" USING "btree" ("organization_id", "submitted_at" DESC);



CREATE INDEX "idx_host_guest_reviews_property_submitted" ON "public"."host_guest_reviews" USING "btree" ("property_id", "submitted_at" DESC);



CREATE INDEX "idx_host_playbook_articles_active_sort" ON "public"."host_playbook_articles" USING "btree" ("is_active", "sort_order");



CREATE INDEX "idx_import_batch_rows_batch" ON "public"."import_batch_rows" USING "btree" ("batch_id");



CREATE INDEX "idx_import_batch_rows_resolved_property_id" ON "public"."import_batch_rows" USING "btree" ("resolved_property_id") WHERE ("resolved_property_id" IS NOT NULL);



CREATE INDEX "idx_import_batches_org" ON "public"."import_batches" USING "btree" ("organization_id", "created_at" DESC);



CREATE INDEX "idx_import_batches_property_id" ON "public"."import_batches" USING "btree" ("property_id");



CREATE INDEX "idx_inbox_thread_metrics_conversation_id" ON "public"."inbox_thread_metrics" USING "btree" ("conversation_id");



CREATE INDEX "idx_inbox_thread_metrics_org_first_guest" ON "public"."inbox_thread_metrics" USING "btree" ("organization_id", "first_guest_message_at" DESC);



CREATE INDEX "idx_inbox_thread_metrics_organization_id" ON "public"."inbox_thread_metrics" USING "btree" ("organization_id");



CREATE INDEX "idx_maintenance_items_property_id" ON "public"."maintenance_items" USING "btree" ("property_id");



CREATE INDEX "idx_maintenance_items_property_id_scheduled_on" ON "public"."maintenance_items" USING "btree" ("property_id", "scheduled_on" DESC);



CREATE INDEX "idx_maintenance_items_recurrence_series" ON "public"."maintenance_items" USING "btree" ("recurrence_series_id") WHERE ("recurrence_series_id" IS NOT NULL);



CREATE INDEX "idx_maintenance_items_scheduled_on" ON "public"."maintenance_items" USING "btree" ("scheduled_on" DESC);



CREATE INDEX "idx_maintenance_telegram_reminder_log_item" ON "public"."maintenance_telegram_reminder_log" USING "btree" ("item_id");



CREATE INDEX "idx_marketing_ai_post_versions_session" ON "public"."marketing_ai_post_versions" USING "btree" ("session_id", "created_at");



CREATE INDEX "idx_marketing_ai_sessions_property_deleted" ON "public"."marketing_ai_sessions" USING "btree" ("property_id", "deleted_at" DESC) WHERE ("deleted_at" IS NOT NULL);



CREATE INDEX "idx_marketing_ai_sessions_property_list" ON "public"."marketing_ai_sessions" USING "btree" ("property_id", "updated_at" DESC, "id" DESC) WHERE ("deleted_at" IS NULL);



CREATE INDEX "idx_marketing_calendar_events_property_window" ON "public"."marketing_calendar_events" USING "btree" ("property_id", "starts_on", "ends_on");



CREATE INDEX "idx_marketing_calendar_events_window" ON "public"."marketing_calendar_events" USING "btree" ("starts_on", "ends_on");



CREATE INDEX "idx_marketing_generation_jobs_billing_repair" ON "public"."marketing_generation_jobs" USING "btree" ("completed_at") WHERE (("job_status" = 'completed'::"text") AND ("credits_consumed" IS NULL));



CREATE INDEX "idx_marketing_generation_jobs_created" ON "public"."marketing_generation_jobs" USING "btree" ("created_at");



CREATE INDEX "idx_marketing_generation_jobs_inflight" ON "public"."marketing_generation_jobs" USING "btree" ("organization_id", "property_id") WHERE ("job_status" = ANY (ARRAY['pending'::"text", 'processing'::"text", 'finalizing'::"text"]));



CREATE INDEX "idx_marketing_generation_jobs_org_created" ON "public"."marketing_generation_jobs" USING "btree" ("organization_id", "created_at" DESC);



CREATE INDEX "idx_marketing_generation_jobs_property_created" ON "public"."marketing_generation_jobs" USING "btree" ("property_id", "created_at" DESC);



CREATE INDEX "idx_marketing_generation_jobs_session" ON "public"."marketing_generation_jobs" USING "btree" ("session_id", "created_at");



CREATE INDEX "idx_marketing_generation_jobs_sweeper" ON "public"."marketing_generation_jobs" USING "btree" ("expires_at") WHERE ("job_status" = ANY (ARRAY['pending'::"text", 'processing'::"text", 'finalizing'::"text"]));



CREATE INDEX "idx_marketing_generation_references_organization_id" ON "public"."marketing_generation_references" USING "btree" ("organization_id");



CREATE INDEX "idx_marketing_generation_references_property_created" ON "public"."marketing_generation_references" USING "btree" ("property_id", "created_at" DESC);



CREATE INDEX "idx_marketing_generation_references_prune" ON "public"."marketing_generation_references" USING "btree" (COALESCE("last_used_at", "created_at"));



CREATE INDEX "idx_marketing_plan_items_property_scheduled" ON "public"."marketing_plan_items" USING "btree" ("property_id", "scheduled_for");



CREATE INDEX "idx_marketing_plan_items_status_scheduled" ON "public"."marketing_plan_items" USING "btree" ("status", "scheduled_for");



CREATE INDEX "idx_marketing_planner_settings_org" ON "public"."marketing_planner_settings" USING "btree" ("organization_id");



CREATE INDEX "idx_marketing_plans_property_created" ON "public"."marketing_plans" USING "btree" ("property_id", "created_at" DESC);



CREATE INDEX "idx_marketing_post_metrics_plan_item" ON "public"."marketing_post_metrics" USING "btree" ("plan_item_id", "captured_at" DESC);



CREATE INDEX "idx_marketing_publications_connection_id" ON "public"."marketing_publications" USING "btree" ("connection_id");



CREATE INDEX "idx_marketing_publications_due" ON "public"."marketing_publications" USING "btree" ("next_attempt_at") WHERE ("status" = 'scheduled'::"text");



CREATE INDEX "idx_marketing_publications_org_status" ON "public"."marketing_publications" USING "btree" ("organization_id", "status");



CREATE INDEX "idx_marketing_publications_plan_item" ON "public"."marketing_publications" USING "btree" ("plan_item_id");



CREATE INDEX "idx_marketing_publications_property_created" ON "public"."marketing_publications" USING "btree" ("property_id", "created_at" DESC);



CREATE INDEX "idx_marketing_templates_deleted" ON "public"."marketing_templates" USING "btree" ("property_id", "deleted_at") WHERE ("deleted_at" IS NOT NULL);



CREATE INDEX "idx_marketing_templates_group" ON "public"."marketing_templates" USING "btree" ("group_id") WHERE ("group_id" IS NOT NULL);



CREATE INDEX "idx_marketing_templates_library" ON "public"."marketing_templates" USING "btree" ("property_id", "content_type", "kind", "theme_key", "updated_at" DESC) WHERE ("deleted_at" IS NULL);



CREATE INDEX "idx_marketing_templates_org_id" ON "public"."marketing_templates" USING "btree" ("organization_id");



CREATE INDEX "idx_marketing_templates_property_id" ON "public"."marketing_templates" USING "btree" ("property_id");



CREATE INDEX "idx_marketing_templates_property_theme" ON "public"."marketing_templates" USING "btree" ("property_id", "theme_key");



CREATE INDEX "idx_marketing_themes_property_id" ON "public"."marketing_themes" USING "btree" ("property_id", "created_at");



CREATE INDEX "idx_marketing_trend_manual_topics_active" ON "public"."marketing_trend_manual_topics" USING "btree" ("active_from", "active_to");



CREATE UNIQUE INDEX "idx_marketing_trend_runs_published_date" ON "public"."marketing_trend_runs" USING "btree" ("run_date") WHERE ("status" = 'published'::"text");



CREATE INDEX "idx_marketing_trend_runs_status_date" ON "public"."marketing_trend_runs" USING "btree" ("status", "run_date" DESC);



CREATE INDEX "idx_marketing_trend_topics_key" ON "public"."marketing_trend_topics" USING "btree" ("topic_key");



CREATE UNIQUE INDEX "idx_marketing_trend_topics_run_window_rank" ON "public"."marketing_trend_topics" USING "btree" ("run_id", "window", "rank");



CREATE INDEX "idx_meta_sync_state_due" ON "public"."meta_sync_state" USING "btree" ("next_run_at") WHERE (("import_completed_at" IS NULL) OR ("next_run_at" IS NOT NULL));



CREATE INDEX "idx_meta_webhook_events_due" ON "public"."meta_webhook_events" USING "btree" ("status", "next_attempt_at") WHERE ("status" = ANY (ARRAY['pending'::"text", 'retry'::"text"]));



CREATE INDEX "idx_meta_webhook_events_org_received" ON "public"."meta_webhook_events" USING "btree" ("organization_id", "received_at" DESC);



CREATE INDEX "idx_notification_reads_notification_id" ON "public"."notification_reads" USING "btree" ("notification_id");



CREATE INDEX "idx_notification_reads_user_notification" ON "public"."notification_reads" USING "btree" ("user_id", "notification_id");



CREATE INDEX "idx_notifications_booking_id" ON "public"."notifications" USING "btree" ("booking_id") WHERE ("booking_id" IS NOT NULL);



CREATE INDEX "idx_notifications_conversation_id" ON "public"."notifications" USING "btree" ("conversation_id") WHERE ("conversation_id" IS NOT NULL);



CREATE INDEX "idx_notifications_org_created" ON "public"."notifications" USING "btree" ("organization_id", "created_at" DESC);



CREATE INDEX "idx_notifications_parking_created" ON "public"."notifications" USING "btree" ("parking_id", "created_at" DESC) WHERE ("parking_id" IS NOT NULL);



CREATE INDEX "idx_notifications_property_created" ON "public"."notifications" USING "btree" ("property_id", "created_at" DESC) WHERE ("property_id" IS NOT NULL);



CREATE INDEX "idx_ops_reports_generated_at" ON "public"."ops_reports" USING "btree" ("generated_at" DESC);



CREATE INDEX "idx_org_billing_ledger_org" ON "public"."org_billing_ledger" USING "btree" ("organization_id", "created_at" DESC);



CREATE INDEX "idx_org_billing_notifications_unsent" ON "public"."org_billing_notifications" USING "btree" ("created_at") WHERE ("sent_at" IS NULL);



CREATE INDEX "idx_org_payment_transactions_org" ON "public"."org_payment_transactions" USING "btree" ("organization_id", "created_at" DESC);



CREATE INDEX "idx_org_payment_transactions_org_subscription_id" ON "public"."org_payment_transactions" USING "btree" ("org_subscription_id") WHERE ("org_subscription_id" IS NOT NULL);



CREATE INDEX "idx_org_payment_transactions_pending_sweep" ON "public"."org_payment_transactions" USING "btree" ("created_at") WHERE ("status" = 'pending'::"text");



CREATE INDEX "idx_org_payment_transactions_plan_id" ON "public"."org_payment_transactions" USING "btree" ("plan_id");



CREATE INDEX "idx_org_payment_transactions_provider_payment" ON "public"."org_payment_transactions" USING "btree" ("provider_payment_id") WHERE ("provider_payment_id" IS NOT NULL);



CREATE INDEX "idx_org_payment_transactions_provider_ref" ON "public"."org_payment_transactions" USING "btree" ("provider_reference") WHERE ("provider_reference" IS NOT NULL);



CREATE INDEX "idx_org_payment_transactions_unapplied" ON "public"."org_payment_transactions" USING "btree" ("created_at" DESC) WHERE (("status" = 'paid'::"text") AND ("applied" = false));



CREATE INDEX "idx_org_settings_organization_id" ON "public"."org_settings" USING "btree" ("organization_id");



CREATE INDEX "idx_org_subscription_events_new_plan_id" ON "public"."org_subscription_events" USING "btree" ("new_plan_id") WHERE ("new_plan_id" IS NOT NULL);



CREATE INDEX "idx_org_subscription_events_previous_plan_id" ON "public"."org_subscription_events" USING "btree" ("previous_plan_id") WHERE ("previous_plan_id" IS NOT NULL);



CREATE INDEX "idx_org_subscription_events_property_id" ON "public"."org_subscription_events" USING "btree" ("property_id") WHERE ("property_id" IS NOT NULL);



CREATE INDEX "idx_org_subscription_events_subscription" ON "public"."org_subscription_events" USING "btree" ("org_subscription_id", "created_at" DESC);



CREATE INDEX "idx_org_subscription_properties_subscription" ON "public"."org_subscription_properties" USING "btree" ("org_subscription_id");



CREATE INDEX "idx_org_subscriptions_billing_sweep" ON "public"."org_subscriptions" USING "btree" ("current_period_end") WHERE ("status" = ANY (ARRAY['active'::"text", 'trialing'::"text", 'past_due'::"text", 'suspended'::"text"]));



CREATE INDEX "idx_org_subscriptions_plan" ON "public"."org_subscriptions" USING "btree" ("plan_id");



CREATE INDEX "idx_org_subscriptions_reward_expiry" ON "public"."org_subscriptions" USING "btree" ("current_period_end") WHERE (("status" = 'trialing'::"text") AND ("source" = 'reward'::"text"));



CREATE INDEX "idx_organization_custom_roles_organization_id" ON "public"."organization_custom_roles" USING "btree" ("organization_id");



CREATE INDEX "idx_organization_invitations_org_status" ON "public"."organization_invitations" USING "btree" ("organization_id", "status");



CREATE INDEX "idx_organization_invitations_token" ON "public"."organization_invitations" USING "btree" ("token");



CREATE INDEX "idx_organization_members_org_status" ON "public"."organization_members" USING "btree" ("organization_id", "status");



CREATE INDEX "idx_organization_members_user_id" ON "public"."organization_members" USING "btree" ("user_id");



CREATE INDEX "idx_organizations_owner_id" ON "public"."organizations" USING "btree" ("owner_id");



CREATE INDEX "idx_parking_custom_roles_parking_id" ON "public"."parking_custom_roles" USING "btree" ("parking_id");



CREATE INDEX "idx_parking_invitations_parking_status" ON "public"."parking_invitations" USING "btree" ("parking_id", "status");



CREATE INDEX "idx_parking_invitations_token" ON "public"."parking_invitations" USING "btree" ("token");



CREATE INDEX "idx_parking_members_parking_status" ON "public"."parking_members" USING "btree" ("parking_id", "status");



CREATE INDEX "idx_parking_members_user_id" ON "public"."parking_members" USING "btree" ("user_id");



CREATE INDEX "idx_parking_payment_transactions_booking" ON "public"."parking_payment_transactions" USING "btree" ("booking_id", "created_at" DESC);



CREATE INDEX "idx_parking_payment_transactions_organization_id" ON "public"."parking_payment_transactions" USING "btree" ("organization_id");



CREATE INDEX "idx_parking_payment_transactions_parking_id" ON "public"."parking_payment_transactions" USING "btree" ("parking_id");



CREATE INDEX "idx_parking_payment_transactions_provider_ref" ON "public"."parking_payment_transactions" USING "btree" ("provider_reference") WHERE ("provider_reference" IS NOT NULL);



CREATE UNIQUE INDEX "idx_parkings_direct_booking_token" ON "public"."parkings" USING "btree" ("direct_booking_token") WHERE ("direct_booking_token" IS NOT NULL);



CREATE INDEX "idx_plan_price_migrations_plan" ON "public"."plan_price_migrations" USING "btree" ("plan_id", "effective_on" DESC) WHERE ("canceled_at" IS NULL);



CREATE INDEX "idx_processed_emails_booking_id" ON "public"."processed_emails" USING "btree" ("booking_id");



CREATE INDEX "idx_processed_emails_processed_at" ON "public"."processed_emails" USING "btree" ("processed_at" DESC);



CREATE INDEX "idx_processed_emails_status" ON "public"."processed_emails" USING "btree" ("status");



CREATE INDEX "idx_properties_org_lifecycle" ON "public"."properties" USING "btree" ("organization_id", "status", "inactive_reason");



CREATE INDEX "idx_properties_organization_id" ON "public"."properties" USING "btree" ("organization_id");



CREATE UNIQUE INDEX "idx_property_analytics_reviews_latest" ON "public"."property_analytics_reviews" USING "btree" ("property_id") WHERE "is_latest";



CREATE INDEX "idx_property_analytics_reviews_organization_id" ON "public"."property_analytics_reviews" USING "btree" ("organization_id");



CREATE INDEX "idx_property_analytics_reviews_property_generated" ON "public"."property_analytics_reviews" USING "btree" ("property_id", "generated_at" DESC);



CREATE INDEX "idx_property_cancellation_policy_versions_property" ON "public"."property_cancellation_policy_versions" USING "btree" ("property_id", "created_at" DESC);



CREATE INDEX "idx_property_custom_roles_property_id" ON "public"."property_custom_roles" USING "btree" ("property_id");



CREATE INDEX "idx_property_invitations_property_status" ON "public"."property_invitations" USING "btree" ("property_id", "status");



CREATE INDEX "idx_property_invitations_token" ON "public"."property_invitations" USING "btree" ("token");



CREATE INDEX "idx_property_members_property_status" ON "public"."property_members" USING "btree" ("property_id", "status");



CREATE INDEX "idx_property_members_user_id" ON "public"."property_members" USING "btree" ("user_id");



CREATE INDEX "idx_property_page_views_campaign" ON "public"."property_page_views" USING "btree" ("property_id", "utm_campaign", "viewed_at");



CREATE INDEX "idx_property_page_views_property_viewed" ON "public"."property_page_views" USING "btree" ("property_id", "viewed_at" DESC);



CREATE INDEX "idx_property_settings_copy_log_org_created" ON "public"."property_settings_copy_log" USING "btree" ("organization_id", "created_at" DESC);



CREATE INDEX "idx_property_settings_copy_log_source_created" ON "public"."property_settings_copy_log" USING "btree" ("source_property_id", "created_at" DESC);



CREATE INDEX "idx_property_smart_pricing_recommendations_run_id" ON "public"."property_smart_pricing_recommendations" USING "btree" ("run_id") WHERE ("run_id" IS NOT NULL);



CREATE INDEX "idx_push_subscriptions_user" ON "public"."push_subscriptions" USING "btree" ("user_id") WHERE ("disabled_at" IS NULL);



CREATE INDEX "idx_query_cache_expires_at" ON "public"."query_cache" USING "btree" ("expires_at");



CREATE INDEX "idx_query_cache_scope_org_id" ON "public"."query_cache" USING "btree" ("scope_org_id") WHERE ("scope_org_id" IS NOT NULL);



CREATE INDEX "idx_query_cache_scope_parking_id" ON "public"."query_cache" USING "btree" ("scope_parking_id") WHERE ("scope_parking_id" IS NOT NULL);



CREATE INDEX "idx_query_cache_scope_property_id" ON "public"."query_cache" USING "btree" ("scope_property_id") WHERE ("scope_property_id" IS NOT NULL);



CREATE INDEX "idx_rate_limit_blocks_identity" ON "public"."rate_limit_blocks" USING "btree" ("identity");



CREATE INDEX "idx_request_idempotency_expires" ON "public"."request_idempotency" USING "btree" ("expires_at");



CREATE INDEX "idx_request_rate_limits_window_start" ON "public"."request_rate_limits" USING "btree" ("window_start");



CREATE INDEX "idx_review_automation_rules_enabled" ON "public"."review_automation_rules" USING "btree" ("property_id") WHERE "enabled";



CREATE INDEX "idx_review_automation_rules_org" ON "public"."review_automation_rules" USING "btree" ("organization_id");



CREATE INDEX "idx_review_reports_review" ON "public"."review_reports" USING "btree" ("review_kind", "review_id");



CREATE INDEX "idx_review_reports_status_created" ON "public"."review_reports" USING "btree" ("status", "created_at" DESC);



CREATE INDEX "idx_settings_verification_challenges_open" ON "public"."settings_verification_challenges" USING "btree" ("id") WHERE ("consumed_at" IS NULL);



CREATE INDEX "idx_settings_verification_challenges_rate" ON "public"."settings_verification_challenges" USING "btree" ("requested_by", "organization_id", "created_at" DESC);



CREATE INDEX "idx_social_channel_connections_org_status" ON "public"."social_channel_connections" USING "btree" ("organization_id", "status");



CREATE INDEX "idx_social_channel_connections_parking" ON "public"."social_channel_connections" USING "btree" ("parking_id") WHERE ("parking_id" IS NOT NULL);



CREATE INDEX "idx_social_channel_connections_property" ON "public"."social_channel_connections" USING "btree" ("property_id") WHERE ("property_id" IS NOT NULL);



CREATE INDEX "idx_social_conversations_ai_handoff" ON "public"."social_conversations" USING "btree" ("organization_id", "ai_handoff_at" DESC) WHERE ("ai_handoff_at" IS NOT NULL);



CREATE INDEX "idx_social_conversations_booking_id" ON "public"."social_conversations" USING "btree" ("booking_id") WHERE ("booking_id" IS NOT NULL);



CREATE INDEX "idx_social_conversations_connection_id" ON "public"."social_conversations" USING "btree" ("connection_id");



CREATE INDEX "idx_social_conversations_connection_last_message" ON "public"."social_conversations" USING "btree" ("connection_id", "last_message_at" DESC, "id");



CREATE INDEX "idx_social_conversations_org_last_message" ON "public"."social_conversations" USING "btree" ("organization_id", "last_message_at" DESC);



CREATE INDEX "idx_social_conversations_org_platform_last_message" ON "public"."social_conversations" USING "btree" ("organization_id", "platform", "last_message_at" DESC);



CREATE INDEX "idx_social_conversations_org_reply_status" ON "public"."social_conversations" USING "btree" ("organization_id", "reply_status");



CREATE INDEX "idx_social_conversations_org_unread" ON "public"."social_conversations" USING "btree" ("organization_id", "unread_count") WHERE ("unread_count" > 0);



CREATE INDEX "idx_social_conversations_org_updated" ON "public"."social_conversations" USING "btree" ("organization_id", "updated_at");



CREATE INDEX "idx_social_conversations_parking_web" ON "public"."social_conversations" USING "btree" ("parking_id") WHERE (("platform" = 'web'::"text") AND ("parking_id" IS NOT NULL));



CREATE INDEX "idx_social_conversations_web_guest_unread" ON "public"."social_conversations" USING "btree" ("guest_user_id", "guest_unread_count") WHERE (("platform" = 'web'::"text") AND ("guest_unread_count" > 0));



CREATE INDEX "idx_social_messages_conversation_active" ON "public"."social_messages" USING "btree" ("conversation_id", "sent_at") WHERE ("deleted_at" IS NULL);



CREATE INDEX "idx_social_messages_conversation_sent" ON "public"."social_messages" USING "btree" ("conversation_id", "sent_at");



CREATE INDEX "idx_social_messages_conversation_updated" ON "public"."social_messages" USING "btree" ("conversation_id", "updated_at", "id");



CREATE INDEX "idx_social_messages_organization_id" ON "public"."social_messages" USING "btree" ("organization_id", "sent_at" DESC);



CREATE INDEX "idx_social_reply_templates_org" ON "public"."social_reply_templates" USING "btree" ("organization_id", "sort_order");



CREATE INDEX "idx_social_reply_templates_parking" ON "public"."social_reply_templates" USING "btree" ("parking_id", "sort_order") WHERE ("parking_id" IS NOT NULL);



CREATE INDEX "idx_super_admin_audit_actor" ON "public"."super_admin_audit_events" USING "btree" ("actor_email", "created_at" DESC);



CREATE INDEX "idx_super_admin_audit_created" ON "public"."super_admin_audit_events" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_super_admin_audit_target" ON "public"."super_admin_audit_events" USING "btree" ("target_type", "target_id", "created_at" DESC);



CREATE INDEX "idx_super_admin_verification_challenges_open" ON "public"."super_admin_verification_challenges" USING "btree" ("id") WHERE ("consumed_at" IS NULL);



CREATE INDEX "idx_super_admin_verification_challenges_rate" ON "public"."super_admin_verification_challenges" USING "btree" ("requested_by", "created_at" DESC);



CREATE INDEX "idx_superhost_assessment_runs_org_assessed" ON "public"."superhost_assessment_runs" USING "btree" ("organization_id", "assessed_at" DESC);



CREATE INDEX "idx_support_ticket_messages_ticket_id" ON "public"."support_ticket_messages" USING "btree" ("ticket_id", "created_at");



CREATE INDEX "idx_support_tickets_channel_created" ON "public"."support_tickets" USING "btree" ("channel", "created_at" DESC);



CREATE INDEX "idx_support_tickets_org_created" ON "public"."support_tickets" USING "btree" ("organization_id", "created_at" DESC);



CREATE INDEX "idx_support_tickets_org_status" ON "public"."support_tickets" USING "btree" ("organization_id", "status");



CREATE INDEX "idx_support_tickets_parking_id" ON "public"."support_tickets" USING "btree" ("parking_id") WHERE ("parking_id" IS NOT NULL);



CREATE INDEX "idx_support_tickets_property_id" ON "public"."support_tickets" USING "btree" ("property_id") WHERE ("property_id" IS NOT NULL);



CREATE INDEX "idx_support_tickets_submitter_created" ON "public"."support_tickets" USING "btree" ("submitted_by_user_id", "created_at" DESC);



CREATE INDEX "idx_telegram_admin_notification_log_booking_id" ON "public"."telegram_admin_notification_log" USING "btree" ("booking_id");



CREATE INDEX "idx_telegram_admin_notification_log_sent_at" ON "public"."telegram_admin_notification_log" USING "btree" ("sent_at" DESC);



CREATE INDEX "idx_telegram_message_log_created" ON "public"."telegram_message_log" USING "btree" ("created_at");



CREATE INDEX "idx_telegram_message_log_parking_created" ON "public"."telegram_message_log" USING "btree" ("parking_id", "created_at" DESC) WHERE ("parking_id" IS NOT NULL);



CREATE INDEX "idx_telegram_message_log_property_created" ON "public"."telegram_message_log" USING "btree" ("property_id", "created_at" DESC) WHERE ("property_id" IS NOT NULL);



CREATE INDEX "idx_telegram_staff_notification_log_booking_id" ON "public"."telegram_staff_notification_log" USING "btree" ("booking_id");



CREATE INDEX "idx_telegram_staff_notification_log_sent_at" ON "public"."telegram_staff_notification_log" USING "btree" ("sent_at" DESC);



CREATE INDEX "idx_voice_receptionist_sessions_active" ON "public"."voice_receptionist_sessions" USING "btree" ("property_id", "last_activity_at") WHERE ("status" = ANY (ARRAY['reserved'::"text", 'connecting'::"text", 'active'::"text", 'ending'::"text"]));



CREATE INDEX "idx_voice_receptionist_sessions_guest_started" ON "public"."voice_receptionist_sessions" USING "btree" ("guest_user_id", "started_at" DESC);



CREATE INDEX "idx_voice_receptionist_sessions_property_open" ON "public"."voice_receptionist_sessions" USING "btree" ("property_id") WHERE ("ended_at" IS NULL);



CREATE INDEX "idx_voice_receptionist_sessions_property_started" ON "public"."voice_receptionist_sessions" USING "btree" ("property_id", "started_at" DESC);



CREATE INDEX "idx_voice_receptionist_start_attempts_guest_created" ON "public"."voice_receptionist_start_attempts" USING "btree" ("guest_user_id", "created_at" DESC);



CREATE INDEX "idx_voice_receptionist_start_attempts_property_created" ON "public"."voice_receptionist_start_attempts" USING "btree" ("property_id", "created_at" DESC);



CREATE INDEX "idx_voice_receptionist_tool_metrics_created" ON "public"."voice_receptionist_tool_metrics" USING "btree" ("created_at" DESC);



CREATE INDEX "marketing_media_assets_failed_created_idx" ON "public"."marketing_media_assets" USING "btree" ("created_at") WHERE ("status" = 'failed'::"text");



CREATE INDEX "marketing_media_assets_pending_created_idx" ON "public"."marketing_media_assets" USING "btree" ("status", "created_at") WHERE ("status" = 'pending'::"text");



CREATE UNIQUE INDEX "marketing_media_assets_property_hash_key" ON "public"."marketing_media_assets" USING "btree" ("property_id", "content_hash") WHERE (("status" = 'ready'::"text") AND ("content_hash" IS NOT NULL));



CREATE INDEX "marketing_media_assets_property_kind_status_idx" ON "public"."marketing_media_assets" USING "btree" ("property_id", "kind", "status");



CREATE INDEX "marketing_media_assets_property_status_created_idx" ON "public"."marketing_media_assets" USING "btree" ("property_id", "status", "created_at" DESC);



CREATE INDEX "marketing_media_assets_status_purge_idx" ON "public"."marketing_media_assets" USING "btree" ("status", "purge_after");



CREATE UNIQUE INDEX "marketing_media_assets_storage_path_key" ON "public"."marketing_media_assets" USING "btree" ("bucket", "storage_path");



CREATE UNIQUE INDEX "notifications_type_dedupe_key_unique" ON "public"."notifications" USING "btree" ("type", "dedupe_key") WHERE ("dedupe_key" IS NOT NULL);



CREATE UNIQUE INDEX "org_billing_ledger_txn_kind_idx" ON "public"."org_billing_ledger" USING "btree" ("transaction_id", "kind") WHERE ("transaction_id" IS NOT NULL);



CREATE UNIQUE INDEX "org_billing_notifications_once_idx" ON "public"."org_billing_notifications" USING "btree" ("organization_id", "kind", "period_key");



CREATE UNIQUE INDEX "org_payment_transactions_idempotency_idx" ON "public"."org_payment_transactions" USING "btree" ("organization_id", "idempotency_key") WHERE ("idempotency_key" IS NOT NULL);



CREATE UNIQUE INDEX "org_payment_transactions_one_pending_per_org_idx" ON "public"."org_payment_transactions" USING "btree" ("organization_id") WHERE ("status" = 'pending'::"text");



CREATE UNIQUE INDEX "org_payment_transactions_receipt_number_idx" ON "public"."org_payment_transactions" USING "btree" ("receipt_number") WHERE ("receipt_number" IS NOT NULL);



CREATE UNIQUE INDEX "org_subscription_properties_property_unique" ON "public"."org_subscription_properties" USING "btree" ("property_id");



CREATE UNIQUE INDEX "org_subscriptions_one_live_per_org_idx" ON "public"."org_subscriptions" USING "btree" ("organization_id") WHERE ("status" = ANY (ARRAY['active'::"text", 'trialing'::"text", 'past_due'::"text", 'suspended'::"text"]));



CREATE UNIQUE INDEX "organization_custom_roles_org_name_lower_unique" ON "public"."organization_custom_roles" USING "btree" ("organization_id", "lower"(TRIM(BOTH FROM "name")));



CREATE UNIQUE INDEX "organization_invitations_pending_org_email_unique" ON "public"."organization_invitations" USING "btree" ("organization_id", "lower"(TRIM(BOTH FROM "email"))) WHERE ("status" = 'pending'::"text");



CREATE UNIQUE INDEX "organization_members_org_user_unique" ON "public"."organization_members" USING "btree" ("organization_id", "user_id");



CREATE UNIQUE INDEX "organizations_name_lower_unique" ON "public"."organizations" USING "btree" ("lower"(TRIM(BOTH FROM "name")));



CREATE UNIQUE INDEX "organizations_single_test_tenant" ON "public"."organizations" USING "btree" ("is_test") WHERE "is_test";



COMMENT ON INDEX "public"."organizations_single_test_tenant" IS 'Enforces at most one synthetic test tenant. See docs/architecture/test-tenant.md.';



CREATE INDEX "parking_blocked_dates_parking_range_idx" ON "public"."parking_blocked_dates" USING "btree" ("parking_id", "start_date", "end_date");



CREATE INDEX "parking_booking_broadcasts_booking_batch_idx" ON "public"."parking_booking_broadcasts" USING "btree" ("booking_id", "batch_number", "response");



CREATE INDEX "parking_booking_broadcasts_booking_response_idx" ON "public"."parking_booking_broadcasts" USING "btree" ("booking_id", "response");



CREATE INDEX "parking_booking_broadcasts_parking_pending_idx" ON "public"."parking_booking_broadcasts" USING "btree" ("parking_id") WHERE ("response" = 'pending'::"text");



CREATE UNIQUE INDEX "parking_custom_roles_parking_name_lower_unique" ON "public"."parking_custom_roles" USING "btree" ("parking_id", "lower"(TRIM(BOTH FROM "name")));



CREATE UNIQUE INDEX "parking_invitations_pending_parking_email_unique" ON "public"."parking_invitations" USING "btree" ("parking_id", "lower"(TRIM(BOTH FROM "email"))) WHERE ("status" = 'pending'::"text");



CREATE UNIQUE INDEX "parking_members_parking_user_unique" ON "public"."parking_members" USING "btree" ("parking_id", "user_id");



CREATE UNIQUE INDEX "parking_payment_transactions_one_pending_per_booking_idx" ON "public"."parking_payment_transactions" USING "btree" ("booking_id") WHERE ("status" = 'pending'::"text");



CREATE INDEX "parking_pricing_date_overrides_parking_date_idx" ON "public"."parking_pricing_date_overrides" USING "btree" ("parking_id", "pricing_date");



CREATE INDEX "parkings_accepted_vehicle_types_gin_idx" ON "public"."parkings" USING "gin" ("accepted_vehicle_types");



CREATE INDEX "parkings_name_trgm_idx" ON "public"."parkings" USING "gin" ("name" "extensions"."gin_trgm_ops");



CREATE INDEX "parkings_organization_id_idx" ON "public"."parkings" USING "btree" ("organization_id");



CREATE INDEX "parkings_residence_name_trgm_idx" ON "public"."parkings" USING "gin" ("residence_name" "extensions"."gin_trgm_ops");



CREATE INDEX "parkings_slug_idx" ON "public"."parkings" USING "btree" ("slug");



CREATE INDEX "parkings_status_idx" ON "public"."parkings" USING "btree" ("status");



CREATE INDEX "parkings_status_parking_type_idx" ON "public"."parkings" USING "btree" ("status", "parking_type") WHERE ("status" = 'ACTIVE'::"text");



CREATE INDEX "parkings_status_tower_idx" ON "public"."parkings" USING "btree" ("status", "tower") WHERE ("status" = 'ACTIVE'::"text");



CREATE INDEX "parkings_tower_trgm_idx" ON "public"."parkings" USING "gin" ("tower" "extensions"."gin_trgm_ops");



CREATE UNIQUE INDEX "pricing_plans_one_default_idx" ON "public"."pricing_plans" USING "btree" ("is_default") WHERE ("is_default" = true);



CREATE INDEX "properties_city_trgm_idx" ON "public"."properties" USING "gin" ("city" "extensions"."gin_trgm_ops");



CREATE INDEX "properties_name_trgm_idx" ON "public"."properties" USING "gin" ("name" "extensions"."gin_trgm_ops");



CREATE UNIQUE INDEX "properties_organization_name_lower_unique" ON "public"."properties" USING "btree" ("organization_id", "lower"("btrim"("name")));



COMMENT ON INDEX "public"."properties_organization_name_lower_unique" IS 'Property names must be unique per organization (case-insensitive, trimmed).';



CREATE INDEX "properties_residence_name_trgm_idx" ON "public"."properties" USING "gin" ("residence_name" "extensions"."gin_trgm_ops");



CREATE INDEX "properties_status_city_idx" ON "public"."properties" USING "btree" ("status", "city") WHERE ("status" = 'ACTIVE'::"text");



CREATE INDEX "properties_status_created_at_idx" ON "public"."properties" USING "btree" ("status", "created_at" DESC) WHERE ("status" = 'ACTIVE'::"text");



CREATE INDEX "properties_status_type_idx" ON "public"."properties" USING "btree" ("status", "type") WHERE ("status" = 'ACTIVE'::"text");



CREATE UNIQUE INDEX "properties_tower_unit_active_unique" ON "public"."properties" USING "btree" ("lower"("tower"), "unit_number") WHERE (("status" = 'ACTIVE'::"text") AND ("tower" IS NOT NULL) AND ("unit_number" IS NOT NULL));



COMMENT ON INDEX "public"."properties_tower_unit_active_unique" IS 'At most one ACTIVE property per Azure tower + unit; INACTIVE duplicates allowed for succession.';



CREATE INDEX "property_blocked_dates_feed_idx" ON "public"."property_blocked_dates" USING "btree" ("feed_id") WHERE ("feed_id" IS NOT NULL);



CREATE UNIQUE INDEX "property_blocked_dates_feed_uid_key" ON "public"."property_blocked_dates" USING "btree" ("feed_id", "external_uid") WHERE ("feed_id" IS NOT NULL);



CREATE INDEX "property_blocked_dates_property_range_idx" ON "public"."property_blocked_dates" USING "btree" ("property_id", "start_date", "end_date");



CREATE UNIQUE INDEX "property_calendar_export_token_key" ON "public"."property_calendar_export" USING "btree" ("token");



CREATE INDEX "property_calendar_feeds_property_idx" ON "public"."property_calendar_feeds" USING "btree" ("property_id") WHERE "is_active";



CREATE INDEX "property_calendar_feeds_sweep_idx" ON "public"."property_calendar_feeds" USING "btree" ("last_attempted_at" NULLS FIRST) WHERE "is_active";



CREATE UNIQUE INDEX "property_custom_roles_property_name_lower_unique" ON "public"."property_custom_roles" USING "btree" ("property_id", "lower"(TRIM(BOTH FROM "name")));



CREATE UNIQUE INDEX "property_invitations_pending_property_email_unique" ON "public"."property_invitations" USING "btree" ("property_id", "lower"(TRIM(BOTH FROM "email"))) WHERE ("status" = 'pending'::"text");



CREATE UNIQUE INDEX "property_members_property_user_unique" ON "public"."property_members" USING "btree" ("property_id", "user_id");



CREATE INDEX "property_pricing_date_overrides_property_date_idx" ON "public"."property_pricing_date_overrides" USING "btree" ("property_id", "pricing_date");



CREATE INDEX "property_smart_pricing_recommendations_applied_idx" ON "public"."property_smart_pricing_recommendations" USING "btree" ("property_id", "applied", "pricing_date");



CREATE INDEX "property_smart_pricing_runs_property_created_idx" ON "public"."property_smart_pricing_runs" USING "btree" ("property_id", "created_at" DESC);



CREATE INDEX "property_template_contents_folder_id_idx" ON "public"."property_template_contents" USING "btree" ("folder_id");



CREATE INDEX "property_template_contents_property_id_idx" ON "public"."property_template_contents" USING "btree" ("property_id");



CREATE INDEX "property_template_folders_property_id_idx" ON "public"."property_template_folders" USING "btree" ("property_id", "position", "created_at");



CREATE UNIQUE INDEX "property_template_folders_property_name_unique" ON "public"."property_template_folders" USING "btree" ("property_id", "lower"("btrim"("name")));



CREATE INDEX "public_listing_search_amenities_idx" ON "public"."public_listing_search" USING "gin" ("amenity_ids");



CREATE INDEX "public_listing_search_city_trgm_idx" ON "public"."public_listing_search" USING "gin" ("city" "extensions"."gin_trgm_ops");



CREATE INDEX "public_listing_search_created_idx" ON "public"."public_listing_search" USING "btree" ("family", "created_at" DESC, "id");



CREATE INDEX "public_listing_search_lat_idx" ON "public"."public_listing_search" USING "btree" ("family", "lat") WHERE ("lat" IS NOT NULL);



CREATE INDEX "public_listing_search_name_trgm_idx" ON "public"."public_listing_search" USING "gin" ("name" "extensions"."gin_trgm_ops");



CREATE INDEX "public_listing_search_place_idx" ON "public"."public_listing_search" USING "btree" ("family", "place_slug");



CREATE INDEX "public_listing_search_price_idx" ON "public"."public_listing_search" USING "btree" ("family", "price");



CREATE INDEX "public_listing_search_residence_idx" ON "public"."public_listing_search" USING "btree" ("family", "residence_key");



CREATE INDEX "public_listing_search_residence_trgm_idx" ON "public"."public_listing_search" USING "gin" ("residence_name" "extensions"."gin_trgm_ops");



CREATE INDEX "public_page_configs_property_id_idx" ON "public"."public_page_configs" USING "btree" ("property_id");



CREATE UNIQUE INDEX "social_channel_connections_meta_page_connected_unique" ON "public"."social_channel_connections" USING "btree" ("meta_page_id") WHERE (("platform" = 'facebook'::"text") AND ("status" = 'connected'::"text") AND ("meta_page_id" IS NOT NULL));



CREATE UNIQUE INDEX "social_channel_connections_org_default_facebook_connected" ON "public"."social_channel_connections" USING "btree" ("organization_id") WHERE (("platform" = 'facebook'::"text") AND ("property_id" IS NULL) AND ("parking_id" IS NULL) AND ("status" = 'connected'::"text"));



CREATE UNIQUE INDEX "social_channel_connections_org_platform_external_unique" ON "public"."social_channel_connections" USING "btree" ("organization_id", "platform", "external_account_id");



CREATE UNIQUE INDEX "social_channel_connections_parking_facebook_connected" ON "public"."social_channel_connections" USING "btree" ("organization_id", "parking_id") WHERE (("platform" = 'facebook'::"text") AND ("parking_id" IS NOT NULL) AND ("status" = 'connected'::"text"));



CREATE UNIQUE INDEX "social_channel_connections_property_facebook_connected" ON "public"."social_channel_connections" USING "btree" ("organization_id", "property_id") WHERE (("platform" = 'facebook'::"text") AND ("property_id" IS NOT NULL) AND ("status" = 'connected'::"text"));



CREATE UNIQUE INDEX "social_conversations_org_platform_thread_unique" ON "public"."social_conversations" USING "btree" ("organization_id", "platform", "external_thread_id");



CREATE UNIQUE INDEX "social_conversations_web_parking_guest_unique" ON "public"."social_conversations" USING "btree" ("parking_id", "guest_user_id") WHERE (("platform" = 'web'::"text") AND ("guest_user_id" IS NOT NULL) AND ("parking_id" IS NOT NULL));



CREATE UNIQUE INDEX "social_conversations_web_property_guest_unique" ON "public"."social_conversations" USING "btree" ("property_id", "guest_user_id") WHERE (("platform" = 'web'::"text") AND ("guest_user_id" IS NOT NULL));



CREATE UNIQUE INDEX "social_inbox_settings_org_default_unique" ON "public"."social_inbox_settings" USING "btree" ("organization_id") WHERE ("parking_id" IS NULL);



CREATE UNIQUE INDEX "social_inbox_settings_org_parking_unique" ON "public"."social_inbox_settings" USING "btree" ("organization_id", "parking_id") WHERE ("parking_id" IS NOT NULL);



CREATE UNIQUE INDEX "social_messages_client_message_id_unique" ON "public"."social_messages" USING "btree" ("client_message_id") WHERE ("client_message_id" IS NOT NULL);



CREATE UNIQUE INDEX "social_messages_external_message_id_unique" ON "public"."social_messages" USING "btree" ("external_message_id");



CREATE UNIQUE INDEX "telegram_admin_settings_parking_id_unique" ON "public"."telegram_admin_settings" USING "btree" ("parking_id") WHERE ("parking_id" IS NOT NULL);



CREATE UNIQUE INDEX "telegram_admin_settings_property_id_unique" ON "public"."telegram_admin_settings" USING "btree" ("property_id") WHERE ("property_id" IS NOT NULL);



CREATE UNIQUE INDEX "telegram_chat_settings_parking_id_unique" ON "public"."telegram_chat_settings" USING "btree" ("parking_id") WHERE ("parking_id" IS NOT NULL);



CREATE UNIQUE INDEX "telegram_delivery_control_parking_unique" ON "public"."telegram_delivery_control" USING "btree" ("parking_id") WHERE ("parking_id" IS NOT NULL);



CREATE UNIQUE INDEX "telegram_delivery_control_property_unique" ON "public"."telegram_delivery_control" USING "btree" ("property_id") WHERE ("property_id" IS NOT NULL);



CREATE UNIQUE INDEX "telegram_finance_settings_parking_id_unique" ON "public"."telegram_finance_settings" USING "btree" ("parking_id") WHERE ("parking_id" IS NOT NULL);



CREATE UNIQUE INDEX "telegram_finance_settings_property_id_unique" ON "public"."telegram_finance_settings" USING "btree" ("property_id") WHERE ("property_id" IS NOT NULL);



CREATE UNIQUE INDEX "telegram_maintenance_settings_parking_id_unique" ON "public"."telegram_maintenance_settings" USING "btree" ("parking_id") WHERE ("parking_id" IS NOT NULL);



CREATE UNIQUE INDEX "telegram_maintenance_settings_property_id_unique" ON "public"."telegram_maintenance_settings" USING "btree" ("property_id") WHERE ("property_id" IS NOT NULL);



CREATE UNIQUE INDEX "telegram_marketing_settings_parking_id_unique" ON "public"."telegram_marketing_settings" USING "btree" ("parking_id") WHERE ("parking_id" IS NOT NULL);



CREATE UNIQUE INDEX "telegram_marketing_settings_property_id_unique" ON "public"."telegram_marketing_settings" USING "btree" ("property_id") WHERE ("property_id" IS NOT NULL);



CREATE UNIQUE INDEX "telegram_staff_settings_parking_id_unique" ON "public"."telegram_staff_settings" USING "btree" ("parking_id") WHERE ("parking_id" IS NOT NULL);



CREATE UNIQUE INDEX "telegram_staff_settings_property_id_unique" ON "public"."telegram_staff_settings" USING "btree" ("property_id") WHERE ("property_id" IS NOT NULL);



CREATE UNIQUE INDEX "uq_marketing_generation_jobs_provider_operation" ON "public"."marketing_generation_jobs" USING "btree" ("provider_operation_name") WHERE ("provider_operation_name" IS NOT NULL);



CREATE UNIQUE INDEX "uq_marketing_plan_items_active_opportunity" ON "public"."marketing_plan_items" USING "btree" ("property_id", "opportunity_key") WHERE (("opportunity_key" IS NOT NULL) AND ("deleted_at" IS NULL) AND ("status" <> ALL (ARRAY['skipped'::"text", 'expired'::"text", 'failed'::"text"])));



CREATE UNIQUE INDEX "uq_marketing_plan_items_short_code" ON "public"."marketing_plan_items" USING "btree" ("short_code");



CREATE OR REPLACE TRIGGER "feature_availability_overrides_updated_at" BEFORE UPDATE ON "public"."feature_availability_overrides" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "guest_submissions_property_live_guard" BEFORE INSERT ON "public"."guest_submissions" FOR EACH ROW EXECUTE FUNCTION "public"."guard_guest_submission_property_live"();



CREATE OR REPLACE TRIGGER "identity_verification_sessions_touch_updated_at" BEFORE UPDATE ON "public"."identity_verification_sessions" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "identity_verifications_touch_updated_at" BEFORE UPDATE ON "public"."identity_verifications" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "marketing_media_assets_updated_at" BEFORE UPDATE ON "public"."marketing_media_assets" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "organizations_test_flag_immutable" BEFORE UPDATE OF "is_test" ON "public"."organizations" FOR EACH ROW EXECUTE FUNCTION "public"."prevent_test_tenant_flag_change"();



CREATE OR REPLACE TRIGGER "parkings_sync_test_flag" BEFORE INSERT OR UPDATE OF "organization_id" ON "public"."parkings" FOR EACH ROW EXECUTE FUNCTION "public"."sync_test_tenant_flag"();



CREATE OR REPLACE TRIGGER "pls_app_settings_sync" AFTER INSERT OR DELETE OR UPDATE OF "property_id", "weekday_nightly_rate", "external_reviews" ON "public"."app_settings" FOR EACH ROW EXECUTE FUNCTION "public"."pls_trg_property_child"();



CREATE OR REPLACE TRIGGER "pls_developments_sync" AFTER INSERT OR DELETE OR UPDATE ON "public"."developments" FOR EACH ROW EXECUTE FUNCTION "public"."pls_trg_developments"();



CREATE OR REPLACE TRIGGER "pls_guest_reviews_sync" AFTER INSERT OR DELETE OR UPDATE OF "property_id", "star_rating", "status", "published_at", "removed_at" ON "public"."guest_reviews" FOR EACH ROW EXECUTE FUNCTION "public"."pls_trg_property_child"();



CREATE OR REPLACE TRIGGER "pls_parking_settings_sync" AFTER INSERT OR DELETE OR UPDATE OF "parking_id", "weekday_nightly_rate" ON "public"."parking_settings" FOR EACH ROW EXECUTE FUNCTION "public"."pls_trg_parking_settings"();



CREATE OR REPLACE TRIGGER "pls_parkings_sync" AFTER INSERT OR DELETE OR UPDATE ON "public"."parkings" FOR EACH ROW EXECUTE FUNCTION "public"."pls_trg_parkings"();



CREATE OR REPLACE TRIGGER "pls_properties_sync" AFTER INSERT OR DELETE OR UPDATE ON "public"."properties" FOR EACH ROW EXECUTE FUNCTION "public"."pls_trg_properties"();



CREATE OR REPLACE TRIGGER "properties_sync_test_flag" BEFORE INSERT OR UPDATE OF "organization_id" ON "public"."properties" FOR EACH ROW EXECUTE FUNCTION "public"."sync_test_tenant_flag"();



CREATE OR REPLACE TRIGGER "record_slug_change" AFTER UPDATE OF "slug" ON "public"."developments" FOR EACH ROW EXECUTE FUNCTION "public"."record_listing_slug_change"('development');



CREATE OR REPLACE TRIGGER "record_slug_change" AFTER UPDATE OF "slug" ON "public"."parkings" FOR EACH ROW EXECUTE FUNCTION "public"."record_listing_slug_change"('parking');



CREATE OR REPLACE TRIGGER "record_slug_change" AFTER UPDATE OF "slug" ON "public"."properties" FOR EACH ROW EXECUTE FUNCTION "public"."record_listing_slug_change"('property');



CREATE OR REPLACE TRIGGER "trg_activity_log_append_only" BEFORE DELETE OR UPDATE ON "public"."activity_log" FOR EACH ROW EXECUTE FUNCTION "public"."activity_log_block_mutation"();



CREATE OR REPLACE TRIGGER "trg_activity_log_broadcast" AFTER INSERT ON "public"."activity_log" FOR EACH ROW EXECUTE FUNCTION "public"."activity_log_broadcast"();



CREATE OR REPLACE TRIGGER "trg_activity_log_delete_net_org" AFTER DELETE ON "public"."organizations" FOR EACH ROW WHEN ((COALESCE(((NULLIF("current_setting"('request.jwt.claims'::"text", true), ''::"text"))::json ->> 'role'::"text"), ''::"text") = ANY (ARRAY['authenticated'::"text", 'anon'::"text"]))) EXECUTE FUNCTION "public"."activity_log_delete_net"();



CREATE OR REPLACE TRIGGER "trg_activity_log_delete_net_parking" AFTER DELETE ON "public"."parkings" FOR EACH ROW WHEN ((COALESCE(((NULLIF("current_setting"('request.jwt.claims'::"text", true), ''::"text"))::json ->> 'role'::"text"), ''::"text") = ANY (ARRAY['authenticated'::"text", 'anon'::"text"]))) EXECUTE FUNCTION "public"."activity_log_delete_net"();



CREATE OR REPLACE TRIGGER "trg_activity_log_delete_net_property" AFTER DELETE ON "public"."properties" FOR EACH ROW WHEN ((COALESCE(((NULLIF("current_setting"('request.jwt.claims'::"text", true), ''::"text"))::json ->> 'role'::"text"), ''::"text") = ANY (ARRAY['authenticated'::"text", 'anon'::"text"]))) EXECUTE FUNCTION "public"."activity_log_delete_net"();



CREATE OR REPLACE TRIGGER "trg_activity_log_guest_submissions" AFTER INSERT OR DELETE OR UPDATE ON "public"."guest_submissions" FOR EACH ROW WHEN ((COALESCE(((NULLIF("current_setting"('request.jwt.claims'::"text", true), ''::"text"))::json ->> 'role'::"text"), ''::"text") = ANY (ARRAY['authenticated'::"text", 'anon'::"text"]))) EXECUTE FUNCTION "public"."activity_log_guest_submissions"();



CREATE OR REPLACE TRIGGER "trg_booking_cancellation_requests_updated_at" BEFORE UPDATE ON "public"."booking_cancellation_requests" FOR EACH ROW EXECUTE FUNCTION "public"."set_booking_cancellation_requests_updated_at"();



CREATE OR REPLACE TRIGGER "trg_booking_refunds_updated_at" BEFORE UPDATE ON "public"."booking_refunds" FOR EACH ROW EXECUTE FUNCTION "public"."set_booking_refunds_updated_at"();



CREATE OR REPLACE TRIGGER "trg_guest_submissions_cancellation_snapshot_immutable" BEFORE UPDATE OF "cancellation_policy_snapshot" ON "public"."guest_submissions" FOR EACH ROW EXECUTE FUNCTION "public"."prevent_cancellation_policy_snapshot_update"();



CREATE OR REPLACE TRIGGER "trg_inbox_conversations_broadcast" AFTER INSERT OR UPDATE ON "public"."social_conversations" FOR EACH ROW EXECUTE FUNCTION "public"."inbox_broadcast"();



CREATE OR REPLACE TRIGGER "trg_inbox_messages_broadcast" AFTER UPDATE ON "public"."social_messages" FOR EACH ROW EXECUTE FUNCTION "public"."inbox_broadcast"();



CREATE OR REPLACE TRIGGER "trg_notifications_push_fanout_ins" AFTER INSERT ON "public"."notifications" FOR EACH ROW EXECUTE FUNCTION "public"."notify_push_fanout"();



CREATE OR REPLACE TRIGGER "trg_notifications_push_fanout_upd" AFTER UPDATE ON "public"."notifications" FOR EACH ROW WHEN (("new"."created_at" IS DISTINCT FROM "old"."created_at")) EXECUTE FUNCTION "public"."notify_push_fanout"();



CREATE OR REPLACE TRIGGER "trg_social_messages_touch" BEFORE UPDATE ON "public"."social_messages" FOR EACH ROW EXECUTE FUNCTION "public"."social_messages_touch_updated_at"();



CREATE OR REPLACE TRIGGER "trg_sync_property_city_from_settings" BEFORE INSERT OR UPDATE OF "settings" ON "public"."properties" FOR EACH ROW EXECUTE FUNCTION "public"."sync_property_city_from_settings"();



CREATE OR REPLACE TRIGGER "update_ai_dashboard_assistant_conversations_updated_at" BEFORE UPDATE ON "public"."ai_dashboard_assistant_conversations" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_ai_dashboard_assistant_global_settings_updated_at" BEFORE UPDATE ON "public"."ai_dashboard_assistant_global_settings" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_ai_dashboard_assistant_org_settings_updated_at" BEFORE UPDATE ON "public"."ai_dashboard_assistant_org_settings" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_ai_limit_profiles_updated_at" BEFORE UPDATE ON "public"."ai_limit_profiles" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_ai_platform_global_settings_updated_at" BEFORE UPDATE ON "public"."ai_platform_global_settings" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_ai_platform_org_credit_wallet_updated_at" BEFORE UPDATE ON "public"."ai_platform_org_credit_wallet" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_ai_platform_org_settings_updated_at" BEFORE UPDATE ON "public"."ai_platform_org_settings" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_ai_platform_property_settings_updated_at" BEFORE UPDATE ON "public"."ai_platform_property_settings" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_ai_voice_receptionist_org_settings_updated_at" BEFORE UPDATE ON "public"."ai_voice_receptionist_org_settings" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_booking_ai_reviews_updated_at" BEFORE UPDATE ON "public"."booking_ai_reviews" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_booking_review_windows_updated_at" BEFORE UPDATE ON "public"."booking_review_windows" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_guest_submissions_updated_at" BEFORE UPDATE ON "public"."guest_submissions" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_help_center_faqs_updated_at" BEFORE UPDATE ON "public"."help_center_faqs" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_host_guest_reviews_updated_at" BEFORE UPDATE ON "public"."host_guest_reviews" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_host_playbook_articles_updated_at" BEFORE UPDATE ON "public"."host_playbook_articles" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_marketing_ai_sessions_updated_at" BEFORE UPDATE ON "public"."marketing_ai_sessions" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_marketing_calendar_events_updated_at" BEFORE UPDATE ON "public"."marketing_calendar_events" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_marketing_generation_jobs_updated_at" BEFORE UPDATE ON "public"."marketing_generation_jobs" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_marketing_generation_references_updated_at" BEFORE UPDATE ON "public"."marketing_generation_references" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_marketing_plan_items_updated_at" BEFORE UPDATE ON "public"."marketing_plan_items" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_marketing_planner_settings_updated_at" BEFORE UPDATE ON "public"."marketing_planner_settings" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_marketing_templates_updated_at" BEFORE UPDATE ON "public"."marketing_templates" FOR EACH ROW EXECUTE FUNCTION "public"."marketing_templates_touch_updated_at"();



CREATE OR REPLACE TRIGGER "update_marketing_themes_updated_at" BEFORE UPDATE ON "public"."marketing_themes" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_org_billing_details_updated_at" BEFORE UPDATE ON "public"."org_billing_details" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_org_settings_updated_at" BEFORE UPDATE ON "public"."org_settings" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_org_subscriptions_updated_at" BEFORE UPDATE ON "public"."org_subscriptions" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_organization_custom_roles_updated_at" BEFORE UPDATE ON "public"."organization_custom_roles" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_organization_invitations_updated_at" BEFORE UPDATE ON "public"."organization_invitations" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_organization_members_updated_at" BEFORE UPDATE ON "public"."organization_members" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_organizations_updated_at" BEFORE UPDATE ON "public"."organizations" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_parking_custom_roles_updated_at" BEFORE UPDATE ON "public"."parking_custom_roles" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_parking_invitations_updated_at" BEFORE UPDATE ON "public"."parking_invitations" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_parking_members_updated_at" BEFORE UPDATE ON "public"."parking_members" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_platform_host_settings_updated_at" BEFORE UPDATE ON "public"."platform_host_settings" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_platform_parking_settings_updated_at" BEFORE UPDATE ON "public"."platform_parking_settings" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_platform_payment_settings_updated_at" BEFORE UPDATE ON "public"."platform_payment_settings" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_pricing_plans_updated_at" BEFORE UPDATE ON "public"."pricing_plans" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_properties_updated_at" BEFORE UPDATE ON "public"."properties" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_property_custom_roles_updated_at" BEFORE UPDATE ON "public"."property_custom_roles" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_property_invitations_updated_at" BEFORE UPDATE ON "public"."property_invitations" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_property_members_updated_at" BEFORE UPDATE ON "public"."property_members" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_social_channel_connections_updated_at" BEFORE UPDATE ON "public"."social_channel_connections" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_social_conversations_updated_at" BEFORE UPDATE ON "public"."social_conversations" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_social_inbox_settings_updated_at" BEFORE UPDATE ON "public"."social_inbox_settings" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_social_reply_templates_updated_at" BEFORE UPDATE ON "public"."social_reply_templates" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_support_tickets_updated_at" BEFORE UPDATE ON "public"."support_tickets" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



ALTER TABLE ONLY "public"."activity_log"
    ADD CONSTRAINT "activity_log_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_action_audit"
    ADD CONSTRAINT "ai_dashboard_assistant_action_audit_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."guest_submissions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_action_audit"
    ADD CONSTRAINT "ai_dashboard_assistant_action_audit_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."ai_dashboard_assistant_conversations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_action_audit"
    ADD CONSTRAINT "ai_dashboard_assistant_action_audit_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "public"."ai_dashboard_assistant_messages"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_action_audit"
    ADD CONSTRAINT "ai_dashboard_assistant_action_audit_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_action_audit"
    ADD CONSTRAINT "ai_dashboard_assistant_action_audit_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_action_audit"
    ADD CONSTRAINT "ai_dashboard_assistant_action_audit_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_action_plans"
    ADD CONSTRAINT "ai_dashboard_assistant_action_plans_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."ai_dashboard_assistant_conversations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_action_plans"
    ADD CONSTRAINT "ai_dashboard_assistant_action_plans_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "public"."ai_dashboard_assistant_messages"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_action_plans"
    ADD CONSTRAINT "ai_dashboard_assistant_action_plans_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_action_plans"
    ADD CONSTRAINT "ai_dashboard_assistant_action_plans_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_action_plans"
    ADD CONSTRAINT "ai_dashboard_assistant_action_plans_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_action_plans"
    ADD CONSTRAINT "ai_dashboard_assistant_action_plans_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_conversations"
    ADD CONSTRAINT "ai_dashboard_assistant_conversations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_conversations"
    ADD CONSTRAINT "ai_dashboard_assistant_conversations_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_conversations"
    ADD CONSTRAINT "ai_dashboard_assistant_conversations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_feedback"
    ADD CONSTRAINT "ai_dashboard_assistant_feedback_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."ai_dashboard_assistant_conversations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_feedback"
    ADD CONSTRAINT "ai_dashboard_assistant_feedback_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "public"."ai_dashboard_assistant_messages"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_feedback"
    ADD CONSTRAINT "ai_dashboard_assistant_feedback_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_feedback"
    ADD CONSTRAINT "ai_dashboard_assistant_feedback_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_global_settings"
    ADD CONSTRAINT "ai_dashboard_assistant_global_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_messages"
    ADD CONSTRAINT "ai_dashboard_assistant_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."ai_dashboard_assistant_conversations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_org_settings"
    ADD CONSTRAINT "ai_dashboard_assistant_org_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_org_settings"
    ADD CONSTRAINT "ai_dashboard_assistant_org_settings_overridden_by_fkey" FOREIGN KEY ("overridden_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_org_settings"
    ADD CONSTRAINT "ai_dashboard_assistant_org_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_pending_actions"
    ADD CONSTRAINT "ai_dashboard_assistant_pending_actions_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."ai_dashboard_assistant_conversations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_pending_actions"
    ADD CONSTRAINT "ai_dashboard_assistant_pending_actions_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "public"."ai_dashboard_assistant_messages"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_pending_actions"
    ADD CONSTRAINT "ai_dashboard_assistant_pending_actions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "public"."ai_dashboard_assistant_action_plans"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_pending_actions"
    ADD CONSTRAINT "ai_dashboard_assistant_pending_actions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_dashboard_assistant_usage_daily"
    ADD CONSTRAINT "ai_dashboard_assistant_usage_daily_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_limit_assignments"
    ADD CONSTRAINT "ai_limit_assignments_assigned_by_fkey" FOREIGN KEY ("assigned_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_limit_assignments"
    ADD CONSTRAINT "ai_limit_assignments_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."ai_limit_profiles"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."ai_limit_profiles"
    ADD CONSTRAINT "ai_limit_profiles_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_platform_global_settings"
    ADD CONSTRAINT "ai_platform_global_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_platform_org_credit_ledger"
    ADD CONSTRAINT "ai_platform_org_credit_ledger_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_platform_org_credit_ledger"
    ADD CONSTRAINT "ai_platform_org_credit_ledger_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_platform_org_credit_ledger"
    ADD CONSTRAINT "ai_platform_org_credit_ledger_related_usage_event_id_fkey" FOREIGN KEY ("related_usage_event_id") REFERENCES "public"."ai_platform_usage_events"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_platform_org_credit_wallet"
    ADD CONSTRAINT "ai_platform_org_credit_wallet_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_platform_org_settings"
    ADD CONSTRAINT "ai_platform_org_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_platform_org_settings"
    ADD CONSTRAINT "ai_platform_org_settings_overridden_by_fkey" FOREIGN KEY ("overridden_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_platform_org_settings"
    ADD CONSTRAINT "ai_platform_org_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_platform_property_settings"
    ADD CONSTRAINT "ai_platform_property_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_platform_property_settings"
    ADD CONSTRAINT "ai_platform_property_settings_overridden_by_fkey" FOREIGN KEY ("overridden_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_platform_property_settings"
    ADD CONSTRAINT "ai_platform_property_settings_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_platform_property_settings"
    ADD CONSTRAINT "ai_platform_property_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_platform_property_usage_daily"
    ADD CONSTRAINT "ai_platform_property_usage_daily_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_platform_property_usage_daily"
    ADD CONSTRAINT "ai_platform_property_usage_daily_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_platform_usage_daily"
    ADD CONSTRAINT "ai_platform_usage_daily_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_platform_usage_events"
    ADD CONSTRAINT "ai_platform_usage_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_platform_usage_events"
    ADD CONSTRAINT "ai_platform_usage_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_platform_usage_events"
    ADD CONSTRAINT "ai_platform_usage_events_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."ai_voice_receptionist_org_settings"
    ADD CONSTRAINT "ai_voice_receptionist_org_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_voice_receptionist_org_settings"
    ADD CONSTRAINT "ai_voice_receptionist_org_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."app_settings"
    ADD CONSTRAINT "app_settings_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."booking_ai_reviews"
    ADD CONSTRAINT "booking_ai_reviews_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."guest_submissions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."booking_ai_reviews"
    ADD CONSTRAINT "booking_ai_reviews_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."booking_ai_reviews"
    ADD CONSTRAINT "booking_ai_reviews_triggered_by_fkey" FOREIGN KEY ("triggered_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."booking_cancellation_requests"
    ADD CONSTRAINT "booking_cancellation_requests_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."guest_submissions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."booking_cancellation_requests"
    ADD CONSTRAINT "booking_cancellation_requests_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."booking_refunds"
    ADD CONSTRAINT "booking_refunds_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."guest_submissions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."booking_refunds"
    ADD CONSTRAINT "booking_refunds_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."booking_refunds"
    ADD CONSTRAINT "booking_refunds_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."booking_review_windows"
    ADD CONSTRAINT "booking_review_windows_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."guest_submissions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."booking_review_windows"
    ADD CONSTRAINT "booking_review_windows_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."booking_review_windows"
    ADD CONSTRAINT "booking_review_windows_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."calendar_export_reads"
    ADD CONSTRAINT "calendar_export_reads_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."calendar_sync_events"
    ADD CONSTRAINT "calendar_sync_events_blocked_date_id_fkey" FOREIGN KEY ("blocked_date_id") REFERENCES "public"."property_blocked_dates"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."calendar_sync_events"
    ADD CONSTRAINT "calendar_sync_events_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."guest_submissions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."calendar_sync_events"
    ADD CONSTRAINT "calendar_sync_events_feed_id_fkey" FOREIGN KEY ("feed_id") REFERENCES "public"."property_calendar_feeds"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."calendar_sync_runs"
    ADD CONSTRAINT "calendar_sync_runs_feed_id_fkey" FOREIGN KEY ("feed_id") REFERENCES "public"."property_calendar_feeds"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."calendar_sync_runs"
    ADD CONSTRAINT "calendar_sync_runs_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."custom_pages"
    ADD CONSTRAINT "custom_pages_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."feature_availability_overrides"
    ADD CONSTRAINT "feature_availability_overrides_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."finance_line_items"
    ADD CONSTRAINT "finance_line_items_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."finance_line_items"
    ADD CONSTRAINT "finance_line_items_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."finance_telegram_reminder_log"
    ADD CONSTRAINT "finance_telegram_reminder_log_line_item_id_fkey" FOREIGN KEY ("line_item_id") REFERENCES "public"."finance_line_items"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."guest_chat_ai_feedback"
    ADD CONSTRAINT "guest_chat_ai_feedback_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."social_conversations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."guest_chat_ai_feedback"
    ADD CONSTRAINT "guest_chat_ai_feedback_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "public"."social_messages"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."guest_chat_ai_feedback"
    ADD CONSTRAINT "guest_chat_ai_feedback_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."guest_chat_ai_feedback"
    ADD CONSTRAINT "guest_chat_ai_feedback_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."guest_profiles"
    ADD CONSTRAINT "guest_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."guest_requests"
    ADD CONSTRAINT "guest_requests_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."guest_submissions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."guest_requests"
    ADD CONSTRAINT "guest_requests_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."social_conversations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."guest_requests"
    ADD CONSTRAINT "guest_requests_guest_user_id_fkey" FOREIGN KEY ("guest_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."guest_requests"
    ADD CONSTRAINT "guest_requests_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."guest_requests"
    ADD CONSTRAINT "guest_requests_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."guest_requests"
    ADD CONSTRAINT "guest_requests_resolved_by_fkey" FOREIGN KEY ("resolved_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."guest_reviews"
    ADD CONSTRAINT "guest_reviews_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."guest_submissions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."guest_reviews"
    ADD CONSTRAINT "guest_reviews_guest_user_id_fkey" FOREIGN KEY ("guest_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."guest_reviews"
    ADD CONSTRAINT "guest_reviews_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."guest_reviews"
    ADD CONSTRAINT "guest_reviews_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."guest_reviews"
    ADD CONSTRAINT "guest_reviews_removed_by_fkey" FOREIGN KEY ("removed_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."guest_reviews"
    ADD CONSTRAINT "guest_reviews_response_by_fkey" FOREIGN KEY ("response_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."guest_saved_properties"
    ADD CONSTRAINT "guest_saved_properties_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_applied_voucher_source_booking_id_fkey" FOREIGN KEY ("applied_voucher_source_booking_id") REFERENCES "public"."guest_submissions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_created_by_host_user_id_fkey" FOREIGN KEY ("created_by_host_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_external_feed_id_fkey" FOREIGN KEY ("external_feed_id") REFERENCES "public"."property_calendar_feeds"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_guest2_identity_verification_id_fkey" FOREIGN KEY ("guest2_identity_verification_id") REFERENCES "public"."identity_verifications"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_guest3_identity_verification_id_fkey" FOREIGN KEY ("guest3_identity_verification_id") REFERENCES "public"."identity_verifications"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_guest4_identity_verification_id_fkey" FOREIGN KEY ("guest4_identity_verification_id") REFERENCES "public"."identity_verifications"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_guest5_identity_verification_id_fkey" FOREIGN KEY ("guest5_identity_verification_id") REFERENCES "public"."identity_verifications"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_guest_auth_user_id_fkey" FOREIGN KEY ("guest_auth_user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_guest_user_id_fkey" FOREIGN KEY ("guest_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_imported_from_batch_id_fkey" FOREIGN KEY ("imported_from_batch_id") REFERENCES "public"."import_batches"("id");



ALTER TABLE ONLY "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_linked_property_booking_id_fkey" FOREIGN KEY ("linked_property_booking_id") REFERENCES "public"."guest_submissions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_next_stay_voucher_redeemed_booking_id_fkey" FOREIGN KEY ("next_stay_voucher_redeemed_booking_id") REFERENCES "public"."guest_submissions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_parking_pinned_id_fkey" FOREIGN KEY ("parking_pinned_id") REFERENCES "public"."parkings"("id");



ALTER TABLE ONLY "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_parking_request_organization_id_fkey" FOREIGN KEY ("parking_request_organization_id") REFERENCES "public"."organizations"("id");



ALTER TABLE ONLY "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_primary_identity_verification_id_fkey" FOREIGN KEY ("primary_identity_verification_id") REFERENCES "public"."identity_verifications"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."guest_submissions"
    ADD CONSTRAINT "guest_submissions_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."host_guest_reviews"
    ADD CONSTRAINT "host_guest_reviews_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."host_guest_reviews"
    ADD CONSTRAINT "host_guest_reviews_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."guest_submissions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."host_guest_reviews"
    ADD CONSTRAINT "host_guest_reviews_guest_user_id_fkey" FOREIGN KEY ("guest_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."host_guest_reviews"
    ADD CONSTRAINT "host_guest_reviews_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."host_guest_reviews"
    ADD CONSTRAINT "host_guest_reviews_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."host_guest_reviews"
    ADD CONSTRAINT "host_guest_reviews_removed_by_fkey" FOREIGN KEY ("removed_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."identity_verification_sessions"
    ADD CONSTRAINT "identity_verification_sessions_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."guest_submissions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."identity_verification_sessions"
    ADD CONSTRAINT "identity_verification_sessions_guest_user_id_fkey" FOREIGN KEY ("guest_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."identity_verification_sessions"
    ADD CONSTRAINT "identity_verification_sessions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."identity_verification_sessions"
    ADD CONSTRAINT "identity_verification_sessions_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."identity_verification_sessions"
    ADD CONSTRAINT "identity_verification_sessions_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."identity_verification_sessions"
    ADD CONSTRAINT "identity_verification_sessions_result_id_fkey" FOREIGN KEY ("result_id") REFERENCES "public"."identity_verifications"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."identity_verifications"
    ADD CONSTRAINT "identity_verifications_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."guest_submissions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."identity_verifications"
    ADD CONSTRAINT "identity_verifications_guest_user_id_fkey" FOREIGN KEY ("guest_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."identity_verifications"
    ADD CONSTRAINT "identity_verifications_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."identity_verifications"
    ADD CONSTRAINT "identity_verifications_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."identity_verifications"
    ADD CONSTRAINT "identity_verifications_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."import_batch_rows"
    ADD CONSTRAINT "import_batch_rows_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "public"."import_batches"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."import_batch_rows"
    ADD CONSTRAINT "import_batch_rows_resolved_property_id_fkey" FOREIGN KEY ("resolved_property_id") REFERENCES "public"."properties"("id");



ALTER TABLE ONLY "public"."import_batches"
    ADD CONSTRAINT "import_batches_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."import_batches"
    ADD CONSTRAINT "import_batches_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id");



ALTER TABLE ONLY "public"."inbox_thread_metrics"
    ADD CONSTRAINT "inbox_thread_metrics_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."social_conversations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."inbox_thread_metrics"
    ADD CONSTRAINT "inbox_thread_metrics_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."maintenance_items"
    ADD CONSTRAINT "maintenance_items_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."maintenance_telegram_reminder_log"
    ADD CONSTRAINT "maintenance_telegram_reminder_log_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "public"."maintenance_items"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_ai_post_versions"
    ADD CONSTRAINT "marketing_ai_post_versions_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."marketing_ai_post_versions"
    ADD CONSTRAINT "marketing_ai_post_versions_parent_version_id_fkey" FOREIGN KEY ("parent_version_id") REFERENCES "public"."marketing_ai_post_versions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."marketing_ai_post_versions"
    ADD CONSTRAINT "marketing_ai_post_versions_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_ai_post_versions"
    ADD CONSTRAINT "marketing_ai_post_versions_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "public"."marketing_ai_sessions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_ai_sessions"
    ADD CONSTRAINT "marketing_ai_sessions_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."marketing_ai_sessions"
    ADD CONSTRAINT "marketing_ai_sessions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_ai_sessions"
    ADD CONSTRAINT "marketing_ai_sessions_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_calendar_events"
    ADD CONSTRAINT "marketing_calendar_events_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."marketing_calendar_events"
    ADD CONSTRAINT "marketing_calendar_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_calendar_events"
    ADD CONSTRAINT "marketing_calendar_events_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_generation_jobs"
    ADD CONSTRAINT "marketing_generation_jobs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_generation_jobs"
    ADD CONSTRAINT "marketing_generation_jobs_parent_job_id_fkey" FOREIGN KEY ("parent_job_id") REFERENCES "public"."marketing_generation_jobs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."marketing_generation_jobs"
    ADD CONSTRAINT "marketing_generation_jobs_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_generation_jobs"
    ADD CONSTRAINT "marketing_generation_jobs_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "public"."marketing_ai_sessions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_generation_jobs"
    ADD CONSTRAINT "marketing_generation_jobs_triggered_by_fkey" FOREIGN KEY ("triggered_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."marketing_generation_references"
    ADD CONSTRAINT "marketing_generation_references_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_generation_references"
    ADD CONSTRAINT "marketing_generation_references_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_generation_references"
    ADD CONSTRAINT "marketing_generation_references_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."marketing_media_assets"
    ADD CONSTRAINT "marketing_media_assets_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_media_assets"
    ADD CONSTRAINT "marketing_media_assets_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_plan_items"
    ADD CONSTRAINT "marketing_plan_items_connection_id_fkey" FOREIGN KEY ("connection_id") REFERENCES "public"."social_channel_connections"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."marketing_plan_items"
    ADD CONSTRAINT "marketing_plan_items_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."marketing_plan_items"
    ADD CONSTRAINT "marketing_plan_items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_plan_items"
    ADD CONSTRAINT "marketing_plan_items_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "public"."marketing_plans"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."marketing_plan_items"
    ADD CONSTRAINT "marketing_plan_items_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_planner_settings"
    ADD CONSTRAINT "marketing_planner_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_planner_settings"
    ADD CONSTRAINT "marketing_planner_settings_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_planner_settings"
    ADD CONSTRAINT "marketing_planner_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."marketing_plans"
    ADD CONSTRAINT "marketing_plans_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."marketing_plans"
    ADD CONSTRAINT "marketing_plans_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_plans"
    ADD CONSTRAINT "marketing_plans_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_post_metrics"
    ADD CONSTRAINT "marketing_post_metrics_plan_item_id_fkey" FOREIGN KEY ("plan_item_id") REFERENCES "public"."marketing_plan_items"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."marketing_post_metrics"
    ADD CONSTRAINT "marketing_post_metrics_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_post_metrics"
    ADD CONSTRAINT "marketing_post_metrics_publication_id_fkey" FOREIGN KEY ("publication_id") REFERENCES "public"."marketing_publications"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_publications"
    ADD CONSTRAINT "marketing_publications_connection_id_fkey" FOREIGN KEY ("connection_id") REFERENCES "public"."social_channel_connections"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_publications"
    ADD CONSTRAINT "marketing_publications_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."marketing_publications"
    ADD CONSTRAINT "marketing_publications_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_publications"
    ADD CONSTRAINT "marketing_publications_plan_item_id_fkey" FOREIGN KEY ("plan_item_id") REFERENCES "public"."marketing_plan_items"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."marketing_publications"
    ADD CONSTRAINT "marketing_publications_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_templates"
    ADD CONSTRAINT "marketing_templates_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."marketing_templates"
    ADD CONSTRAINT "marketing_templates_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_templates"
    ADD CONSTRAINT "marketing_templates_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_themes"
    ADD CONSTRAINT "marketing_themes_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."marketing_themes"
    ADD CONSTRAINT "marketing_themes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_themes"
    ADD CONSTRAINT "marketing_themes_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."marketing_trend_manual_topics"
    ADD CONSTRAINT "marketing_trend_manual_topics_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."marketing_trend_overrides"
    ADD CONSTRAINT "marketing_trend_overrides_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."marketing_trend_runs"
    ADD CONSTRAINT "marketing_trend_runs_triggered_by_fkey" FOREIGN KEY ("triggered_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."marketing_trend_topics"
    ADD CONSTRAINT "marketing_trend_topics_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "public"."marketing_trend_runs"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."meta_inbox_oauth_state"
    ADD CONSTRAINT "meta_inbox_oauth_state_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."meta_inbox_oauth_state"
    ADD CONSTRAINT "meta_inbox_oauth_state_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."meta_inbox_oauth_state"
    ADD CONSTRAINT "meta_inbox_oauth_state_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."meta_inbox_oauth_state"
    ADD CONSTRAINT "meta_inbox_oauth_state_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."meta_sync_state"
    ADD CONSTRAINT "meta_sync_state_connection_id_fkey" FOREIGN KEY ("connection_id") REFERENCES "public"."social_channel_connections"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."meta_sync_state"
    ADD CONSTRAINT "meta_sync_state_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."meta_webhook_events"
    ADD CONSTRAINT "meta_webhook_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."notification_preferences"
    ADD CONSTRAINT "notification_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."notification_reads"
    ADD CONSTRAINT "notification_reads_notification_id_fkey" FOREIGN KEY ("notification_id") REFERENCES "public"."notifications"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."notification_reads"
    ADD CONSTRAINT "notification_reads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."guest_submissions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."social_conversations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."org_billing_details"
    ADD CONSTRAINT "org_billing_details_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."org_billing_details"
    ADD CONSTRAINT "org_billing_details_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."org_billing_ledger"
    ADD CONSTRAINT "org_billing_ledger_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."org_billing_ledger"
    ADD CONSTRAINT "org_billing_ledger_org_subscription_id_fkey" FOREIGN KEY ("org_subscription_id") REFERENCES "public"."org_subscriptions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."org_billing_ledger"
    ADD CONSTRAINT "org_billing_ledger_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."org_billing_ledger"
    ADD CONSTRAINT "org_billing_ledger_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "public"."org_payment_transactions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."org_billing_notifications"
    ADD CONSTRAINT "org_billing_notifications_org_subscription_id_fkey" FOREIGN KEY ("org_subscription_id") REFERENCES "public"."org_subscriptions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."org_billing_notifications"
    ADD CONSTRAINT "org_billing_notifications_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."org_payment_transactions"
    ADD CONSTRAINT "org_payment_transactions_org_subscription_id_fkey" FOREIGN KEY ("org_subscription_id") REFERENCES "public"."org_subscriptions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."org_payment_transactions"
    ADD CONSTRAINT "org_payment_transactions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."org_payment_transactions"
    ADD CONSTRAINT "org_payment_transactions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "public"."pricing_plans"("id");



ALTER TABLE ONLY "public"."org_settings"
    ADD CONSTRAINT "org_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."org_subscription_events"
    ADD CONSTRAINT "org_subscription_events_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."org_subscription_events"
    ADD CONSTRAINT "org_subscription_events_new_plan_id_fkey" FOREIGN KEY ("new_plan_id") REFERENCES "public"."pricing_plans"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."org_subscription_events"
    ADD CONSTRAINT "org_subscription_events_org_subscription_id_fkey" FOREIGN KEY ("org_subscription_id") REFERENCES "public"."org_subscriptions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."org_subscription_events"
    ADD CONSTRAINT "org_subscription_events_previous_plan_id_fkey" FOREIGN KEY ("previous_plan_id") REFERENCES "public"."pricing_plans"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."org_subscription_events"
    ADD CONSTRAINT "org_subscription_events_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."org_subscription_properties"
    ADD CONSTRAINT "org_subscription_properties_assigned_by_fkey" FOREIGN KEY ("assigned_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."org_subscription_properties"
    ADD CONSTRAINT "org_subscription_properties_org_subscription_id_fkey" FOREIGN KEY ("org_subscription_id") REFERENCES "public"."org_subscriptions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."org_subscription_properties"
    ADD CONSTRAINT "org_subscription_properties_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."org_subscriptions"
    ADD CONSTRAINT "org_subscriptions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."org_subscriptions"
    ADD CONSTRAINT "org_subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "public"."pricing_plans"("id");



ALTER TABLE ONLY "public"."org_subscriptions"
    ADD CONSTRAINT "org_subscriptions_scheduled_by_fkey" FOREIGN KEY ("scheduled_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."organization_custom_roles"
    ADD CONSTRAINT "organization_custom_roles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."organization_invitations"
    ADD CONSTRAINT "organization_invitations_accepted_by_fkey" FOREIGN KEY ("accepted_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."organization_invitations"
    ADD CONSTRAINT "organization_invitations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."organization_invitations"
    ADD CONSTRAINT "organization_invitations_sent_by_fkey" FOREIGN KEY ("sent_by") REFERENCES "auth"."users"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."organization_members"
    ADD CONSTRAINT "organization_members_invited_by_fkey" FOREIGN KEY ("invited_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."organization_members"
    ADD CONSTRAINT "organization_members_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."organization_members"
    ADD CONSTRAINT "organization_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."organizations"
    ADD CONSTRAINT "organizations_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "auth"."users"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."parking_blocked_dates"
    ADD CONSTRAINT "parking_blocked_dates_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."parking_blocked_dates"
    ADD CONSTRAINT "parking_blocked_dates_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parking_booking_broadcasts"
    ADD CONSTRAINT "parking_booking_broadcasts_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."guest_submissions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parking_booking_broadcasts"
    ADD CONSTRAINT "parking_booking_broadcasts_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parking_custom_roles"
    ADD CONSTRAINT "parking_custom_roles_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parking_invitations"
    ADD CONSTRAINT "parking_invitations_accepted_by_fkey" FOREIGN KEY ("accepted_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."parking_invitations"
    ADD CONSTRAINT "parking_invitations_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parking_invitations"
    ADD CONSTRAINT "parking_invitations_sent_by_fkey" FOREIGN KEY ("sent_by") REFERENCES "auth"."users"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."parking_members"
    ADD CONSTRAINT "parking_members_invited_by_fkey" FOREIGN KEY ("invited_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."parking_members"
    ADD CONSTRAINT "parking_members_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parking_members"
    ADD CONSTRAINT "parking_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parking_payment_transactions"
    ADD CONSTRAINT "parking_payment_transactions_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."guest_submissions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parking_payment_transactions"
    ADD CONSTRAINT "parking_payment_transactions_clawback_by_fkey" FOREIGN KEY ("clawback_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."parking_payment_transactions"
    ADD CONSTRAINT "parking_payment_transactions_disbursed_by_fkey" FOREIGN KEY ("disbursed_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."parking_payment_transactions"
    ADD CONSTRAINT "parking_payment_transactions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id");



ALTER TABLE ONLY "public"."parking_payment_transactions"
    ADD CONSTRAINT "parking_payment_transactions_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id");



ALTER TABLE ONLY "public"."parking_payment_transactions"
    ADD CONSTRAINT "parking_payment_transactions_refunded_by_fkey" FOREIGN KEY ("refunded_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."parking_pricing_date_overrides"
    ADD CONSTRAINT "parking_pricing_date_overrides_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parking_settings"
    ADD CONSTRAINT "parking_settings_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parkings"
    ADD CONSTRAINT "parkings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."plan_price_migrations"
    ADD CONSTRAINT "plan_price_migrations_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."plan_price_migrations"
    ADD CONSTRAINT "plan_price_migrations_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "public"."pricing_plans"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."platform_parking_settings"
    ADD CONSTRAINT "platform_parking_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."platform_payment_settings"
    ADD CONSTRAINT "platform_payment_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."platform_settings"
    ADD CONSTRAINT "platform_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."platform_super_admins"
    ADD CONSTRAINT "platform_super_admins_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pricing_plans"
    ADD CONSTRAINT "pricing_plans_ai_limit_profile_id_fkey" FOREIGN KEY ("ai_limit_profile_id") REFERENCES "public"."ai_limit_profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."processed_emails"
    ADD CONSTRAINT "processed_emails_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."guest_submissions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."properties"
    ADD CONSTRAINT "properties_archived_by_fkey" FOREIGN KEY ("archived_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."properties"
    ADD CONSTRAINT "properties_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."property_analytics_reviews"
    ADD CONSTRAINT "property_analytics_reviews_generated_by_fkey" FOREIGN KEY ("generated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."property_analytics_reviews"
    ADD CONSTRAINT "property_analytics_reviews_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."property_analytics_reviews"
    ADD CONSTRAINT "property_analytics_reviews_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."property_blocked_dates"
    ADD CONSTRAINT "property_blocked_dates_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."property_blocked_dates"
    ADD CONSTRAINT "property_blocked_dates_feed_id_fkey" FOREIGN KEY ("feed_id") REFERENCES "public"."property_calendar_feeds"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."property_blocked_dates"
    ADD CONSTRAINT "property_blocked_dates_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."property_calendar_export"
    ADD CONSTRAINT "property_calendar_export_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."property_calendar_feeds"
    ADD CONSTRAINT "property_calendar_feeds_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."property_calendar_feeds"
    ADD CONSTRAINT "property_calendar_feeds_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."property_cancellation_policy_versions"
    ADD CONSTRAINT "property_cancellation_policy_versions_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."property_custom_roles"
    ADD CONSTRAINT "property_custom_roles_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."property_guest_essentials"
    ADD CONSTRAINT "property_guest_essentials_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."property_invitations"
    ADD CONSTRAINT "property_invitations_accepted_by_fkey" FOREIGN KEY ("accepted_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."property_invitations"
    ADD CONSTRAINT "property_invitations_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."property_invitations"
    ADD CONSTRAINT "property_invitations_sent_by_fkey" FOREIGN KEY ("sent_by") REFERENCES "auth"."users"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."property_members"
    ADD CONSTRAINT "property_members_invited_by_fkey" FOREIGN KEY ("invited_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."property_members"
    ADD CONSTRAINT "property_members_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."property_members"
    ADD CONSTRAINT "property_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."property_page_views"
    ADD CONSTRAINT "property_page_views_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."property_pricing_date_overrides"
    ADD CONSTRAINT "property_pricing_date_overrides_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."property_settings_copy_log"
    ADD CONSTRAINT "property_settings_copy_log_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."property_settings_copy_log"
    ADD CONSTRAINT "property_settings_copy_log_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."property_settings_copy_log"
    ADD CONSTRAINT "property_settings_copy_log_source_property_id_fkey" FOREIGN KEY ("source_property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."property_smart_pricing_recommendations"
    ADD CONSTRAINT "property_smart_pricing_recommendations_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."property_smart_pricing_recommendations"
    ADD CONSTRAINT "property_smart_pricing_recommendations_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "public"."property_smart_pricing_runs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."property_smart_pricing_runs"
    ADD CONSTRAINT "property_smart_pricing_runs_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."property_smart_pricing_runs"
    ADD CONSTRAINT "property_smart_pricing_runs_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."property_smart_pricing_settings"
    ADD CONSTRAINT "property_smart_pricing_settings_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."property_smart_pricing_settings"
    ADD CONSTRAINT "property_smart_pricing_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."property_template_contents"
    ADD CONSTRAINT "property_template_contents_folder_id_fkey" FOREIGN KEY ("folder_id") REFERENCES "public"."property_template_folders"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."property_template_contents"
    ADD CONSTRAINT "property_template_contents_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."property_template_folders"
    ADD CONSTRAINT "property_template_folders_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."public_page_configs"
    ADD CONSTRAINT "public_page_configs_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."push_subscriptions"
    ADD CONSTRAINT "push_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."rate_limit_blocks"
    ADD CONSTRAINT "rate_limit_blocks_blocked_by_fkey" FOREIGN KEY ("blocked_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."review_automation_rules"
    ADD CONSTRAINT "review_automation_rules_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."review_automation_rules"
    ADD CONSTRAINT "review_automation_rules_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."review_reports"
    ADD CONSTRAINT "review_reports_decided_by_fkey" FOREIGN KEY ("decided_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."review_reports"
    ADD CONSTRAINT "review_reports_reporter_user_id_fkey" FOREIGN KEY ("reporter_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."settings_verification_challenges"
    ADD CONSTRAINT "settings_verification_challenges_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."settings_verification_challenges"
    ADD CONSTRAINT "settings_verification_challenges_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."settings_verification_challenges"
    ADD CONSTRAINT "settings_verification_challenges_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."social_channel_connections"
    ADD CONSTRAINT "social_channel_connections_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."social_channel_connections"
    ADD CONSTRAINT "social_channel_connections_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."social_channel_connections"
    ADD CONSTRAINT "social_channel_connections_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."social_conversations"
    ADD CONSTRAINT "social_conversations_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."guest_submissions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."social_conversations"
    ADD CONSTRAINT "social_conversations_connection_id_fkey" FOREIGN KEY ("connection_id") REFERENCES "public"."social_channel_connections"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."social_conversations"
    ADD CONSTRAINT "social_conversations_guest_user_id_fkey" FOREIGN KEY ("guest_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."social_conversations"
    ADD CONSTRAINT "social_conversations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."social_conversations"
    ADD CONSTRAINT "social_conversations_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."social_conversations"
    ADD CONSTRAINT "social_conversations_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."social_inbox_settings"
    ADD CONSTRAINT "social_inbox_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."social_inbox_settings"
    ADD CONSTRAINT "social_inbox_settings_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."social_messages"
    ADD CONSTRAINT "social_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."social_conversations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."social_messages"
    ADD CONSTRAINT "social_messages_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."social_messages"
    ADD CONSTRAINT "social_messages_reply_to_message_id_fkey" FOREIGN KEY ("reply_to_message_id") REFERENCES "public"."social_messages"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."social_messages"
    ADD CONSTRAINT "social_messages_sent_by_user_id_fkey" FOREIGN KEY ("sent_by_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."social_reply_templates"
    ADD CONSTRAINT "social_reply_templates_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."social_reply_templates"
    ADD CONSTRAINT "social_reply_templates_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."super_admin_audit_events"
    ADD CONSTRAINT "super_admin_audit_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."superhost_assessment_runs"
    ADD CONSTRAINT "superhost_assessment_runs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."support_ticket_messages"
    ADD CONSTRAINT "support_ticket_messages_sender_user_id_fkey" FOREIGN KEY ("sender_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."support_ticket_messages"
    ADD CONSTRAINT "support_ticket_messages_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "public"."support_tickets"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."support_tickets"
    ADD CONSTRAINT "support_tickets_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."support_tickets"
    ADD CONSTRAINT "support_tickets_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."support_tickets"
    ADD CONSTRAINT "support_tickets_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."support_tickets"
    ADD CONSTRAINT "support_tickets_submitted_by_user_id_fkey" FOREIGN KEY ("submitted_by_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."telegram_admin_notification_log"
    ADD CONSTRAINT "telegram_admin_notification_log_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."guest_submissions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."telegram_admin_settings"
    ADD CONSTRAINT "telegram_admin_settings_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."telegram_admin_settings"
    ADD CONSTRAINT "telegram_admin_settings_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."telegram_chat_settings"
    ADD CONSTRAINT "telegram_chat_settings_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."telegram_chat_settings"
    ADD CONSTRAINT "telegram_chat_settings_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."telegram_delivery_control"
    ADD CONSTRAINT "telegram_delivery_control_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."telegram_delivery_control"
    ADD CONSTRAINT "telegram_delivery_control_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."telegram_delivery_control"
    ADD CONSTRAINT "telegram_delivery_control_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."telegram_finance_settings"
    ADD CONSTRAINT "telegram_finance_settings_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."telegram_finance_settings"
    ADD CONSTRAINT "telegram_finance_settings_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."telegram_maintenance_settings"
    ADD CONSTRAINT "telegram_maintenance_settings_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."telegram_maintenance_settings"
    ADD CONSTRAINT "telegram_maintenance_settings_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."telegram_marketing_settings"
    ADD CONSTRAINT "telegram_marketing_settings_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."telegram_marketing_settings"
    ADD CONSTRAINT "telegram_marketing_settings_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."telegram_message_log"
    ADD CONSTRAINT "telegram_message_log_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."telegram_message_log"
    ADD CONSTRAINT "telegram_message_log_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."telegram_parking_settings"
    ADD CONSTRAINT "telegram_parking_settings_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."telegram_staff_notification_log"
    ADD CONSTRAINT "telegram_staff_notification_log_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "public"."guest_submissions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."telegram_staff_settings"
    ADD CONSTRAINT "telegram_staff_settings_parking_id_fkey" FOREIGN KEY ("parking_id") REFERENCES "public"."parkings"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."telegram_staff_settings"
    ADD CONSTRAINT "telegram_staff_settings_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_ui_preferences"
    ADD CONSTRAINT "user_ui_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."voice_receptionist_sessions"
    ADD CONSTRAINT "voice_receptionist_sessions_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."social_conversations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."voice_receptionist_sessions"
    ADD CONSTRAINT "voice_receptionist_sessions_guest_user_id_fkey" FOREIGN KEY ("guest_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."voice_receptionist_sessions"
    ADD CONSTRAINT "voice_receptionist_sessions_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."voice_receptionist_start_attempts"
    ADD CONSTRAINT "voice_receptionist_start_attempts_guest_user_id_fkey" FOREIGN KEY ("guest_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."voice_receptionist_start_attempts"
    ADD CONSTRAINT "voice_receptionist_start_attempts_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."voice_receptionist_tool_metrics"
    ADD CONSTRAINT "voice_receptionist_tool_metrics_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "public"."voice_receptionist_sessions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."voice_receptionist_transcript_turns"
    ADD CONSTRAINT "voice_receptionist_transcript_turns_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "public"."voice_receptionist_sessions"("id") ON DELETE CASCADE;



CREATE POLICY "Guests delete own saved properties" ON "public"."guest_saved_properties" FOR DELETE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Guests insert own saved properties" ON "public"."guest_saved_properties" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Guests read own saved properties" ON "public"."guest_saved_properties" FOR SELECT TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Guests update own saved properties" ON "public"."guest_saved_properties" FOR UPDATE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id")) WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Org owner can delete own organizations" ON "public"."organizations" FOR DELETE TO "authenticated" USING (("owner_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Org owner can delete properties in own orgs" ON "public"."properties" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."organizations" "o"
  WHERE (("o"."id" = "properties"."organization_id") AND ("o"."owner_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Org owner can insert own org_settings" ON "public"."org_settings" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."organizations" "o"
  WHERE (("o"."id" = "org_settings"."organization_id") AND ("o"."owner_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Org owner can insert own organizations" ON "public"."organizations" FOR INSERT TO "authenticated" WITH CHECK (("owner_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Org owner can insert properties in own orgs" ON "public"."properties" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."organizations" "o"
  WHERE (("o"."id" = "properties"."organization_id") AND ("o"."owner_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Org owner can read own org_settings" ON "public"."org_settings" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."organizations" "o"
  WHERE (("o"."id" = "org_settings"."organization_id") AND ("o"."owner_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Org owner can read own organizations" ON "public"."organizations" FOR SELECT TO "authenticated" USING (("owner_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Org owner can read properties in own orgs" ON "public"."properties" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."organizations" "o"
  WHERE (("o"."id" = "properties"."organization_id") AND ("o"."owner_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Org owner can update own org_settings" ON "public"."org_settings" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."organizations" "o"
  WHERE (("o"."id" = "org_settings"."organization_id") AND ("o"."owner_id" = ( SELECT "auth"."uid"() AS "uid")))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."organizations" "o"
  WHERE (("o"."id" = "org_settings"."organization_id") AND ("o"."owner_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Org owner can update own organizations" ON "public"."organizations" FOR UPDATE TO "authenticated" USING (("owner_id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("owner_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Org owner can update properties in own orgs" ON "public"."properties" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."organizations" "o"
  WHERE (("o"."id" = "properties"."organization_id") AND ("o"."owner_id" = ( SELECT "auth"."uid"() AS "uid")))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."organizations" "o"
  WHERE (("o"."id" = "properties"."organization_id") AND ("o"."owner_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Scoped org/property members can delete guest submissions" ON "public"."guest_submissions" FOR DELETE TO "authenticated" USING ("private"."user_can_access_guest_submission"("property_id", "parking_id", "parking_request_organization_id"));



CREATE POLICY "Scoped org/property members can insert guest submissions" ON "public"."guest_submissions" FOR INSERT TO "authenticated" WITH CHECK ("private"."user_can_access_guest_submission"("property_id", "parking_id", "parking_request_organization_id"));



CREATE POLICY "Scoped org/property members can select guest submissions" ON "public"."guest_submissions" FOR SELECT TO "authenticated" USING ("private"."user_can_access_guest_submission"("property_id", "parking_id", "parking_request_organization_id"));



CREATE POLICY "Scoped org/property members can update guest submissions" ON "public"."guest_submissions" FOR UPDATE TO "authenticated" USING ("private"."user_can_access_guest_submission"("property_id", "parking_id", "parking_request_organization_id")) WITH CHECK ("private"."user_can_access_guest_submission"("property_id", "parking_id", "parking_request_organization_id"));



CREATE POLICY "Scoped property members can read booking refunds" ON "public"."booking_refunds" FOR SELECT TO "authenticated" USING ("private"."user_can_access_guest_submission_property"("property_id"));



CREATE POLICY "Scoped property members can read cancellation policy versions" ON "public"."property_cancellation_policy_versions" FOR SELECT TO "authenticated" USING ("private"."user_can_access_guest_submission_property"("property_id"));



CREATE POLICY "Scoped property members can read cancellation requests" ON "public"."booking_cancellation_requests" FOR SELECT TO "authenticated" USING ("private"."user_can_access_guest_submission_property"("property_id"));



ALTER TABLE "public"."activity_log" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_assistant_eval_runs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_dashboard_assistant_action_audit" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "ai_dashboard_assistant_action_audit_select" ON "public"."ai_dashboard_assistant_action_audit" FOR SELECT TO "authenticated" USING ("private"."user_can_access_ai_dashboard_assistant_org"("organization_id"));



ALTER TABLE "public"."ai_dashboard_assistant_action_plans" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "ai_dashboard_assistant_action_plans_select" ON "public"."ai_dashboard_assistant_action_plans" FOR SELECT TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."ai_dashboard_assistant_conversations" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "ai_dashboard_assistant_conversations_select" ON "public"."ai_dashboard_assistant_conversations" FOR SELECT TO "authenticated" USING ((("user_id" = ( SELECT "auth"."uid"() AS "uid")) AND "private"."user_can_access_ai_dashboard_assistant_org"("organization_id")));



ALTER TABLE "public"."ai_dashboard_assistant_feedback" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "ai_dashboard_assistant_feedback_select_own" ON "public"."ai_dashboard_assistant_feedback" FOR SELECT TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."ai_dashboard_assistant_global_settings" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "ai_dashboard_assistant_global_settings_select" ON "public"."ai_dashboard_assistant_global_settings" FOR SELECT TO "authenticated" USING (true);



ALTER TABLE "public"."ai_dashboard_assistant_knowledge_base" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "ai_dashboard_assistant_knowledge_base_select" ON "public"."ai_dashboard_assistant_knowledge_base" FOR SELECT TO "authenticated" USING (true);



ALTER TABLE "public"."ai_dashboard_assistant_messages" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "ai_dashboard_assistant_messages_select" ON "public"."ai_dashboard_assistant_messages" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."ai_dashboard_assistant_conversations" "c"
  WHERE (("c"."id" = "ai_dashboard_assistant_messages"."conversation_id") AND ("c"."user_id" = ( SELECT "auth"."uid"() AS "uid"))))));



ALTER TABLE "public"."ai_dashboard_assistant_org_settings" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "ai_dashboard_assistant_org_settings_select" ON "public"."ai_dashboard_assistant_org_settings" FOR SELECT TO "authenticated" USING ("private"."user_can_access_ai_dashboard_assistant_org"("organization_id"));



ALTER TABLE "public"."ai_dashboard_assistant_pending_actions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "ai_dashboard_assistant_pending_actions_select" ON "public"."ai_dashboard_assistant_pending_actions" FOR SELECT TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."ai_dashboard_assistant_usage_daily" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_limit_assignments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_limit_profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_platform_global_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_platform_org_credit_ledger" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_platform_org_credit_wallet" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_platform_org_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_platform_property_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_platform_property_usage_daily" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_platform_response_cache" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_platform_usage_daily" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_platform_usage_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ai_voice_receptionist_org_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."app_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."booking_ai_reviews" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."booking_cancellation_requests" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."booking_refunds" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."booking_review_windows" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."calendar_export_reads" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."calendar_sync_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."calendar_sync_runs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."custom_pages" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."developments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."email_suppressions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."feature_availability_overrides" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."finance_line_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."finance_telegram_reminder_log" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."guest_chat_ai_feedback" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "guest_chat_ai_feedback_select_own" ON "public"."guest_chat_ai_feedback" FOR SELECT TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."guest_profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "guest_profiles_insert_own" ON "public"."guest_profiles" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "guest_profiles_select_own" ON "public"."guest_profiles" FOR SELECT TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "guest_profiles_update_own" ON "public"."guest_profiles" FOR UPDATE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id")) WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



ALTER TABLE "public"."guest_requests" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "guest_requests_select" ON "public"."guest_requests" FOR SELECT TO "authenticated" USING ((("guest_user_id" = ( SELECT "auth"."uid"() AS "uid")) OR "private"."user_can_access_ai_dashboard_assistant_org"("organization_id")));



ALTER TABLE "public"."guest_reviews" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."guest_saved_properties" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."guest_submissions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."help_center_faqs" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "help_center_faqs_select" ON "public"."help_center_faqs" FOR SELECT TO "authenticated" USING (("is_published" = true));



ALTER TABLE "public"."host_guest_reviews" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."host_playbook_articles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."identity_verification_sessions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."identity_verifications" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."import_batch_rows" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."import_batches" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."inbox_thread_metrics" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."listing_slug_redirects" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."maintenance_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."maintenance_telegram_reminder_log" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."marketing_ai_post_versions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."marketing_ai_sessions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."marketing_calendar_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."marketing_generation_jobs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."marketing_generation_references" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."marketing_media_assets" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."marketing_plan_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."marketing_planner_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."marketing_plans" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."marketing_post_metrics" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."marketing_publications" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."marketing_templates" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."marketing_themes" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."marketing_trend_manual_topics" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."marketing_trend_overrides" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."marketing_trend_runs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."marketing_trend_source_cache" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."marketing_trend_topics" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."meta_inbox_oauth_state" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."meta_sync_state" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."meta_webhook_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."notification_preferences" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "notification_preferences_delete_own" ON "public"."notification_preferences" FOR DELETE TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "notification_preferences_insert_own" ON "public"."notification_preferences" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "notification_preferences_select_own" ON "public"."notification_preferences" FOR SELECT TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "notification_preferences_update_own" ON "public"."notification_preferences" FOR UPDATE TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."notification_reads" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "notification_reads_insert" ON "public"."notification_reads" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "notification_reads_select" ON "public"."notification_reads" FOR SELECT TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."notifications" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "notifications_select" ON "public"."notifications" FOR SELECT TO "authenticated" USING ("private"."user_can_access_org_notifications"("organization_id"));



ALTER TABLE "public"."ops_reports" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."org_billing_details" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."org_billing_ledger" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."org_billing_notifications" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."org_payment_transactions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."org_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."org_subscription_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."org_subscription_properties" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."org_subscriptions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."organization_custom_roles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."organization_invitations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."organization_members" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."organizations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."parking_blocked_dates" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."parking_booking_broadcasts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."parking_custom_roles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."parking_invitations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."parking_members" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."parking_payment_transactions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."parking_pricing_date_overrides" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."parking_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."parkings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."plan_price_migrations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."platform_analytics_benchmark_cache" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."platform_host_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."platform_parking_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."platform_payment_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."platform_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."platform_super_admins" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."pricing_plans" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."processed_emails" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."processed_paymongo_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."properties" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."property_analytics_reviews" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."property_blocked_dates" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."property_calendar_export" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."property_calendar_feeds" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."property_cancellation_policy_versions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."property_custom_roles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."property_guest_essentials" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."property_invitations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."property_members" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."property_page_views" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."property_pricing_date_overrides" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."property_settings_copy_log" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."property_smart_pricing_recommendations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."property_smart_pricing_runs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."property_smart_pricing_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."property_template_contents" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."property_template_folders" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."public_listing_catalog_version" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."public_listing_search" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."public_page_configs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."push_subscriptions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "push_subscriptions_delete_own" ON "public"."push_subscriptions" FOR DELETE TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "push_subscriptions_select_own" ON "public"."push_subscriptions" FOR SELECT TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."query_cache" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."rate_limit_blocks" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."request_idempotency" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."request_rate_limits" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."review_automation_rules" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."review_reports" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."settings_verification_challenges" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."social_channel_connections" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "social_channel_connections_select" ON "public"."social_channel_connections" FOR SELECT TO "authenticated" USING ("private"."user_can_access_org_inbox"("organization_id"));



ALTER TABLE "public"."social_conversations" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "social_conversations_select" ON "public"."social_conversations" FOR SELECT TO "authenticated" USING (("private"."user_can_access_org_inbox"("organization_id") OR (("platform" = 'web'::"text") AND ("guest_user_id" = ( SELECT "auth"."uid"() AS "uid")))));



ALTER TABLE "public"."social_inbox_settings" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "social_inbox_settings_select" ON "public"."social_inbox_settings" FOR SELECT TO "authenticated" USING ("private"."user_can_access_org_inbox"("organization_id"));



ALTER TABLE "public"."social_messages" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "social_messages_select" ON "public"."social_messages" FOR SELECT TO "authenticated" USING (("private"."user_can_access_org_inbox"("organization_id") OR "private"."user_can_access_guest_web_conversation"("conversation_id")));



ALTER TABLE "public"."social_reply_templates" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "social_reply_templates_select" ON "public"."social_reply_templates" FOR SELECT TO "authenticated" USING ("private"."user_can_access_org_inbox"("organization_id"));



ALTER TABLE "public"."super_admin_audit_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."super_admin_verification_challenges" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."superhost_assessment_runs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."support_ticket_messages" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "support_ticket_messages_select" ON "public"."support_ticket_messages" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."support_tickets" "t"
  WHERE (("t"."id" = "support_ticket_messages"."ticket_id") AND "private"."user_can_access_org_support_tickets"("t"."organization_id")))));



ALTER TABLE "public"."support_tickets" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "support_tickets_select" ON "public"."support_tickets" FOR SELECT TO "authenticated" USING ("private"."user_can_access_org_support_tickets"("organization_id"));



ALTER TABLE "public"."system_health_probe_results" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."system_job_heartbeats" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."telegram_admin_notification_log" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."telegram_admin_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."telegram_chat_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."telegram_delivery_control" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."telegram_finance_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."telegram_maintenance_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."telegram_marketing_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."telegram_message_log" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."telegram_parking_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."telegram_staff_notification_log" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."telegram_staff_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_ui_preferences" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "user_ui_preferences_insert_own" ON "public"."user_ui_preferences" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "user_ui_preferences_select_own" ON "public"."user_ui_preferences" FOR SELECT TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "user_ui_preferences_update_own" ON "public"."user_ui_preferences" FOR UPDATE TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."voice_receptionist_sessions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."voice_receptionist_start_attempts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."voice_receptionist_tool_metrics" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."voice_receptionist_transcript_turns" ENABLE ROW LEVEL SECURITY;




ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";






ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."notifications";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."social_conversations";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."social_messages";









GRANT USAGE ON SCHEMA "private" TO "authenticated";
GRANT USAGE ON SCHEMA "private" TO "service_role";



GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";








































































































































































































































































REVOKE ALL ON FUNCTION "private"."user_can_access_ai_dashboard_assistant_org"("p_org_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "private"."user_can_access_ai_dashboard_assistant_org"("p_org_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "private"."user_can_access_ai_dashboard_assistant_org"("p_org_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "private"."user_can_access_guest_submission"("p_property_id" "uuid", "p_parking_id" "uuid", "p_broadcast_org_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "private"."user_can_access_guest_submission"("p_property_id" "uuid", "p_parking_id" "uuid", "p_broadcast_org_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "private"."user_can_access_guest_submission"("p_property_id" "uuid", "p_parking_id" "uuid", "p_broadcast_org_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "private"."user_can_access_guest_submission_broadcast_org"("p_org_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "private"."user_can_access_guest_submission_broadcast_org"("p_org_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "private"."user_can_access_guest_submission_broadcast_org"("p_org_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "private"."user_can_access_guest_submission_parking"("p_parking_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "private"."user_can_access_guest_submission_parking"("p_parking_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "private"."user_can_access_guest_submission_parking"("p_parking_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "private"."user_can_access_guest_submission_property"("p_property_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "private"."user_can_access_guest_submission_property"("p_property_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "private"."user_can_access_guest_submission_property"("p_property_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "private"."user_can_access_guest_web_conversation"("p_conversation_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "private"."user_can_access_guest_web_conversation"("p_conversation_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "private"."user_can_access_guest_web_conversation"("p_conversation_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "private"."user_can_access_org_inbox"("p_org_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "private"."user_can_access_org_inbox"("p_org_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "private"."user_can_access_org_inbox"("p_org_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "private"."user_can_access_org_notifications"("p_org_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "private"."user_can_access_org_notifications"("p_org_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "private"."user_can_access_org_notifications"("p_org_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "private"."user_can_access_org_support_tickets"("p_org_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "private"."user_can_access_org_support_tickets"("p_org_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "private"."user_can_access_org_support_tickets"("p_org_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "private"."user_can_read_activity_broadcast"("p_topic" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "private"."user_can_read_activity_broadcast"("p_topic" "text") TO "authenticated";
GRANT ALL ON FUNCTION "private"."user_can_read_activity_broadcast"("p_topic" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."activity_log_block_mutation"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."activity_log_broadcast"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."activity_log_delete_net"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."activity_log_guest_submissions"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."adjust_ai_platform_org_credit_wallet"("p_organization_id" "uuid", "p_credits_delta" numeric) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."adjust_ai_platform_org_credit_wallet"("p_organization_id" "uuid", "p_credits_delta" numeric) TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_set_cancellation_policy_snapshot"("p_booking_id" "uuid", "p_snapshot" "jsonb", "p_reason" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_set_cancellation_policy_snapshot"("p_booking_id" "uuid", "p_snapshot" "jsonb", "p_reason" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."assign_org_payment_receipt"("p_transaction_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."assign_org_payment_receipt"("p_transaction_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."bump_rate_limit"("p_scope" "text", "p_identity" "text", "p_window_start" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."bump_rate_limit"("p_scope" "text", "p_identity" "text", "p_window_start" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cancel_org_subscription_to_free"("p_org_subscription_id" "uuid", "p_target_plan_id" "uuid", "p_previous_status" "text", "p_changed_by" "uuid", "p_ended_reason" "text", "p_note" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cancel_org_subscription_to_free"("p_org_subscription_id" "uuid", "p_target_plan_id" "uuid", "p_previous_status" "text", "p_changed_by" "uuid", "p_ended_reason" "text", "p_note" "text") TO "service_role";



GRANT ALL ON TABLE "public"."guest_submissions" TO "authenticated";
GRANT ALL ON TABLE "public"."guest_submissions" TO "service_role";
GRANT ALL ON TABLE "public"."guest_submissions" TO "anon";



REVOKE ALL ON FUNCTION "public"."claim_parking_booking_slot"("p_booking_id" "uuid", "p_parking_id" "uuid", "p_endorsement_note" "text", "p_payment_expires_at" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."claim_parking_booking_slot"("p_booking_id" "uuid", "p_parking_id" "uuid", "p_endorsement_note" "text", "p_payment_expires_at" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."delete_voice_receptionist_transcript"("p_session_id" "uuid", "p_guest_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."delete_voice_receptionist_transcript"("p_session_id" "uuid", "p_guest_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."end_voice_receptionist_session"("p_session_id" "uuid", "p_guest_user_id" "uuid", "p_end_reason" "text", "p_failure_code" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."end_voice_receptionist_session"("p_session_id" "uuid", "p_guest_user_id" "uuid", "p_end_reason" "text", "p_failure_code" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."ensure_telegram_multi_property_cron_dispatch"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."ensure_telegram_multi_property_cron_dispatch"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_ops_weekly_metrics"("p_since" timestamp with time zone, "p_until" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_ops_weekly_metrics"("p_since" timestamp with time zone, "p_until" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_system_health_capacity"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_system_health_capacity"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_system_health_snapshot"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_system_health_snapshot"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_voice_receptionist_operational_metrics"("p_days" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_voice_receptionist_operational_metrics"("p_days" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."guard_guest_submission_property_live"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."guest_reputation"("p_guest_user_id" "uuid", "p_identity_key" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."guest_reputation"("p_guest_user_id" "uuid", "p_identity_key" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."host_review_due_counts"("p_property_ids" "uuid"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."host_review_due_counts"("p_property_ids" "uuid"[]) TO "service_role";



REVOKE ALL ON FUNCTION "public"."host_reviews_to_write"("p_property_id" "uuid", "p_after_closes_at" timestamp with time zone, "p_after_booking_id" "uuid", "p_limit" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."host_reviews_to_write"("p_property_id" "uuid", "p_after_closes_at" timestamp with time zone, "p_after_booking_id" "uuid", "p_limit" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."host_reviews_to_write_for_properties"("p_property_ids" "uuid"[], "p_limit" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."host_reviews_to_write_for_properties"("p_property_ids" "uuid"[], "p_limit" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."inbox_apply_meta_edit"("p_organization_id" "uuid", "p_external_message_id" "text", "p_body_text" "text", "p_edited_at" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."inbox_apply_meta_edit"("p_organization_id" "uuid", "p_external_message_id" "text", "p_body_text" "text", "p_edited_at" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."inbox_apply_meta_message"("p" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."inbox_apply_meta_message"("p" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."inbox_apply_meta_reaction"("p_organization_id" "uuid", "p_external_message_id" "text", "p_reactions" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."inbox_apply_meta_reaction"("p_organization_id" "uuid", "p_external_message_id" "text", "p_reactions" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."inbox_apply_meta_read"("p_organization_id" "uuid", "p_platform" "text", "p_external_thread_id" "text", "p_read_at" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."inbox_apply_meta_read"("p_organization_id" "uuid", "p_platform" "text", "p_external_thread_id" "text", "p_read_at" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."inbox_apply_meta_referral"("p_organization_id" "uuid", "p_platform" "text", "p_external_thread_id" "text", "p_referral" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."inbox_apply_meta_referral"("p_organization_id" "uuid", "p_platform" "text", "p_external_thread_id" "text", "p_referral" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."inbox_apply_meta_seen"("p_organization_id" "uuid", "p_external_message_id" "text", "p_read_at" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."inbox_apply_meta_seen"("p_organization_id" "uuid", "p_external_message_id" "text", "p_read_at" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."inbox_apply_meta_unsend"("p_organization_id" "uuid", "p_external_message_id" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."inbox_apply_meta_unsend"("p_organization_id" "uuid", "p_external_message_id" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."inbox_broadcast"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."inbox_bump_conversation"("p_conversation_id" "uuid", "p_sent_at" timestamp with time zone, "p_direction" "text", "p_subject_preview" "text", "p_last_inbound_at" timestamp with time zone, "p_messaging_window_expires_at" timestamp with time zone, "p_unread_delta" integer, "p_guest_unread_delta" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."inbox_bump_conversation"("p_conversation_id" "uuid", "p_sent_at" timestamp with time zone, "p_direction" "text", "p_subject_preview" "text", "p_last_inbound_at" timestamp with time zone, "p_messaging_window_expires_at" timestamp with time zone, "p_unread_delta" integer, "p_guest_unread_delta" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."inbox_changed_conversations"("p_organization_id" "uuid", "p_since" timestamp with time zone, "p_limit" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."inbox_changed_conversations"("p_organization_id" "uuid", "p_since" timestamp with time zone, "p_limit" integer) TO "service_role";



GRANT ALL ON TABLE "public"."social_messages" TO "anon";
GRANT ALL ON TABLE "public"."social_messages" TO "authenticated";
GRANT ALL ON TABLE "public"."social_messages" TO "service_role";



REVOKE ALL ON FUNCTION "public"."inbox_changed_messages"("p_organization_id" "uuid", "p_conversation_id" "uuid", "p_since" timestamp with time zone, "p_limit" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."inbox_changed_messages"("p_organization_id" "uuid", "p_conversation_id" "uuid", "p_since" timestamp with time zone, "p_limit" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."inbox_mark_host_read"("p_organization_id" "uuid", "p_conversation_id" "uuid", "p_read_at" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."inbox_mark_host_read"("p_organization_id" "uuid", "p_conversation_id" "uuid", "p_read_at" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."increment_ai_dashboard_assistant_usage_daily"("p_organization_id" "uuid", "p_usage_date" "date", "p_messages" integer, "p_write_actions" integer, "p_credits" numeric) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."increment_ai_dashboard_assistant_usage_daily"("p_organization_id" "uuid", "p_usage_date" "date", "p_messages" integer, "p_write_actions" integer, "p_credits" numeric) TO "service_role";



REVOKE ALL ON FUNCTION "public"."increment_ai_platform_property_usage_daily"("p_organization_id" "uuid", "p_property_id" "uuid", "p_usage_date" "date", "p_call_count" integer, "p_input_tokens" bigint, "p_output_tokens" bigint, "p_estimated_cost_usd" numeric, "p_credits_consumed" numeric) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."increment_ai_platform_property_usage_daily"("p_organization_id" "uuid", "p_property_id" "uuid", "p_usage_date" "date", "p_call_count" integer, "p_input_tokens" bigint, "p_output_tokens" bigint, "p_estimated_cost_usd" numeric, "p_credits_consumed" numeric) TO "service_role";



REVOKE ALL ON FUNCTION "public"."increment_ai_platform_usage_daily"("p_organization_id" "uuid", "p_usage_date" "date", "p_call_count" integer, "p_input_tokens" bigint, "p_output_tokens" bigint, "p_estimated_cost_usd" numeric, "p_credits_consumed" numeric) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."increment_ai_platform_usage_daily"("p_organization_id" "uuid", "p_usage_date" "date", "p_call_count" integer, "p_input_tokens" bigint, "p_output_tokens" bigint, "p_estimated_cost_usd" numeric, "p_credits_consumed" numeric) TO "service_role";



REVOKE ALL ON FUNCTION "public"."is_voice_receptionist_mint_failure_rate_high"("p_days" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_voice_receptionist_mint_failure_rate_high"("p_days" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."list_active_wrapper_rate_limits"("p_since" timestamp with time zone, "p_min_count" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."list_active_wrapper_rate_limits"("p_since" timestamp with time zone, "p_min_count" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."list_all_organizations_for_platform_admin"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."list_all_organizations_for_platform_admin"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."list_bookings_page"("p_org_id" "uuid", "p_property_id" "uuid", "p_parking_id" "uuid", "p_property_ids" "uuid"[], "p_parking_ids" "uuid"[], "p_extra_booking_ids" "uuid"[], "p_booking_kind" "text", "p_q" "text", "p_status" "text"[], "p_from" "date", "p_to" "date", "p_has_pets" boolean, "p_need_parking" boolean, "p_sort" "text", "p_page" integer, "p_limit" integer, "p_show_completed" boolean, "p_expand_imported" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."list_bookings_page"("p_org_id" "uuid", "p_property_id" "uuid", "p_parking_id" "uuid", "p_property_ids" "uuid"[], "p_parking_ids" "uuid"[], "p_extra_booking_ids" "uuid"[], "p_booking_kind" "text", "p_q" "text", "p_status" "text"[], "p_from" "date", "p_to" "date", "p_has_pets" boolean, "p_need_parking" boolean, "p_sort" "text", "p_page" integer, "p_limit" integer, "p_show_completed" boolean, "p_expand_imported" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."list_marketing_ai_sessions"("p_property_id" "uuid", "p_output" "text", "p_query" "text", "p_deleted" boolean, "p_cursor_at" timestamp with time zone, "p_cursor_id" "uuid", "p_limit" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."list_marketing_ai_sessions"("p_property_id" "uuid", "p_output" "text", "p_query" "text", "p_deleted" boolean, "p_cursor_at" timestamp with time zone, "p_cursor_id" "uuid", "p_limit" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."list_marketing_library"("p_property_id" "uuid", "p_content_type" "text", "p_kind" "text", "p_theme_key" "text", "p_query" "text", "p_aspect" "text", "p_deleted" boolean, "p_sort" "text", "p_cursor_key" "text", "p_cursor_id" "uuid", "p_limit" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."list_marketing_library"("p_property_id" "uuid", "p_content_type" "text", "p_kind" "text", "p_theme_key" "text", "p_query" "text", "p_aspect" "text", "p_deleted" boolean, "p_sort" "text", "p_cursor_key" "text", "p_cursor_id" "uuid", "p_limit" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."list_user_organizations"("p_user_id" "uuid", "p_platform_admin" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."list_user_organizations"("p_user_id" "uuid", "p_platform_admin" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."marketing_media_org_usage"("p_org_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."marketing_media_org_usage"("p_org_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."marketing_media_orphan_objects"("p_min_age_hours" integer, "p_limit" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."marketing_media_orphan_objects"("p_min_age_hours" integer, "p_limit" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."marketing_media_platform_usage"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."marketing_media_platform_usage"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."marketing_media_touch"("p_property_id" "uuid", "p_ids" "uuid"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."marketing_media_touch"("p_property_id" "uuid", "p_ids" "uuid"[]) TO "service_role";



REVOKE ALL ON FUNCTION "public"."marketing_media_usage"("p_property_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."marketing_media_usage"("p_property_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."marketing_media_used_in"("p_property_id" "uuid", "p_ids" "uuid"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."marketing_media_used_in"("p_property_id" "uuid", "p_ids" "uuid"[]) TO "service_role";



REVOKE ALL ON FUNCTION "public"."marketing_template_usage"("p_property_id" "uuid", "p_content_type" "text", "p_theme_key" "text", "p_since" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."marketing_template_usage"("p_property_id" "uuid", "p_content_type" "text", "p_theme_key" "text", "p_since" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."meta_inbox_outbox_due"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."meta_inbox_outbox_due"() TO "service_role";



GRANT ALL ON TABLE "public"."meta_sync_state" TO "service_role";



REVOKE ALL ON FUNCTION "public"."meta_sync_claim"("p_limit" integer, "p_lock_seconds" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."meta_sync_claim"("p_limit" integer, "p_lock_seconds" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."meta_sync_finish"("p_connection_id" "uuid", "p_next_run_at" timestamp with time zone, "p_watermark" timestamp with time zone, "p_conversations_imported" integer, "p_messages_imported" integer, "p_import_cursor" "text", "p_import_phase" "text", "p_import_completed" boolean, "p_rate_limit_pct" integer, "p_error_code" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."meta_sync_finish"("p_connection_id" "uuid", "p_next_run_at" timestamp with time zone, "p_watermark" timestamp with time zone, "p_conversations_imported" integer, "p_messages_imported" integer, "p_import_cursor" "text", "p_import_phase" "text", "p_import_completed" boolean, "p_rate_limit_pct" integer, "p_error_code" "text") TO "service_role";



GRANT ALL ON TABLE "public"."meta_webhook_events" TO "service_role";



REVOKE ALL ON FUNCTION "public"."meta_webhook_claim"("p_limit" integer, "p_lock_seconds" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."meta_webhook_claim"("p_limit" integer, "p_lock_seconds" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."meta_webhook_complete"("p_id" "uuid", "p_status" "text", "p_result" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."meta_webhook_complete"("p_id" "uuid", "p_status" "text", "p_result" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."meta_webhook_enqueue"("p_events" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."meta_webhook_enqueue"("p_events" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."meta_webhook_fail"("p_id" "uuid", "p_error" "text", "p_retry_in_seconds" integer, "p_dead" boolean, "p_organization_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."meta_webhook_fail"("p_id" "uuid", "p_error" "text", "p_retry_in_seconds" integer, "p_dead" boolean, "p_organization_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."notify_push_fanout"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."org_billing_balance"("p_organization_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."org_billing_balance"("p_organization_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."org_review_summary"("p_organization_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."org_review_summary"("p_organization_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."pls_bump_catalog_version"("p_family" "text") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."pls_refresh_development"("p_id" "uuid") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."pls_refresh_parking"("p_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."pls_refresh_parking"("p_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."pls_refresh_property"("p_id" "uuid") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."pls_trg_developments"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."pls_trg_parking_settings"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."pls_trg_parkings"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."pls_trg_properties"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."pls_trg_property_child"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."property_review_summary"("p_property_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."property_review_summary"("p_property_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."prune_calendar_sync_history"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."prune_calendar_sync_history"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."prune_meta_webhook_events"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."prune_meta_webhook_events"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."prune_operational_tables"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."prune_operational_tables"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."public_listing_catalog_versions"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."public_listing_catalog_versions"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."public_listing_place_groups"("p_family" "text", "p_group_offset" integer, "p_group_limit" integer, "p_preview_size" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."public_listing_place_groups"("p_family" "text", "p_group_offset" integer, "p_group_limit" integer, "p_preview_size" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."publish_booking_reviews"("p_booking_id" "uuid", "p_force" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."publish_booking_reviews"("p_booking_id" "uuid", "p_force" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."publish_marketing_trend_run"("p_run_id" "uuid", "p_run_date" "date", "p_today" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."publish_marketing_trend_run"("p_run_id" "uuid", "p_run_date" "date", "p_today" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."purge_activity_log"("p_retention_months" integer, "p_max_rows" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."purge_activity_log"("p_retention_months" integer, "p_max_rows" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."purge_deleted_marketing_ai_sessions"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."purge_deleted_marketing_ai_sessions"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."purge_deleted_marketing_templates"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."purge_deleted_marketing_templates"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."record_calendar_export_read"("p_property_id" "uuid", "p_channel" "text", "p_ranges_hash" "text", "p_ranges" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."record_calendar_export_read"("p_property_id" "uuid", "p_channel" "text", "p_ranges_hash" "text", "p_ranges" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."record_listing_slug_change"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."record_system_job_heartbeat"("p_job_name" "text", "p_ok" boolean, "p_started_at" timestamp with time zone, "p_duration_ms" integer, "p_error" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."record_system_job_heartbeat"("p_job_name" "text", "p_ok" boolean, "p_started_at" timestamp with time zone, "p_duration_ms" integer, "p_error" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."reserve_marketing_media_upload"("p_org_id" "uuid", "p_property_id" "uuid", "p_kind" "text", "p_bytes" bigint, "p_duration_ms" integer, "p_hash" "text", "p_limits" "jsonb", "p_storage_path" "text", "p_poster_path" "text", "p_mime_type" "text", "p_file_name" "text", "p_source" "text", "p_created_by" "uuid", "p_asset_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."reserve_marketing_media_upload"("p_org_id" "uuid", "p_property_id" "uuid", "p_kind" "text", "p_bytes" bigint, "p_duration_ms" integer, "p_hash" "text", "p_limits" "jsonb", "p_storage_path" "text", "p_poster_path" "text", "p_mime_type" "text", "p_file_name" "text", "p_source" "text", "p_created_by" "uuid", "p_asset_id" "uuid") TO "service_role";



GRANT ALL ON TABLE "public"."voice_receptionist_sessions" TO "anon";
GRANT ALL ON TABLE "public"."voice_receptionist_sessions" TO "authenticated";
GRANT ALL ON TABLE "public"."voice_receptionist_sessions" TO "service_role";



REVOKE ALL ON FUNCTION "public"."reserve_voice_receptionist_session"("p_property_id" "uuid", "p_guest_user_id" "uuid", "p_conversation_id" "uuid", "p_max_daily" integer, "p_max_concurrent" integer, "p_provider_model" "text", "p_protocol_version" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."reserve_voice_receptionist_session"("p_property_id" "uuid", "p_guest_user_id" "uuid", "p_conversation_id" "uuid", "p_max_daily" integer, "p_max_concurrent" integer, "p_provider_model" "text", "p_protocol_version" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."resolve_listing_slug_redirect"("p_family" "text", "p_slug" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."resolve_listing_slug_redirect"("p_family" "text", "p_slug" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."resolve_property_access"("p_property_id" "uuid", "p_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."resolve_property_access"("p_property_id" "uuid", "p_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."review_stats_by_property"("p_property_ids" "uuid"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."review_stats_by_property"("p_property_ids" "uuid"[]) TO "service_role";



REVOKE ALL ON FUNCTION "public"."review_summary_for_properties"("p_property_ids" "uuid"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."review_summary_for_properties"("p_property_ids" "uuid"[]) TO "service_role";



REVOKE ALL ON FUNCTION "public"."run_ai_data_retention"("p_tool_calls_days" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."run_ai_data_retention"("p_tool_calls_days" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."search_ai_assistant_knowledge_base"("p_query" "text", "p_limit" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."search_ai_assistant_knowledge_base"("p_query" "text", "p_limit" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."search_public_developments"("p" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."search_public_developments"("p" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."search_public_parkings"("p" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."search_public_parkings"("p" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."search_public_properties"("p" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."search_public_properties"("p" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."set_org_setup_guide_state"("p_org_id" "uuid", "p_patch" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_org_setup_guide_state"("p_org_id" "uuid", "p_patch" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."super_admin_ai_usage_by_plan"("p_since" timestamp with time zone, "p_month_start" "date") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."super_admin_ai_usage_by_plan"("p_since" timestamp with time zone, "p_month_start" "date") TO "service_role";



REVOKE ALL ON FUNCTION "public"."super_admin_ai_usage_daily"("p_since" "date") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."super_admin_ai_usage_daily"("p_since" "date") TO "service_role";



REVOKE ALL ON FUNCTION "public"."super_admin_ai_usage_features"("p_since" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."super_admin_ai_usage_features"("p_since" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."super_admin_ai_usage_top_orgs"("p_since" timestamp with time zone, "p_month_start" "date", "p_today" "date", "p_limit" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."super_admin_ai_usage_top_orgs"("p_since" timestamp with time zone, "p_month_start" "date", "p_today" "date", "p_limit" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."super_admin_assistant_latency"("p_since" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."super_admin_assistant_latency"("p_since" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."super_admin_assistant_plan_outcomes"("p_since" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."super_admin_assistant_plan_outcomes"("p_since" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."super_admin_assistant_turn_telemetry"("p_since" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."super_admin_assistant_turn_telemetry"("p_since" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."super_admin_marketing_generation_rollup"("p_since" timestamp with time zone, "p_unbilled_before" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."super_admin_marketing_generation_rollup"("p_since" timestamp with time zone, "p_unbilled_before" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."super_admin_search_hosts"("search_query" "text", "page_limit" integer, "page_offset" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."super_admin_search_hosts"("search_query" "text", "page_limit" integer, "page_offset" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_activity_log_retention_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_activity_log_retention_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_analytics_ai_review_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_analytics_ai_review_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_calendar_sync_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_calendar_sync_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_cancellation_refund_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_cancellation_refund_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_contract_expiry_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_contract_expiry_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_dashboard_assistant_expire_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_dashboard_assistant_expire_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_identity_purge_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_identity_purge_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_marketing_ai_sessions_purge_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_marketing_ai_sessions_purge_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_marketing_generation_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_marketing_generation_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_marketing_media_sweeper_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_marketing_media_sweeper_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_marketing_planner_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_marketing_planner_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_marketing_publish_scheduler_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_marketing_publish_scheduler_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_marketing_templates_purge_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_marketing_templates_purge_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_marketing_trends_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_marketing_trends_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_marketing_trends_weekly_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_marketing_trends_weekly_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_meta_inbox_webhook_healthcheck_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_meta_inbox_webhook_healthcheck_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_meta_inbox_worker_cron"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_meta_inbox_worker_cron"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_ops_report_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_ops_report_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_parking_broadcast_expire_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_parking_broadcast_expire_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_parking_completion_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_parking_completion_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_parking_reminder_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_parking_reminder_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_pending_review_expiry_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_pending_review_expiry_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_platform_billing_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_platform_billing_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_pre_arrival_reminder_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_pre_arrival_reminder_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_property_page_views_prune_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_property_page_views_prune_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_query_cache_sweep_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_query_cache_sweep_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_review_lifecycle_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_review_lifecycle_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_sd_refund_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_sd_refund_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_smart_pricing_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_smart_pricing_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_superhost_assessment_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_superhost_assessment_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_telegram_admin_hourly_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_telegram_admin_hourly_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_telegram_finance_daily_cron_job"("p_slot" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_telegram_finance_daily_cron_job"("p_slot" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_telegram_maintenance_hourly_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_telegram_maintenance_hourly_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_telegram_marketing_daily_cron_jobs"("p_slots" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_telegram_marketing_daily_cron_jobs"("p_slots" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_telegram_message_log_prune_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_telegram_message_log_prune_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_telegram_staff_daily_cron_job"("p_slot" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_telegram_staff_daily_cron_job"("p_slot" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_voice_receptionist_canary_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_voice_receptionist_canary_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_voice_receptionist_reaper_cron_job"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_voice_receptionist_reaper_cron_job"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."telegram_message_log_prune"("p_retain_days" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."telegram_message_log_prune"("p_retain_days" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."unblock_parking_blocked_dates"("p_parking_id" "uuid", "p_date_keys" "date"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."unblock_parking_blocked_dates"("p_parking_id" "uuid", "p_date_keys" "date"[]) TO "service_role";



REVOKE ALL ON FUNCTION "public"."unblock_property_blocked_dates"("p_property_id" "uuid", "p_date_keys" "date"[], "p_source_filter" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."unblock_property_blocked_dates"("p_property_id" "uuid", "p_date_keys" "date"[], "p_source_filter" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."user_can_read_inbox_broadcast"("p_topic" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."user_can_read_inbox_broadcast"("p_topic" "text") TO "authenticated";
























GRANT ALL ON TABLE "public"."activity_log" TO "anon";
GRANT ALL ON TABLE "public"."activity_log" TO "authenticated";
GRANT ALL ON TABLE "public"."activity_log" TO "service_role";



GRANT ALL ON TABLE "public"."ai_assistant_eval_runs" TO "service_role";
GRANT ALL ON TABLE "public"."ai_assistant_eval_runs" TO "anon";
GRANT ALL ON TABLE "public"."ai_assistant_eval_runs" TO "authenticated";



GRANT ALL ON TABLE "public"."ai_dashboard_assistant_action_audit" TO "anon";
GRANT ALL ON TABLE "public"."ai_dashboard_assistant_action_audit" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_dashboard_assistant_action_audit" TO "service_role";



GRANT ALL ON TABLE "public"."ai_dashboard_assistant_action_plans" TO "anon";
GRANT ALL ON TABLE "public"."ai_dashboard_assistant_action_plans" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_dashboard_assistant_action_plans" TO "service_role";



GRANT ALL ON TABLE "public"."ai_dashboard_assistant_conversations" TO "anon";
GRANT ALL ON TABLE "public"."ai_dashboard_assistant_conversations" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_dashboard_assistant_conversations" TO "service_role";



GRANT ALL ON TABLE "public"."ai_dashboard_assistant_feedback" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_dashboard_assistant_feedback" TO "service_role";
GRANT ALL ON TABLE "public"."ai_dashboard_assistant_feedback" TO "anon";



GRANT ALL ON TABLE "public"."ai_dashboard_assistant_global_settings" TO "anon";
GRANT ALL ON TABLE "public"."ai_dashboard_assistant_global_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_dashboard_assistant_global_settings" TO "service_role";



GRANT ALL ON TABLE "public"."ai_dashboard_assistant_knowledge_base" TO "anon";
GRANT ALL ON TABLE "public"."ai_dashboard_assistant_knowledge_base" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_dashboard_assistant_knowledge_base" TO "service_role";



GRANT ALL ON TABLE "public"."ai_dashboard_assistant_messages" TO "anon";
GRANT ALL ON TABLE "public"."ai_dashboard_assistant_messages" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_dashboard_assistant_messages" TO "service_role";



GRANT ALL ON TABLE "public"."ai_dashboard_assistant_org_settings" TO "anon";
GRANT ALL ON TABLE "public"."ai_dashboard_assistant_org_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_dashboard_assistant_org_settings" TO "service_role";



GRANT ALL ON TABLE "public"."ai_dashboard_assistant_pending_actions" TO "anon";
GRANT ALL ON TABLE "public"."ai_dashboard_assistant_pending_actions" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_dashboard_assistant_pending_actions" TO "service_role";



GRANT ALL ON TABLE "public"."ai_dashboard_assistant_usage_daily" TO "anon";
GRANT ALL ON TABLE "public"."ai_dashboard_assistant_usage_daily" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_dashboard_assistant_usage_daily" TO "service_role";



GRANT ALL ON TABLE "public"."ai_limit_assignments" TO "anon";
GRANT ALL ON TABLE "public"."ai_limit_assignments" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_limit_assignments" TO "service_role";



GRANT ALL ON TABLE "public"."ai_limit_profiles" TO "anon";
GRANT ALL ON TABLE "public"."ai_limit_profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_limit_profiles" TO "service_role";



GRANT ALL ON TABLE "public"."ai_platform_global_settings" TO "anon";
GRANT ALL ON TABLE "public"."ai_platform_global_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_platform_global_settings" TO "service_role";



GRANT ALL ON TABLE "public"."ai_platform_org_credit_ledger" TO "anon";
GRANT ALL ON TABLE "public"."ai_platform_org_credit_ledger" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_platform_org_credit_ledger" TO "service_role";



GRANT ALL ON TABLE "public"."ai_platform_org_credit_wallet" TO "anon";
GRANT ALL ON TABLE "public"."ai_platform_org_credit_wallet" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_platform_org_credit_wallet" TO "service_role";



GRANT ALL ON TABLE "public"."ai_platform_org_settings" TO "anon";
GRANT ALL ON TABLE "public"."ai_platform_org_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_platform_org_settings" TO "service_role";



GRANT ALL ON TABLE "public"."ai_platform_property_settings" TO "anon";
GRANT ALL ON TABLE "public"."ai_platform_property_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_platform_property_settings" TO "service_role";



GRANT ALL ON TABLE "public"."ai_platform_property_usage_daily" TO "anon";
GRANT ALL ON TABLE "public"."ai_platform_property_usage_daily" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_platform_property_usage_daily" TO "service_role";



GRANT ALL ON TABLE "public"."ai_platform_response_cache" TO "anon";
GRANT ALL ON TABLE "public"."ai_platform_response_cache" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_platform_response_cache" TO "service_role";



GRANT ALL ON TABLE "public"."ai_platform_usage_daily" TO "anon";
GRANT ALL ON TABLE "public"."ai_platform_usage_daily" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_platform_usage_daily" TO "service_role";



GRANT ALL ON TABLE "public"."ai_platform_usage_events" TO "anon";
GRANT ALL ON TABLE "public"."ai_platform_usage_events" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_platform_usage_events" TO "service_role";



GRANT ALL ON TABLE "public"."ai_voice_receptionist_org_settings" TO "service_role";
GRANT ALL ON TABLE "public"."ai_voice_receptionist_org_settings" TO "anon";
GRANT ALL ON TABLE "public"."ai_voice_receptionist_org_settings" TO "authenticated";



GRANT ALL ON SEQUENCE "public"."app_settings_id_seq" TO "service_role";
GRANT ALL ON SEQUENCE "public"."app_settings_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."app_settings_id_seq" TO "authenticated";



GRANT ALL ON TABLE "public"."app_settings" TO "anon";
GRANT ALL ON TABLE "public"."app_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."app_settings" TO "service_role";



GRANT ALL ON TABLE "public"."booking_ai_reviews" TO "anon";
GRANT ALL ON TABLE "public"."booking_ai_reviews" TO "authenticated";
GRANT ALL ON TABLE "public"."booking_ai_reviews" TO "service_role";



GRANT ALL ON TABLE "public"."booking_cancellation_requests" TO "anon";
GRANT ALL ON TABLE "public"."booking_cancellation_requests" TO "authenticated";
GRANT ALL ON TABLE "public"."booking_cancellation_requests" TO "service_role";



GRANT ALL ON TABLE "public"."booking_refunds" TO "anon";
GRANT ALL ON TABLE "public"."booking_refunds" TO "authenticated";
GRANT ALL ON TABLE "public"."booking_refunds" TO "service_role";



GRANT ALL ON TABLE "public"."booking_review_windows" TO "anon";
GRANT ALL ON TABLE "public"."booking_review_windows" TO "authenticated";
GRANT ALL ON TABLE "public"."booking_review_windows" TO "service_role";



GRANT ALL ON TABLE "public"."calendar_export_reads" TO "service_role";



GRANT ALL ON SEQUENCE "public"."calendar_export_reads_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."calendar_export_reads_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."calendar_export_reads_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."calendar_sync_events" TO "anon";
GRANT ALL ON TABLE "public"."calendar_sync_events" TO "authenticated";
GRANT ALL ON TABLE "public"."calendar_sync_events" TO "service_role";



GRANT ALL ON SEQUENCE "public"."calendar_sync_events_id_seq" TO "service_role";
GRANT ALL ON SEQUENCE "public"."calendar_sync_events_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."calendar_sync_events_id_seq" TO "authenticated";



GRANT ALL ON TABLE "public"."calendar_sync_runs" TO "service_role";



GRANT ALL ON SEQUENCE "public"."calendar_sync_runs_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."calendar_sync_runs_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."calendar_sync_runs_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."custom_pages" TO "anon";
GRANT ALL ON TABLE "public"."custom_pages" TO "authenticated";
GRANT ALL ON TABLE "public"."custom_pages" TO "service_role";



GRANT ALL ON TABLE "public"."developments" TO "anon";
GRANT ALL ON TABLE "public"."developments" TO "authenticated";
GRANT ALL ON TABLE "public"."developments" TO "service_role";



GRANT ALL ON TABLE "public"."email_suppressions" TO "anon";
GRANT ALL ON TABLE "public"."email_suppressions" TO "authenticated";
GRANT ALL ON TABLE "public"."email_suppressions" TO "service_role";



GRANT ALL ON TABLE "public"."feature_availability_overrides" TO "anon";
GRANT ALL ON TABLE "public"."feature_availability_overrides" TO "authenticated";
GRANT ALL ON TABLE "public"."feature_availability_overrides" TO "service_role";



GRANT ALL ON TABLE "public"."finance_line_items" TO "anon";
GRANT ALL ON TABLE "public"."finance_line_items" TO "authenticated";
GRANT ALL ON TABLE "public"."finance_line_items" TO "service_role";



GRANT ALL ON TABLE "public"."finance_telegram_reminder_log" TO "anon";
GRANT ALL ON TABLE "public"."finance_telegram_reminder_log" TO "authenticated";
GRANT ALL ON TABLE "public"."finance_telegram_reminder_log" TO "service_role";



GRANT ALL ON TABLE "public"."guest_chat_ai_feedback" TO "authenticated";
GRANT ALL ON TABLE "public"."guest_chat_ai_feedback" TO "service_role";
GRANT ALL ON TABLE "public"."guest_chat_ai_feedback" TO "anon";



GRANT ALL ON TABLE "public"."guest_profiles" TO "anon";
GRANT ALL ON TABLE "public"."guest_profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."guest_profiles" TO "service_role";



GRANT ALL ON TABLE "public"."guest_requests" TO "anon";
GRANT ALL ON TABLE "public"."guest_requests" TO "authenticated";
GRANT ALL ON TABLE "public"."guest_requests" TO "service_role";



GRANT ALL ON TABLE "public"."guest_reviews" TO "anon";
GRANT ALL ON TABLE "public"."guest_reviews" TO "authenticated";
GRANT ALL ON TABLE "public"."guest_reviews" TO "service_role";



GRANT ALL ON TABLE "public"."guest_saved_properties" TO "anon";
GRANT ALL ON TABLE "public"."guest_saved_properties" TO "authenticated";
GRANT ALL ON TABLE "public"."guest_saved_properties" TO "service_role";



GRANT ALL ON TABLE "public"."help_center_faqs" TO "anon";
GRANT ALL ON TABLE "public"."help_center_faqs" TO "authenticated";
GRANT ALL ON TABLE "public"."help_center_faqs" TO "service_role";



GRANT ALL ON TABLE "public"."host_guest_reviews" TO "anon";
GRANT ALL ON TABLE "public"."host_guest_reviews" TO "authenticated";
GRANT ALL ON TABLE "public"."host_guest_reviews" TO "service_role";



GRANT ALL ON TABLE "public"."host_playbook_articles" TO "anon";
GRANT ALL ON TABLE "public"."host_playbook_articles" TO "authenticated";
GRANT ALL ON TABLE "public"."host_playbook_articles" TO "service_role";



GRANT ALL ON TABLE "public"."identity_verification_sessions" TO "service_role";



GRANT ALL ON TABLE "public"."identity_verifications" TO "service_role";



GRANT ALL ON TABLE "public"."import_batch_rows" TO "anon";
GRANT ALL ON TABLE "public"."import_batch_rows" TO "authenticated";
GRANT ALL ON TABLE "public"."import_batch_rows" TO "service_role";



GRANT ALL ON TABLE "public"."import_batches" TO "anon";
GRANT ALL ON TABLE "public"."import_batches" TO "authenticated";
GRANT ALL ON TABLE "public"."import_batches" TO "service_role";



GRANT ALL ON TABLE "public"."inbox_thread_metrics" TO "anon";
GRANT ALL ON TABLE "public"."inbox_thread_metrics" TO "authenticated";
GRANT ALL ON TABLE "public"."inbox_thread_metrics" TO "service_role";



GRANT ALL ON TABLE "public"."listing_slug_redirects" TO "anon";
GRANT ALL ON TABLE "public"."listing_slug_redirects" TO "authenticated";
GRANT ALL ON TABLE "public"."listing_slug_redirects" TO "service_role";



GRANT ALL ON TABLE "public"."maintenance_items" TO "anon";
GRANT ALL ON TABLE "public"."maintenance_items" TO "authenticated";
GRANT ALL ON TABLE "public"."maintenance_items" TO "service_role";



GRANT ALL ON TABLE "public"."maintenance_telegram_reminder_log" TO "anon";
GRANT ALL ON TABLE "public"."maintenance_telegram_reminder_log" TO "authenticated";
GRANT ALL ON TABLE "public"."maintenance_telegram_reminder_log" TO "service_role";



GRANT ALL ON TABLE "public"."marketing_ai_post_versions" TO "service_role";
GRANT ALL ON TABLE "public"."marketing_ai_post_versions" TO "anon";
GRANT ALL ON TABLE "public"."marketing_ai_post_versions" TO "authenticated";



GRANT ALL ON TABLE "public"."marketing_ai_sessions" TO "service_role";
GRANT ALL ON TABLE "public"."marketing_ai_sessions" TO "anon";
GRANT ALL ON TABLE "public"."marketing_ai_sessions" TO "authenticated";



GRANT ALL ON TABLE "public"."marketing_calendar_events" TO "anon";
GRANT ALL ON TABLE "public"."marketing_calendar_events" TO "authenticated";
GRANT ALL ON TABLE "public"."marketing_calendar_events" TO "service_role";



GRANT ALL ON TABLE "public"."marketing_generation_jobs" TO "anon";
GRANT ALL ON TABLE "public"."marketing_generation_jobs" TO "authenticated";
GRANT ALL ON TABLE "public"."marketing_generation_jobs" TO "service_role";



GRANT ALL ON TABLE "public"."marketing_generation_references" TO "anon";
GRANT ALL ON TABLE "public"."marketing_generation_references" TO "authenticated";
GRANT ALL ON TABLE "public"."marketing_generation_references" TO "service_role";



GRANT ALL ON TABLE "public"."marketing_media_assets" TO "anon";
GRANT ALL ON TABLE "public"."marketing_media_assets" TO "authenticated";
GRANT ALL ON TABLE "public"."marketing_media_assets" TO "service_role";



GRANT ALL ON TABLE "public"."marketing_plan_items" TO "anon";
GRANT ALL ON TABLE "public"."marketing_plan_items" TO "authenticated";
GRANT ALL ON TABLE "public"."marketing_plan_items" TO "service_role";



GRANT ALL ON TABLE "public"."marketing_planner_settings" TO "anon";
GRANT ALL ON TABLE "public"."marketing_planner_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."marketing_planner_settings" TO "service_role";



GRANT ALL ON TABLE "public"."marketing_plans" TO "anon";
GRANT ALL ON TABLE "public"."marketing_plans" TO "authenticated";
GRANT ALL ON TABLE "public"."marketing_plans" TO "service_role";



GRANT ALL ON TABLE "public"."marketing_post_metrics" TO "anon";
GRANT ALL ON TABLE "public"."marketing_post_metrics" TO "authenticated";
GRANT ALL ON TABLE "public"."marketing_post_metrics" TO "service_role";



GRANT ALL ON TABLE "public"."marketing_publications" TO "anon";
GRANT ALL ON TABLE "public"."marketing_publications" TO "authenticated";
GRANT ALL ON TABLE "public"."marketing_publications" TO "service_role";



GRANT ALL ON TABLE "public"."marketing_templates" TO "anon";
GRANT ALL ON TABLE "public"."marketing_templates" TO "authenticated";
GRANT ALL ON TABLE "public"."marketing_templates" TO "service_role";



GRANT ALL ON TABLE "public"."marketing_themes" TO "service_role";
GRANT ALL ON TABLE "public"."marketing_themes" TO "anon";
GRANT ALL ON TABLE "public"."marketing_themes" TO "authenticated";



GRANT ALL ON TABLE "public"."marketing_trend_manual_topics" TO "service_role";



GRANT ALL ON TABLE "public"."marketing_trend_overrides" TO "service_role";



GRANT ALL ON TABLE "public"."marketing_trend_runs" TO "service_role";



GRANT ALL ON TABLE "public"."marketing_trend_source_cache" TO "service_role";



GRANT ALL ON TABLE "public"."marketing_trend_topics" TO "service_role";



GRANT ALL ON TABLE "public"."meta_inbox_oauth_state" TO "anon";
GRANT ALL ON TABLE "public"."meta_inbox_oauth_state" TO "authenticated";
GRANT ALL ON TABLE "public"."meta_inbox_oauth_state" TO "service_role";



GRANT ALL ON TABLE "public"."notification_preferences" TO "anon";
GRANT ALL ON TABLE "public"."notification_preferences" TO "authenticated";
GRANT ALL ON TABLE "public"."notification_preferences" TO "service_role";



GRANT ALL ON TABLE "public"."notification_reads" TO "anon";
GRANT ALL ON TABLE "public"."notification_reads" TO "authenticated";
GRANT ALL ON TABLE "public"."notification_reads" TO "service_role";



GRANT ALL ON TABLE "public"."notifications" TO "anon";
GRANT ALL ON TABLE "public"."notifications" TO "authenticated";
GRANT ALL ON TABLE "public"."notifications" TO "service_role";



GRANT ALL ON TABLE "public"."ops_reports" TO "anon";
GRANT ALL ON TABLE "public"."ops_reports" TO "authenticated";
GRANT ALL ON TABLE "public"."ops_reports" TO "service_role";



GRANT ALL ON TABLE "public"."org_billing_details" TO "service_role";



GRANT ALL ON TABLE "public"."org_billing_ledger" TO "service_role";



GRANT ALL ON TABLE "public"."org_billing_notifications" TO "service_role";



GRANT ALL ON SEQUENCE "public"."org_payment_receipt_seq" TO "service_role";



GRANT ALL ON TABLE "public"."org_payment_transactions" TO "anon";
GRANT ALL ON TABLE "public"."org_payment_transactions" TO "authenticated";
GRANT ALL ON TABLE "public"."org_payment_transactions" TO "service_role";



GRANT ALL ON TABLE "public"."org_settings" TO "anon";
GRANT ALL ON TABLE "public"."org_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."org_settings" TO "service_role";



GRANT ALL ON SEQUENCE "public"."org_settings_id_seq" TO "service_role";
GRANT ALL ON SEQUENCE "public"."org_settings_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."org_settings_id_seq" TO "authenticated";



GRANT ALL ON TABLE "public"."org_subscription_events" TO "anon";
GRANT ALL ON TABLE "public"."org_subscription_events" TO "authenticated";
GRANT ALL ON TABLE "public"."org_subscription_events" TO "service_role";



GRANT ALL ON TABLE "public"."org_subscription_properties" TO "anon";
GRANT ALL ON TABLE "public"."org_subscription_properties" TO "authenticated";
GRANT ALL ON TABLE "public"."org_subscription_properties" TO "service_role";



GRANT ALL ON TABLE "public"."org_subscriptions" TO "anon";
GRANT ALL ON TABLE "public"."org_subscriptions" TO "authenticated";
GRANT ALL ON TABLE "public"."org_subscriptions" TO "service_role";



GRANT ALL ON TABLE "public"."organization_custom_roles" TO "anon";
GRANT ALL ON TABLE "public"."organization_custom_roles" TO "authenticated";
GRANT ALL ON TABLE "public"."organization_custom_roles" TO "service_role";



GRANT ALL ON TABLE "public"."organization_invitations" TO "anon";
GRANT ALL ON TABLE "public"."organization_invitations" TO "authenticated";
GRANT ALL ON TABLE "public"."organization_invitations" TO "service_role";



GRANT ALL ON TABLE "public"."organization_members" TO "anon";
GRANT ALL ON TABLE "public"."organization_members" TO "authenticated";
GRANT ALL ON TABLE "public"."organization_members" TO "service_role";



GRANT ALL ON TABLE "public"."organizations" TO "anon";
GRANT ALL ON TABLE "public"."organizations" TO "authenticated";
GRANT ALL ON TABLE "public"."organizations" TO "service_role";



GRANT ALL ON TABLE "public"."parking_blocked_dates" TO "anon";
GRANT ALL ON TABLE "public"."parking_blocked_dates" TO "authenticated";
GRANT ALL ON TABLE "public"."parking_blocked_dates" TO "service_role";



GRANT ALL ON TABLE "public"."parking_booking_broadcasts" TO "anon";
GRANT ALL ON TABLE "public"."parking_booking_broadcasts" TO "authenticated";
GRANT ALL ON TABLE "public"."parking_booking_broadcasts" TO "service_role";



GRANT ALL ON TABLE "public"."parking_custom_roles" TO "anon";
GRANT ALL ON TABLE "public"."parking_custom_roles" TO "authenticated";
GRANT ALL ON TABLE "public"."parking_custom_roles" TO "service_role";



GRANT ALL ON TABLE "public"."parking_invitations" TO "anon";
GRANT ALL ON TABLE "public"."parking_invitations" TO "authenticated";
GRANT ALL ON TABLE "public"."parking_invitations" TO "service_role";



GRANT ALL ON TABLE "public"."parking_members" TO "anon";
GRANT ALL ON TABLE "public"."parking_members" TO "authenticated";
GRANT ALL ON TABLE "public"."parking_members" TO "service_role";



GRANT ALL ON TABLE "public"."parking_payment_transactions" TO "anon";
GRANT ALL ON TABLE "public"."parking_payment_transactions" TO "authenticated";
GRANT ALL ON TABLE "public"."parking_payment_transactions" TO "service_role";



GRANT ALL ON TABLE "public"."parking_pricing_date_overrides" TO "anon";
GRANT ALL ON TABLE "public"."parking_pricing_date_overrides" TO "authenticated";
GRANT ALL ON TABLE "public"."parking_pricing_date_overrides" TO "service_role";



GRANT ALL ON SEQUENCE "public"."parking_pricing_date_overrides_id_seq" TO "service_role";
GRANT ALL ON SEQUENCE "public"."parking_pricing_date_overrides_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."parking_pricing_date_overrides_id_seq" TO "authenticated";



GRANT ALL ON TABLE "public"."parking_settings" TO "anon";
GRANT ALL ON TABLE "public"."parking_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."parking_settings" TO "service_role";



GRANT ALL ON TABLE "public"."parkings" TO "anon";
GRANT ALL ON TABLE "public"."parkings" TO "authenticated";
GRANT ALL ON TABLE "public"."parkings" TO "service_role";



GRANT ALL ON TABLE "public"."plan_price_migrations" TO "service_role";



GRANT ALL ON TABLE "public"."platform_analytics_benchmark_cache" TO "anon";
GRANT ALL ON TABLE "public"."platform_analytics_benchmark_cache" TO "authenticated";
GRANT ALL ON TABLE "public"."platform_analytics_benchmark_cache" TO "service_role";



GRANT ALL ON TABLE "public"."platform_host_settings" TO "anon";
GRANT ALL ON TABLE "public"."platform_host_settings" TO "service_role";
GRANT ALL ON TABLE "public"."platform_host_settings" TO "authenticated";



GRANT ALL ON TABLE "public"."platform_parking_settings" TO "anon";
GRANT ALL ON TABLE "public"."platform_parking_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."platform_parking_settings" TO "service_role";



GRANT ALL ON TABLE "public"."platform_payment_settings" TO "anon";
GRANT ALL ON TABLE "public"."platform_payment_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."platform_payment_settings" TO "service_role";



GRANT ALL ON TABLE "public"."platform_settings" TO "anon";
GRANT ALL ON TABLE "public"."platform_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."platform_settings" TO "service_role";



GRANT ALL ON TABLE "public"."platform_super_admins" TO "anon";
GRANT ALL ON TABLE "public"."platform_super_admins" TO "authenticated";
GRANT ALL ON TABLE "public"."platform_super_admins" TO "service_role";



GRANT ALL ON TABLE "public"."pricing_plans" TO "anon";
GRANT ALL ON TABLE "public"."pricing_plans" TO "authenticated";
GRANT ALL ON TABLE "public"."pricing_plans" TO "service_role";



GRANT ALL ON TABLE "public"."processed_emails" TO "anon";
GRANT ALL ON TABLE "public"."processed_emails" TO "authenticated";
GRANT ALL ON TABLE "public"."processed_emails" TO "service_role";



GRANT ALL ON TABLE "public"."processed_paymongo_events" TO "anon";
GRANT ALL ON TABLE "public"."processed_paymongo_events" TO "authenticated";
GRANT ALL ON TABLE "public"."processed_paymongo_events" TO "service_role";



GRANT ALL ON TABLE "public"."properties" TO "anon";
GRANT ALL ON TABLE "public"."properties" TO "authenticated";
GRANT ALL ON TABLE "public"."properties" TO "service_role";



GRANT ALL ON TABLE "public"."property_analytics_reviews" TO "anon";
GRANT ALL ON TABLE "public"."property_analytics_reviews" TO "authenticated";
GRANT ALL ON TABLE "public"."property_analytics_reviews" TO "service_role";



GRANT ALL ON TABLE "public"."property_blocked_dates" TO "anon";
GRANT ALL ON TABLE "public"."property_blocked_dates" TO "authenticated";
GRANT ALL ON TABLE "public"."property_blocked_dates" TO "service_role";



GRANT ALL ON TABLE "public"."property_calendar_export" TO "service_role";



GRANT ALL ON TABLE "public"."property_calendar_feeds" TO "service_role";



GRANT ALL ON TABLE "public"."property_cancellation_policy_versions" TO "anon";
GRANT ALL ON TABLE "public"."property_cancellation_policy_versions" TO "authenticated";
GRANT ALL ON TABLE "public"."property_cancellation_policy_versions" TO "service_role";



GRANT ALL ON TABLE "public"."property_custom_roles" TO "anon";
GRANT ALL ON TABLE "public"."property_custom_roles" TO "authenticated";
GRANT ALL ON TABLE "public"."property_custom_roles" TO "service_role";



GRANT ALL ON TABLE "public"."property_guest_essentials" TO "anon";
GRANT ALL ON TABLE "public"."property_guest_essentials" TO "authenticated";
GRANT ALL ON TABLE "public"."property_guest_essentials" TO "service_role";



GRANT ALL ON TABLE "public"."property_invitations" TO "anon";
GRANT ALL ON TABLE "public"."property_invitations" TO "authenticated";
GRANT ALL ON TABLE "public"."property_invitations" TO "service_role";



GRANT ALL ON TABLE "public"."property_members" TO "anon";
GRANT ALL ON TABLE "public"."property_members" TO "authenticated";
GRANT ALL ON TABLE "public"."property_members" TO "service_role";



GRANT ALL ON TABLE "public"."property_page_views" TO "anon";
GRANT ALL ON TABLE "public"."property_page_views" TO "authenticated";
GRANT ALL ON TABLE "public"."property_page_views" TO "service_role";



GRANT ALL ON TABLE "public"."property_pricing_date_overrides" TO "anon";
GRANT ALL ON TABLE "public"."property_pricing_date_overrides" TO "authenticated";
GRANT ALL ON TABLE "public"."property_pricing_date_overrides" TO "service_role";



GRANT ALL ON SEQUENCE "public"."property_pricing_date_overrides_id_seq" TO "service_role";
GRANT ALL ON SEQUENCE "public"."property_pricing_date_overrides_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."property_pricing_date_overrides_id_seq" TO "authenticated";



GRANT ALL ON TABLE "public"."property_settings_copy_log" TO "anon";
GRANT ALL ON TABLE "public"."property_settings_copy_log" TO "authenticated";
GRANT ALL ON TABLE "public"."property_settings_copy_log" TO "service_role";



GRANT ALL ON TABLE "public"."property_smart_pricing_recommendations" TO "anon";
GRANT ALL ON TABLE "public"."property_smart_pricing_recommendations" TO "authenticated";
GRANT ALL ON TABLE "public"."property_smart_pricing_recommendations" TO "service_role";



GRANT ALL ON TABLE "public"."property_smart_pricing_runs" TO "anon";
GRANT ALL ON TABLE "public"."property_smart_pricing_runs" TO "authenticated";
GRANT ALL ON TABLE "public"."property_smart_pricing_runs" TO "service_role";



GRANT ALL ON TABLE "public"."property_smart_pricing_settings" TO "anon";
GRANT ALL ON TABLE "public"."property_smart_pricing_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."property_smart_pricing_settings" TO "service_role";



GRANT ALL ON TABLE "public"."property_template_contents" TO "anon";
GRANT ALL ON TABLE "public"."property_template_contents" TO "authenticated";
GRANT ALL ON TABLE "public"."property_template_contents" TO "service_role";



GRANT ALL ON TABLE "public"."property_template_folders" TO "anon";
GRANT ALL ON TABLE "public"."property_template_folders" TO "authenticated";
GRANT ALL ON TABLE "public"."property_template_folders" TO "service_role";



GRANT ALL ON TABLE "public"."public_listing_catalog_version" TO "service_role";



GRANT ALL ON TABLE "public"."public_listing_search" TO "service_role";



GRANT ALL ON TABLE "public"."public_page_configs" TO "anon";
GRANT ALL ON TABLE "public"."public_page_configs" TO "authenticated";
GRANT ALL ON TABLE "public"."public_page_configs" TO "service_role";



GRANT ALL ON TABLE "public"."push_subscriptions" TO "anon";
GRANT ALL ON TABLE "public"."push_subscriptions" TO "authenticated";
GRANT ALL ON TABLE "public"."push_subscriptions" TO "service_role";



GRANT ALL ON TABLE "public"."query_cache" TO "anon";
GRANT ALL ON TABLE "public"."query_cache" TO "authenticated";
GRANT ALL ON TABLE "public"."query_cache" TO "service_role";



GRANT ALL ON TABLE "public"."rate_limit_blocks" TO "anon";
GRANT ALL ON TABLE "public"."rate_limit_blocks" TO "authenticated";
GRANT ALL ON TABLE "public"."rate_limit_blocks" TO "service_role";



GRANT ALL ON TABLE "public"."request_idempotency" TO "anon";
GRANT ALL ON TABLE "public"."request_idempotency" TO "authenticated";
GRANT ALL ON TABLE "public"."request_idempotency" TO "service_role";



GRANT ALL ON TABLE "public"."request_rate_limits" TO "anon";
GRANT ALL ON TABLE "public"."request_rate_limits" TO "authenticated";
GRANT ALL ON TABLE "public"."request_rate_limits" TO "service_role";



GRANT ALL ON TABLE "public"."review_automation_rules" TO "service_role";
GRANT ALL ON TABLE "public"."review_automation_rules" TO "anon";
GRANT ALL ON TABLE "public"."review_automation_rules" TO "authenticated";



GRANT ALL ON TABLE "public"."review_reports" TO "anon";
GRANT ALL ON TABLE "public"."review_reports" TO "authenticated";
GRANT ALL ON TABLE "public"."review_reports" TO "service_role";



GRANT ALL ON TABLE "public"."settings_verification_challenges" TO "anon";
GRANT ALL ON TABLE "public"."settings_verification_challenges" TO "authenticated";
GRANT ALL ON TABLE "public"."settings_verification_challenges" TO "service_role";



GRANT ALL ON TABLE "public"."social_channel_connections" TO "anon";
GRANT ALL ON TABLE "public"."social_channel_connections" TO "authenticated";
GRANT ALL ON TABLE "public"."social_channel_connections" TO "service_role";



GRANT ALL ON TABLE "public"."social_conversations" TO "anon";
GRANT ALL ON TABLE "public"."social_conversations" TO "authenticated";
GRANT ALL ON TABLE "public"."social_conversations" TO "service_role";



GRANT ALL ON TABLE "public"."social_inbox_settings" TO "anon";
GRANT ALL ON TABLE "public"."social_inbox_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."social_inbox_settings" TO "service_role";



GRANT ALL ON TABLE "public"."social_reply_templates" TO "anon";
GRANT ALL ON TABLE "public"."social_reply_templates" TO "authenticated";
GRANT ALL ON TABLE "public"."social_reply_templates" TO "service_role";



GRANT ALL ON TABLE "public"."super_admin_audit_events" TO "anon";
GRANT ALL ON TABLE "public"."super_admin_audit_events" TO "authenticated";
GRANT ALL ON TABLE "public"."super_admin_audit_events" TO "service_role";



GRANT ALL ON TABLE "public"."super_admin_verification_challenges" TO "anon";
GRANT ALL ON TABLE "public"."super_admin_verification_challenges" TO "authenticated";
GRANT ALL ON TABLE "public"."super_admin_verification_challenges" TO "service_role";



GRANT ALL ON TABLE "public"."superhost_assessment_runs" TO "anon";
GRANT ALL ON TABLE "public"."superhost_assessment_runs" TO "authenticated";
GRANT ALL ON TABLE "public"."superhost_assessment_runs" TO "service_role";



GRANT ALL ON TABLE "public"."support_ticket_messages" TO "anon";
GRANT ALL ON TABLE "public"."support_ticket_messages" TO "authenticated";
GRANT ALL ON TABLE "public"."support_ticket_messages" TO "service_role";



GRANT ALL ON TABLE "public"."support_tickets" TO "anon";
GRANT ALL ON TABLE "public"."support_tickets" TO "authenticated";
GRANT ALL ON TABLE "public"."support_tickets" TO "service_role";



GRANT ALL ON TABLE "public"."system_health_probe_results" TO "anon";
GRANT ALL ON TABLE "public"."system_health_probe_results" TO "authenticated";
GRANT ALL ON TABLE "public"."system_health_probe_results" TO "service_role";



GRANT ALL ON TABLE "public"."system_job_heartbeats" TO "anon";
GRANT ALL ON TABLE "public"."system_job_heartbeats" TO "authenticated";
GRANT ALL ON TABLE "public"."system_job_heartbeats" TO "service_role";



GRANT ALL ON TABLE "public"."telegram_admin_notification_log" TO "anon";
GRANT ALL ON TABLE "public"."telegram_admin_notification_log" TO "authenticated";
GRANT ALL ON TABLE "public"."telegram_admin_notification_log" TO "service_role";



GRANT ALL ON SEQUENCE "public"."telegram_admin_notification_log_id_seq" TO "service_role";
GRANT ALL ON SEQUENCE "public"."telegram_admin_notification_log_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."telegram_admin_notification_log_id_seq" TO "authenticated";



GRANT ALL ON SEQUENCE "public"."telegram_admin_settings_id_seq" TO "service_role";
GRANT ALL ON SEQUENCE "public"."telegram_admin_settings_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."telegram_admin_settings_id_seq" TO "authenticated";



GRANT ALL ON TABLE "public"."telegram_admin_settings" TO "anon";
GRANT ALL ON TABLE "public"."telegram_admin_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."telegram_admin_settings" TO "service_role";



GRANT ALL ON SEQUENCE "public"."telegram_chat_settings_id_seq" TO "service_role";
GRANT ALL ON SEQUENCE "public"."telegram_chat_settings_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."telegram_chat_settings_id_seq" TO "authenticated";



GRANT ALL ON TABLE "public"."telegram_chat_settings" TO "anon";
GRANT ALL ON TABLE "public"."telegram_chat_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."telegram_chat_settings" TO "service_role";



GRANT ALL ON TABLE "public"."telegram_delivery_control" TO "anon";
GRANT ALL ON TABLE "public"."telegram_delivery_control" TO "authenticated";
GRANT ALL ON TABLE "public"."telegram_delivery_control" TO "service_role";



GRANT ALL ON SEQUENCE "public"."telegram_finance_settings_id_seq" TO "service_role";
GRANT ALL ON SEQUENCE "public"."telegram_finance_settings_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."telegram_finance_settings_id_seq" TO "authenticated";



GRANT ALL ON TABLE "public"."telegram_finance_settings" TO "anon";
GRANT ALL ON TABLE "public"."telegram_finance_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."telegram_finance_settings" TO "service_role";



GRANT ALL ON SEQUENCE "public"."telegram_maintenance_settings_id_seq" TO "service_role";
GRANT ALL ON SEQUENCE "public"."telegram_maintenance_settings_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."telegram_maintenance_settings_id_seq" TO "authenticated";



GRANT ALL ON TABLE "public"."telegram_maintenance_settings" TO "anon";
GRANT ALL ON TABLE "public"."telegram_maintenance_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."telegram_maintenance_settings" TO "service_role";



GRANT ALL ON SEQUENCE "public"."telegram_marketing_settings_id_seq" TO "service_role";
GRANT ALL ON SEQUENCE "public"."telegram_marketing_settings_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."telegram_marketing_settings_id_seq" TO "authenticated";



GRANT ALL ON TABLE "public"."telegram_marketing_settings" TO "anon";
GRANT ALL ON TABLE "public"."telegram_marketing_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."telegram_marketing_settings" TO "service_role";



GRANT ALL ON TABLE "public"."telegram_message_log" TO "anon";
GRANT ALL ON TABLE "public"."telegram_message_log" TO "authenticated";
GRANT ALL ON TABLE "public"."telegram_message_log" TO "service_role";



GRANT ALL ON TABLE "public"."telegram_parking_settings" TO "anon";
GRANT ALL ON TABLE "public"."telegram_parking_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."telegram_parking_settings" TO "service_role";



GRANT ALL ON TABLE "public"."telegram_staff_notification_log" TO "anon";
GRANT ALL ON TABLE "public"."telegram_staff_notification_log" TO "authenticated";
GRANT ALL ON TABLE "public"."telegram_staff_notification_log" TO "service_role";



GRANT ALL ON SEQUENCE "public"."telegram_staff_notification_log_id_seq" TO "service_role";
GRANT ALL ON SEQUENCE "public"."telegram_staff_notification_log_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."telegram_staff_notification_log_id_seq" TO "authenticated";



GRANT ALL ON SEQUENCE "public"."telegram_staff_settings_id_seq" TO "service_role";
GRANT ALL ON SEQUENCE "public"."telegram_staff_settings_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."telegram_staff_settings_id_seq" TO "authenticated";



GRANT ALL ON TABLE "public"."telegram_staff_settings" TO "anon";
GRANT ALL ON TABLE "public"."telegram_staff_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."telegram_staff_settings" TO "service_role";



GRANT ALL ON TABLE "public"."user_ui_preferences" TO "authenticated";
GRANT ALL ON TABLE "public"."user_ui_preferences" TO "service_role";
GRANT ALL ON TABLE "public"."user_ui_preferences" TO "anon";



GRANT ALL ON TABLE "public"."voice_receptionist_start_attempts" TO "anon";
GRANT ALL ON TABLE "public"."voice_receptionist_start_attempts" TO "authenticated";
GRANT ALL ON TABLE "public"."voice_receptionist_start_attempts" TO "service_role";



GRANT ALL ON TABLE "public"."voice_receptionist_tool_metrics" TO "anon";
GRANT ALL ON TABLE "public"."voice_receptionist_tool_metrics" TO "authenticated";
GRANT ALL ON TABLE "public"."voice_receptionist_tool_metrics" TO "service_role";



GRANT ALL ON SEQUENCE "public"."voice_receptionist_tool_metrics_id_seq" TO "service_role";
GRANT ALL ON SEQUENCE "public"."voice_receptionist_tool_metrics_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."voice_receptionist_tool_metrics_id_seq" TO "authenticated";



GRANT ALL ON TABLE "public"."voice_receptionist_transcript_turns" TO "anon";
GRANT ALL ON TABLE "public"."voice_receptionist_transcript_turns" TO "authenticated";
GRANT ALL ON TABLE "public"."voice_receptionist_transcript_turns" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";































