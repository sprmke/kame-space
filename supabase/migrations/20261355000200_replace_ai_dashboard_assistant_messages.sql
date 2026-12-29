-- Regenerate and edit & resend in the dashboard assistant (issue #1050): save the new answer (with
-- the edited question, whose old version is `p_question_id` and one of the replaced messages) and
-- remove the messages it replaces in one transaction, so a host never loses one without the other.
-- Refuses when another tab added or removed messages in that part of the chat first, or confirmed
-- one of the proposals (`p_open_action_ids`) that were still open when the turn started. Without an
-- answer it only checks that, for a turn about to apply changes.

CREATE FUNCTION public.replace_ai_dashboard_assistant_messages(
  p_conversation_id UUID,
  p_question_id UUID,
  p_answer JSONB,
  p_replaced_ids UUID[],
  p_edited_question JSONB DEFAULT NULL,
  p_audit_ids UUID[] DEFAULT '{}',
  p_open_action_ids UUID[] DEFAULT '{}',
  p_pending_action_id UUID DEFAULT NULL,
  p_plan_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_answer_id UUID;
  v_expected UUID[] := p_replaced_ids || p_question_id;
  v_found UUID[];
BEGIN
  PERFORM 1
  FROM public.ai_dashboard_assistant_conversations
  WHERE id = p_conversation_id
  FOR UPDATE;

  -- Every message from the first expected one on: exactly the expected ones, or the chat changed.
  SELECT array_agg(id) INTO v_found
  FROM public.ai_dashboard_assistant_messages
  WHERE conversation_id = p_conversation_id
    AND created_at >= (
      SELECT min(created_at)
      FROM public.ai_dashboard_assistant_messages
      WHERE conversation_id = p_conversation_id AND id = ANY (v_expected)
    );

  -- Lock the proposals of the replaced messages, so none is confirmed while they go away.
  PERFORM 1
  FROM public.ai_dashboard_assistant_action_plans
  WHERE message_id = ANY (v_expected)
  FOR UPDATE;

  PERFORM 1
  FROM public.ai_dashboard_assistant_pending_actions
  WHERE message_id = ANY (v_expected)
  FOR UPDATE;

  IF v_found IS NULL
    OR NOT (v_found @> v_expected AND v_found <@ v_expected)
    -- Confirmed since the turn started.
    OR EXISTS (
      SELECT 1
      FROM public.ai_dashboard_assistant_pending_actions
      WHERE id = ANY (p_open_action_ids) AND status IN ('confirmed', 'executed', 'failed')
    )
    -- Still being applied. It can start until it expires, and is cut off within 10 minutes.
    OR EXISTS (
      SELECT 1
      FROM public.ai_dashboard_assistant_pending_actions
      WHERE message_id = ANY (v_expected) AND status = 'confirmed'
        AND expires_at > now() - interval '10 minutes'
    )
    OR EXISTS (
      SELECT 1
      FROM public.ai_dashboard_assistant_action_plans
      WHERE message_id = ANY (v_expected)
        AND status IN ('approved', 'running')
        AND expires_at > now() - interval '10 minutes'
    )
  THEN
    RAISE EXCEPTION 'This chat changed in another tab. Check it and try again.';
  END IF;

  IF p_answer IS NULL THEN
    RETURN NULL;
  END IF;

  IF p_edited_question IS NOT NULL THEN
    INSERT INTO public.ai_dashboard_assistant_messages (
      id, conversation_id, role, content_text, attachments
    )
    VALUES (
      (p_edited_question ->> 'id')::UUID,
      p_conversation_id,
      'user',
      p_edited_question ->> 'content_text',
      p_edited_question -> 'attachments'
    );
  END IF;

  -- The changes this turn applied before its answer was saved.
  UPDATE public.ai_dashboard_assistant_action_audit
  SET message_id = COALESCE((p_edited_question ->> 'id')::UUID, p_question_id)
  WHERE id = ANY (p_audit_ids);

  INSERT INTO public.ai_dashboard_assistant_messages (
    id,
    conversation_id,
    role,
    content_text,
    blocks,
    tool_calls,
    latency_breakdown,
    guard_mode,
    entity_refs
  )
  VALUES (
    (p_answer ->> 'id')::UUID,
    p_conversation_id,
    'assistant',
    p_answer ->> 'content_text',
    p_answer -> 'blocks',
    p_answer -> 'tool_calls',
    p_answer -> 'latency_breakdown',
    p_answer ->> 'guard_mode',
    p_answer -> 'entity_refs'
  )
  RETURNING id INTO v_answer_id;

  UPDATE public.ai_dashboard_assistant_action_plans
  SET message_id = v_answer_id
  WHERE id = p_plan_id;

  UPDATE public.ai_dashboard_assistant_pending_actions
  SET message_id = v_answer_id
  WHERE id = p_pending_action_id OR plan_id = p_plan_id;

  -- Proposals an earlier failed answer to the same question left behind.
  UPDATE public.ai_dashboard_assistant_pending_actions
  SET status = 'expired'
  WHERE message_id = p_question_id AND status = 'pending';

  -- Proposals and plans on these messages go with them (ON DELETE CASCADE).
  DELETE FROM public.ai_dashboard_assistant_messages
  WHERE conversation_id = p_conversation_id AND id = ANY (p_replaced_ids);

  RETURN v_answer_id;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_ai_dashboard_assistant_messages(
  UUID, UUID, JSONB, UUID[], JSONB, UUID[], UUID[], UUID, UUID
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_ai_dashboard_assistant_messages(
  UUID, UUID, JSONB, UUID[], JSONB, UUID[], UUID[], UUID, UUID
) TO service_role;

-- A message sent while the function above holds the chat waits for it, but NOW() is from before the
-- wait and would put it above the new answer. So a new message gets its time once the chat is free.
CREATE FUNCTION public.set_ai_dashboard_assistant_message_time()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  PERFORM 1
  FROM public.ai_dashboard_assistant_conversations
  WHERE id = NEW.conversation_id
  FOR KEY SHARE;

  NEW.created_at := clock_timestamp();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_ai_dashboard_assistant_message_time()
FROM PUBLIC, anon, authenticated;

-- Only for the column default: a time set by the caller (seed data) stays.
CREATE TRIGGER set_ai_dashboard_assistant_message_time
BEFORE INSERT ON public.ai_dashboard_assistant_messages
FOR EACH ROW
WHEN (NEW.created_at = NOW())
EXECUTE FUNCTION public.set_ai_dashboard_assistant_message_time();
