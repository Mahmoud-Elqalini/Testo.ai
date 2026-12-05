-- T001: authorization matrix against TEST-ONLY RLS tables with no policies.
-- Owner/operator allow cases intentionally report FAIL until policies exist.
-- The harness wraps this and fixture-setup.sql in one transaction and rolls back.

SET LOCAL ROLE anon;
DO $$ DECLARE n integer; BEGIN
  SELECT count(*) INTO n FROM test_008_phase1.courses;
  RAISE NOTICE 'CASE_RESULT|T001.anon.course_deny|%|anonymous course read returns no rows', CASE WHEN n = 0 THEN 'PASS' ELSE 'FAIL' END;
END $$;
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '08000000-0000-4000-8000-000000000001', true);
DO $$ DECLARE n integer; BEGIN
  SELECT count(*) INTO n FROM test_008_phase1.teacher_approvals WHERE teacher_user_id = '08000000-0000-4000-8000-000000000001';
  RAISE NOTICE 'CASE_RESULT|T001.applicant.approval_read_allow|%|applicant can read own approval status', CASE WHEN n = 1 THEN 'PASS' ELSE 'FAIL' END;
END $$;
DO $$ DECLARE n integer; BEGIN
  SELECT count(*) INTO n FROM test_008_phase1.courses WHERE owner_id = '08000000-0000-4000-8000-000000000001';
  RAISE NOTICE 'CASE_RESULT|T001.owner.course_read_allow|%|owner can read own draft', CASE WHEN n = 1 THEN 'PASS' ELSE 'FAIL' END;
END $$;
DO $$ DECLARE n integer; BEGIN
  SELECT count(*) INTO n FROM test_008_phase1.lessons l JOIN test_008_phase1.courses c ON c.id = l.course_id WHERE c.owner_id = '08000000-0000-4000-8000-000000000001';
  RAISE NOTICE 'CASE_RESULT|T001.owner.lesson_read_allow|%|owner can read own lesson', CASE WHEN n = 1 THEN 'PASS' ELSE 'FAIL' END;
END $$;
DO $$ DECLARE n integer; BEGIN
  SELECT count(*) INTO n FROM test_008_phase1.course_assets a JOIN test_008_phase1.courses c ON c.id = a.course_id WHERE c.owner_id = '08000000-0000-4000-8000-000000000001';
  RAISE NOTICE 'CASE_RESULT|T001.owner.asset_read_allow|%|owner can read own private asset metadata', CASE WHEN n = 1 THEN 'PASS' ELSE 'FAIL' END;
END $$;
DO $$ DECLARE n integer; BEGIN
  SELECT count(*) INTO n FROM test_008_phase1.courses WHERE owner_id = '08000000-0000-4000-8000-000000000003';
  RAISE NOTICE 'CASE_RESULT|T001.unrelated.course_deny|%|unrelated account cannot read another owner draft', CASE WHEN n = 0 THEN 'PASS' ELSE 'FAIL' END;
END $$;
DO $$ DECLARE n integer; BEGIN
  PERFORM set_config('request.jwt.claim.sub', '08000000-0000-4000-8000-000000000002', true);
  SELECT count(*) INTO n FROM test_008_phase1.courses WHERE owner_id = '08000000-0000-4000-8000-000000000003';
  RAISE NOTICE 'CASE_RESULT|T001.operator.other_owner_draft_deny|%|operator capability does not grant ownership of another draft', CASE WHEN n = 0 THEN 'PASS' ELSE 'FAIL' END;
  PERFORM set_config('request.jwt.claim.sub', '08000000-0000-4000-8000-000000000001', true);
END $$;
DO $$ DECLARE n integer; BEGIN
  SELECT count(*) INTO n FROM test_008_phase1.operator_capabilities;
  RAISE NOTICE 'CASE_RESULT|T001.authenticated.operator_capability_private|%|ordinary account cannot read operator capability', CASE WHEN n = 0 THEN 'PASS' ELSE 'FAIL' END;
END $$;
DO $$ BEGIN
  BEGIN
    INSERT INTO test_008_phase1.operator_capabilities (user_id) VALUES ('08000000-0000-4000-8000-000000000001');
    RAISE NOTICE 'CASE_RESULT|T001.authenticated.self_promotion_deny|FAIL|ordinary account inserted operator capability';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'CASE_RESULT|T001.authenticated.self_promotion_deny|PASS|RLS denied operator self-promotion';
  END;
