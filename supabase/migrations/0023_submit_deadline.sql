-- Make submission authoritative against the database clock. The schema and
-- existing API call this timestamp finished_at (there is no submitted_at column).
CREATE OR REPLACE FUNCTION public.fn_submit_attempt(p_attempt_id uuid, p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_attempt public.exam_attempts%ROWTYPE;
  v_deadline timestamptz;
  v_now timestamptz := pg_catalog.now();
  v_status public.attempt_status;
  v_finished_at timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('denial_reason', 'owner_mismatch');
  END IF;

  SELECT ea.* INTO v_attempt
    FROM public.exam_attempts AS ea
   WHERE ea.id = p_attempt_id AND ea.student_id = auth.uid()
   FOR UPDATE;
  IF NOT FOUND OR NOT private.can_access_exam_via_group(v_attempt.exam_id) THEN
    RETURN pg_catalog.jsonb_build_object('denial_reason', 'owner_mismatch');
  END IF;
  IF v_attempt.session_id IS DISTINCT FROM p_session_id THEN
    RETURN pg_catalog.jsonb_build_object('denial_reason', 'session_mismatch');
  END IF;

  -- Finalized states are immutable under retries, including retries after cron
  -- has already auto-submitted the attempt.
  IF v_attempt.status IN (
    'submitted'::public.attempt_status,
    'auto_submitted'::public.attempt_status
  ) THEN
    RETURN pg_catalog.jsonb_build_object(
      'attempt_id', p_attempt_id, 'status', v_attempt.status,
      'finished_at', v_attempt.finished_at, 'already_submitted', true
    );
  END IF;
  IF v_attempt.status <> 'in_progress'::public.attempt_status THEN
    RETURN pg_catalog.jsonb_build_object('denial_reason', 'attempt_not_in_progress');
  END IF;

  SELECT e.start_time + (e.duration_minutes * interval '1 minute')
    INTO v_deadline
    FROM public.exams AS e
   WHERE e.id = v_attempt.exam_id;

  IF v_now > v_deadline THEN
    v_status := 'auto_submitted'::public.attempt_status;
    v_finished_at := v_deadline;
  ELSE
    v_status := 'submitted'::public.attempt_status;
    v_finished_at := v_now;
  END IF;

  UPDATE public.exam_attempts AS ea
     SET status = v_status,
         finished_at = v_finished_at
   WHERE ea.id = p_attempt_id
  RETURNING ea.* INTO v_attempt;

  RETURN pg_catalog.jsonb_build_object(
    'attempt_id', p_attempt_id, 'status', v_attempt.status,
    'finished_at', v_attempt.finished_at, 'already_submitted', false
  );
END;
$function$;

-- Keep scheduled auto-submission timestamps on the same deadline boundary so
-- attempts closed by cron are consistent with late submissions through RPC.
CREATE OR REPLACE FUNCTION public.fn_sweep_expired_attempts()
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  UPDATE public.exam_attempts AS ea
     SET status = 'auto_submitted'::public.attempt_status,
         finished_at = e.start_time + (e.duration_minutes * interval '1 minute')
    FROM public.exams AS e
   WHERE ea.exam_id = e.id
     AND ea.status = 'in_progress'::public.attempt_status
     AND pg_catalog.now() >= e.start_time + (e.duration_minutes * interval '1 minute');

  UPDATE public.exam_attempts AS ea
     SET status = 'abandoned'::public.attempt_status
    FROM public.exams AS e
   WHERE ea.exam_id = e.id
     AND ea.status = 'pending'::public.attempt_status
     AND pg_catalog.now() >= e.start_time + (e.duration_minutes * interval '1 minute');
END;
$function$;

-- CREATE OR REPLACE preserves the existing function ACL. Migration 0017
-- grants execution only to authenticated and revokes it from anon/PUBLIC.
