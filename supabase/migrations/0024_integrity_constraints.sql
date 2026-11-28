-- Counts below are the single source of truth for application limits.
-- Run supabase/checks/0024_precheck.sql against production before deployment.
-- Constraints are deliberately left NOT VALID until that production check is clear.

ALTER TABLE public.exams
  ADD CONSTRAINT exams_title_integrity_check
  CHECK (char_length(btrim(title, E' \t\n\r\f')) BETWEEN 1 AND 200) NOT VALID;

ALTER TABLE public.exams
  ADD CONSTRAINT exams_description_length_check
  CHECK (char_length(description) <= 10000) NOT VALID;

ALTER TABLE public.questions
  ADD CONSTRAINT questions_text_integrity_check
  CHECK (char_length(btrim(text, E' \t\n\r\f')) BETWEEN 1 AND 5000) NOT VALID;

ALTER TABLE public.questions
  ADD CONSTRAINT questions_points_upper_bound_check
  CHECK (points <= 1000) NOT VALID;

ALTER TABLE public.answers
  ADD CONSTRAINT answers_essay_answer_length_check
  CHECK (essay_answer IS NULL OR char_length(essay_answer) <= 10000) NOT VALID;

-- Data-dependent validation is deferred until the production pre-check returns
-- zero rows for the corresponding query. If all pre-check queries return zero
-- rows, run the following manually after applying this migration. If any query
-- returns rows, leave constraints NOT VALID, report/fix those rows, then rerun
-- the checks before validating.
-- ALTER TABLE public.exams VALIDATE CONSTRAINT exams_title_integrity_check;
-- ALTER TABLE public.exams VALIDATE CONSTRAINT exams_description_length_check;
-- ALTER TABLE public.questions VALIDATE CONSTRAINT questions_text_integrity_check;
-- ALTER TABLE public.questions VALIDATE CONSTRAINT questions_points_upper_bound_check;
-- ALTER TABLE public.answers VALIDATE CONSTRAINT answers_essay_answer_length_check;

CREATE OR REPLACE FUNCTION private.enforce_mcq_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
DECLARE
  v_choice jsonb;
  v_id text;
  v_correct_matches integer := 0;
  v_ids text[] := ARRAY[]::text[];
BEGIN
  -- Essays do not need choices; the current editor stores reference answers separately.
  IF NEW.type <> 'mcq'::public.question_type THEN
    RETURN NEW;
  END IF;

  IF pg_catalog.jsonb_typeof(NEW.mcq_choices) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'mcq_integrity';
  END IF;
  IF pg_catalog.jsonb_array_length(NEW.mcq_choices) NOT BETWEEN 2 AND 10 THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'mcq_integrity';
  END IF;

  FOR v_choice IN SELECT value FROM pg_catalog.jsonb_array_elements(NEW.mcq_choices) AS item(value)
  LOOP
    IF pg_catalog.jsonb_typeof(v_choice) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'mcq_integrity';
    END IF;
    v_id := v_choice->>'id';
    IF pg_catalog.char_length(pg_catalog.btrim(COALESCE(v_id, ''), E' \t\n\r\f')) = 0
       OR pg_catalog.char_length(pg_catalog.btrim(COALESCE(v_choice->>'text', ''), E' \t\n\r\f')) = 0
       OR v_id = ANY(v_ids) THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'mcq_integrity';
    END IF;
    v_ids := pg_catalog.array_append(v_ids, v_id);
    IF v_id = NEW.correct_choice THEN
      v_correct_matches := v_correct_matches + 1;
    END IF;
  END LOOP;

  IF pg_catalog.char_length(pg_catalog.btrim(COALESCE(NEW.correct_choice, ''), E' \t\n\r\f')) = 0
     OR v_correct_matches <> 1 THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'mcq_integrity';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_enforce_mcq_integrity
BEFORE INSERT OR UPDATE ON public.questions
FOR EACH ROW EXECUTE FUNCTION private.enforce_mcq_integrity();

-- Limits are centralized here and writes are serialized per owner/parent so
-- concurrent inserts cannot exceed a cap.
CREATE OR REPLACE FUNCTION private.enforce_integrity_count_caps()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  c_max_questions CONSTANT integer := 200;
  c_max_groups_per_owner CONSTANT integer := 100;
  c_max_students_per_group CONSTANT integer := 500;
  v_scope uuid;
  v_count bigint;
BEGIN
  IF TG_TABLE_NAME = 'groups' THEN
    v_scope := NEW.owner_id;
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('groups'), pg_catalog.hashtext(v_scope::text));
    IF TG_OP = 'INSERT' OR OLD.owner_id IS DISTINCT FROM NEW.owner_id THEN
      SELECT count(*) INTO v_count FROM public.groups WHERE owner_id = NEW.owner_id;
      IF v_count >= c_max_groups_per_owner THEN
        RAISE EXCEPTION USING ERRCODE = 'P2401', MESSAGE = 'count_cap';
      END IF;
    END IF;
  ELSIF TG_TABLE_NAME = 'group_students' THEN
    v_scope := NEW.group_id;
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('group_students'), pg_catalog.hashtext(v_scope::text));
    IF TG_OP = 'INSERT' OR OLD.group_id IS DISTINCT FROM NEW.group_id THEN
      SELECT count(*) INTO v_count FROM public.group_students WHERE group_id = NEW.group_id;
      IF v_count >= c_max_students_per_group THEN
        RAISE EXCEPTION USING ERRCODE = 'P2401', MESSAGE = 'count_cap';
      END IF;
    END IF;
  ELSIF TG_TABLE_NAME = 'questions' THEN
    v_scope := NEW.exam_id;
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('questions'), pg_catalog.hashtext(v_scope::text));
    IF TG_OP = 'INSERT' OR OLD.exam_id IS DISTINCT FROM NEW.exam_id THEN
      SELECT count(*) INTO v_count FROM public.questions WHERE exam_id = NEW.exam_id;
      IF v_count >= c_max_questions THEN
        RAISE EXCEPTION USING ERRCODE = 'P2401', MESSAGE = 'count_cap';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_enforce_group_count_cap
BEFORE INSERT OR UPDATE ON public.groups
FOR EACH ROW EXECUTE FUNCTION private.enforce_integrity_count_caps();

CREATE TRIGGER trg_enforce_group_student_count_cap
BEFORE INSERT OR UPDATE ON public.group_students
FOR EACH ROW EXECUTE FUNCTION private.enforce_integrity_count_caps();

CREATE TRIGGER trg_enforce_question_count_cap
BEFORE INSERT OR UPDATE ON public.questions
FOR EACH ROW EXECUTE FUNCTION private.enforce_integrity_count_caps();

REVOKE ALL ON FUNCTION private.enforce_mcq_integrity() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.enforce_integrity_count_caps() FROM PUBLIC, anon, authenticated, service_role;