END $$;
DO $$ DECLARE affected integer; BEGIN
  BEGIN
    UPDATE test_008_phase1.teacher_approvals SET status = 'approved', reviewed_by = '08000000-0000-4000-8000-000000000001' WHERE teacher_user_id = '08000000-0000-4000-8000-000000000001';
    GET DIAGNOSTICS affected = ROW_COUNT;
    RAISE NOTICE 'CASE_RESULT|T001.unapproved.review_deny|%|unapproved applicant cannot review own application', CASE WHEN affected = 0 THEN 'PASS' ELSE 'FAIL' END;
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'CASE_RESULT|T001.unapproved.review_deny|PASS|RLS denied self-review';
  END;
END $$;
DO $$ DECLARE affected integer; BEGIN
  BEGIN
    UPDATE test_008_phase1.teacher_approvals SET status = 'approved', reviewed_by = '08000000-0000-4000-8000-000000000001' WHERE teacher_user_id = '08000000-0000-4000-8000-000000000003';
    GET DIAGNOSTICS affected = ROW_COUNT;
    RAISE NOTICE 'CASE_RESULT|T001.non_operator.review_other_deny|%|non-operator cannot review another application', CASE WHEN affected = 0 THEN 'PASS' ELSE 'FAIL' END;
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'CASE_RESULT|T001.non_operator.review_other_deny|PASS|RLS denied non-operator review';
  END;
END $$;
DO $$ BEGIN
  BEGIN
    INSERT INTO test_008_phase1.audit_log (id, actor_user_id, action, target_type)
    VALUES ('08000000-0000-4000-8000-000000000041', '08000000-0000-4000-8000-000000000001', 'fake', 'course');
    RAISE NOTICE 'CASE_RESULT|T001.authenticated.audit_write_deny|FAIL|client wrote audit record';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'CASE_RESULT|T001.authenticated.audit_write_deny|PASS|RLS denied client audit write';
  END;
END $$;
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '08000000-0000-4000-8000-000000000002', true);
DO $$ DECLARE n integer; BEGIN
  SELECT count(*) INTO n FROM test_008_phase1.teacher_approvals WHERE teacher_user_id = '08000000-0000-4000-8000-000000000003';
  RAISE NOTICE 'CASE_RESULT|T001.operator.other_applicant_read_allow|%|operator can read another applicant approval', CASE WHEN n = 1 THEN 'PASS' ELSE 'FAIL' END;
END $$;
DO $$ DECLARE affected integer; BEGIN
  BEGIN
    UPDATE test_008_phase1.teacher_approvals SET status = 'approved', reviewed_by = '08000000-0000-4000-8000-000000000002' WHERE teacher_user_id = '08000000-0000-4000-8000-000000000002';
    GET DIAGNOSTICS affected = ROW_COUNT;
    RAISE NOTICE 'CASE_RESULT|T001.operator.self_approval_deny|%|operator cannot approve own application', CASE WHEN affected = 0 THEN 'PASS' ELSE 'FAIL' END;
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'CASE_RESULT|T001.operator.self_approval_deny|PASS|RLS denied operator self-approval';
  END;
END $$;
DO $$ BEGIN
  BEGIN
    INSERT INTO test_008_phase1.courses (id, owner_id, title, status) VALUES ('08000000-0000-4000-8000-000000000099', '08000000-0000-4000-8000-000000000001', 'Unapproved course', 'draft');
    RAISE NOTICE 'CASE_RESULT|T001.unapproved.course_insert_deny|FAIL|unapproved account inserted course';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'CASE_RESULT|T001.unapproved.course_insert_deny|PASS|RLS denied course insert';
  END;
END $$;
RESET ROLE;

SET LOCAL ROLE service_role;
DO $$ DECLARE n integer; BEGIN
  SELECT count(*) INTO n FROM test_008_phase1.operator_capabilities WHERE user_id = '08000000-0000-4000-8000-000000000002';
  RAISE NOTICE 'CASE_RESULT|T001.service_role.operator_capability_allow|%|service role can read the provisioned capability', CASE WHEN n = 1 THEN 'PASS' ELSE 'FAIL' END;
END $$;
RESET ROLE;
