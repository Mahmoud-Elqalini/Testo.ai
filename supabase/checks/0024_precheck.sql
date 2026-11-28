-- Read-only pre-check for migration 0024_integrity_constraints.sql.
-- Run against production before applying 0024. Every query returns only
-- violating rows/groups; zero rows means that check is clear.

-- Exam title and description constraints.
SELECT id, title, char_length(title) AS title_length
FROM public.exams
WHERE title IS NULL OR char_length(btrim(title, E' \t\n\r\f')) = 0 OR char_length(title) > 200;

SELECT id, char_length(description) AS description_length
FROM public.exams
WHERE description IS NOT NULL AND char_length(description) > 10000;

-- The current schema has start_time + duration_minutes, not starts_at/ends_at.
-- If those columns are added later, check ends_at > starts_at before adding a constraint.

-- Question text and points constraints.
SELECT id, exam_id, char_length(text) AS text_length, points
FROM public.questions
WHERE text IS NULL OR char_length(btrim(text, E' \t\n\r\f')) = 0
   OR char_length(text) > 5000 OR points IS NULL OR points <= 0 OR points > 1000;

-- MCQ JSON matches question-service.ts: [{"id":"...","text":"..."}, ...]
-- and correct_choice contains the id of exactly one item.
SELECT q.id, q.exam_id, q.mcq_choices, q.correct_choice
FROM public.questions AS q
WHERE q.type = 'mcq'::public.question_type
  AND (
    jsonb_typeof(q.mcq_choices) IS DISTINCT FROM 'array'
    OR jsonb_array_length(CASE WHEN jsonb_typeof(q.mcq_choices) = 'array' THEN q.mcq_choices ELSE '[]'::jsonb END) NOT BETWEEN 2 AND 10
    OR EXISTS (
      SELECT 1 FROM jsonb_array_elements(
        CASE WHEN jsonb_typeof(q.mcq_choices) = 'array' THEN q.mcq_choices ELSE '[]'::jsonb END
      ) AS choice(value)
      WHERE jsonb_typeof(choice.value) IS DISTINCT FROM 'object'
         OR char_length(btrim(COALESCE(choice.value->>'id', ''), E' \t\n\r\f')) = 0
         OR char_length(btrim(COALESCE(choice.value->>'text', ''), E' \t\n\r\f')) = 0
    )
    OR (SELECT count(*) FROM jsonb_array_elements(
          CASE WHEN jsonb_typeof(q.mcq_choices) = 'array' THEN q.mcq_choices ELSE '[]'::jsonb END
        ) AS choice(value) WHERE choice.value->>'id' = q.correct_choice) <> 1
    OR (SELECT count(DISTINCT choice.value->>'id') FROM jsonb_array_elements(
          CASE WHEN jsonb_typeof(q.mcq_choices) = 'array' THEN q.mcq_choices ELSE '[]'::jsonb END
        ) AS choice(value)) <> jsonb_array_length(
          CASE WHEN jsonb_typeof(q.mcq_choices) = 'array' THEN q.mcq_choices ELSE '[]'::jsonb END
        )
  );

-- Essay questions are not required to contain choices and are intentionally excluded above.

-- Answer text length.
SELECT id, attempt_id, question_id, char_length(essay_answer) AS answer_length
FROM public.answers
WHERE essay_answer IS NOT NULL AND char_length(essay_answer) > 10000;

-- Count caps: 200 questions/exam, 100 groups/owner, 500 students/group.
SELECT exam_id, count(*) AS question_count
FROM public.questions GROUP BY exam_id HAVING count(*) > 200;

SELECT owner_id, count(*) AS group_count
FROM public.groups GROUP BY owner_id HAVING count(*) > 100;

SELECT group_id, count(*) AS student_count
FROM public.group_students GROUP BY group_id HAVING count(*) > 500;
