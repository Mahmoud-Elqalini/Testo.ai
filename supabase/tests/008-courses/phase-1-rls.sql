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
DO $$ DECLARE affected integer; BEGIN
  BEGIN
    UPDATE test_008_phase1.operator_capabilities SET granted_at = now() WHERE user_id = '08000000-0000-4000-8000-000000000002';
    GET DIAGNOSTICS affected = ROW_COUNT;
    RAISE NOTICE 'CASE_RESULT|T090.operator.self_capability_write_deny|%|operator cannot modify their own capability', CASE WHEN affected = 0 THEN 'PASS' ELSE 'FAIL' END;
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'CASE_RESULT|T090.operator.self_capability_write_deny|PASS|RLS denied operator capability update';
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

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '08000000-0000-4000-8000-000000000004', true);
DO $$ DECLARE n integer; BEGIN
  SELECT count(*) INTO n FROM test_008_phase1.teacher_approvals WHERE status = 'pending' AND teacher_user_id <> '08000000-0000-4000-8000-000000000004';
  RAISE NOTICE 'CASE_RESULT|T090.backup_operator.review_queue_allow|%|second operator can read another applicant in the review queue', CASE WHEN n > 0 THEN 'PASS' ELSE 'FAIL' END;
END $$;
RESET ROLE;

SET LOCAL ROLE service_role;
DO $$ BEGIN
  BEGIN
    INSERT INTO test_008_phase1.payout_approvals (id, payout_id, maker_id, checker_id, payee_id)
    VALUES ('08000000-0000-4000-8000-000000000051', '08000000-0000-4000-8000-000000000061', '08000000-0000-4000-8000-000000000002', '08000000-0000-4000-8000-000000000004', '08000000-0000-4000-8000-000000000001');
    RAISE NOTICE 'CASE_RESULT|T090.payout.distinct_maker_checker_allow|PASS|distinct operators other than payee can approve payout';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'CASE_RESULT|T090.payout.distinct_maker_checker_allow|FAIL|valid payout maker-checker was rejected';
  END;
END $$;
DO $$ BEGIN
  BEGIN
    INSERT INTO test_008_phase1.payout_approvals (id, payout_id, maker_id, checker_id, payee_id)
    VALUES ('08000000-0000-4000-8000-000000000052', '08000000-0000-4000-8000-000000000062', '08000000-0000-4000-8000-000000000002', '08000000-0000-4000-8000-000000000002', '08000000-0000-4000-8000-000000000001');
    RAISE NOTICE 'CASE_RESULT|T090.payout.same_operator_deny|FAIL|same operator filled both payout approval roles';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'CASE_RESULT|T090.payout.same_operator_deny|PASS|payout maker-checker constraint rejected same operator';
  END;
END $$;
DO $$ BEGIN
  BEGIN
    INSERT INTO test_008_phase1.payout_approvals (id, payout_id, maker_id, checker_id, payee_id)
    VALUES ('08000000-0000-4000-8000-000000000053', '08000000-0000-4000-8000-000000000063', '08000000-0000-4000-8000-000000000001', '08000000-0000-4000-8000-000000000004', '08000000-0000-4000-8000-000000000001');
    RAISE NOTICE 'CASE_RESULT|T090.payout.payee_maker_deny|FAIL|payout payee acted as maker';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'CASE_RESULT|T090.payout.payee_maker_deny|PASS|payout constraint rejected payee as maker';
  END;
END $$;
DO $$ BEGIN
  BEGIN
    INSERT INTO test_008_phase1.payout_approvals (id, payout_id, maker_id, checker_id, payee_id)
    VALUES ('08000000-0000-4000-8000-000000000054', '08000000-0000-4000-8000-000000000064', '08000000-0000-4000-8000-000000000002', '08000000-0000-4000-8000-000000000001', '08000000-0000-4000-8000-000000000001');
    RAISE NOTICE 'CASE_RESULT|T090.payout.payee_checker_deny|FAIL|payout payee acted as checker';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'CASE_RESULT|T090.payout.payee_checker_deny|PASS|payout constraint rejected payee as checker';
  END;
END $$;
DO $$ BEGIN
  BEGIN
    INSERT INTO test_008_phase1.write_off_approvals (id, write_off_id, maker_id, checker_id, affected_teacher_id)
    VALUES ('08000000-0000-4000-8000-000000000055', '08000000-0000-4000-8000-000000000065', '08000000-0000-4000-8000-000000000002', '08000000-0000-4000-8000-000000000004', '08000000-0000-4000-8000-000000000001');
    RAISE NOTICE 'CASE_RESULT|T090.write_off.distinct_maker_checker_allow|PASS|distinct operators other than affected teacher can approve write-off';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'CASE_RESULT|T090.write_off.distinct_maker_checker_allow|FAIL|valid write-off maker-checker was rejected';
  END;
END $$;
DO $$ BEGIN
  BEGIN
    INSERT INTO test_008_phase1.write_off_approvals (id, write_off_id, maker_id, checker_id, affected_teacher_id)
    VALUES ('08000000-0000-4000-8000-000000000056', '08000000-0000-4000-8000-000000000066', '08000000-0000-4000-8000-000000000002', '08000000-0000-4000-8000-000000000002', '08000000-0000-4000-8000-000000000001');
    RAISE NOTICE 'CASE_RESULT|T090.write_off.same_operator_deny|FAIL|same operator filled both write-off approval roles';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'CASE_RESULT|T090.write_off.same_operator_deny|PASS|write-off maker-checker constraint rejected same operator';
  END;
END $$;
DO $$ BEGIN
  BEGIN
    INSERT INTO test_008_phase1.write_off_approvals (id, write_off_id, maker_id, checker_id, affected_teacher_id)
    VALUES ('08000000-0000-4000-8000-000000000057', '08000000-0000-4000-8000-000000000067', '08000000-0000-4000-8000-000000000001', '08000000-0000-4000-8000-000000000004', '08000000-0000-4000-8000-000000000001');
    RAISE NOTICE 'CASE_RESULT|T090.write_off.affected_teacher_maker_deny|FAIL|affected teacher acted as write-off maker';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'CASE_RESULT|T090.write_off.affected_teacher_maker_deny|PASS|write-off constraint rejected affected teacher as maker';
  END;
END $$;
DO $$ BEGIN
  BEGIN
    INSERT INTO test_008_phase1.write_off_approvals (id, write_off_id, maker_id, checker_id, affected_teacher_id)
    VALUES ('08000000-0000-4000-8000-000000000058', '08000000-0000-4000-8000-000000000068', '08000000-0000-4000-8000-000000000002', '08000000-0000-4000-8000-000000000001', '08000000-0000-4000-8000-000000000001');
    RAISE NOTICE 'CASE_RESULT|T090.write_off.affected_teacher_checker_deny|FAIL|affected teacher acted as write-off checker';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'CASE_RESULT|T090.write_off.affected_teacher_checker_deny|PASS|write-off constraint rejected affected teacher as checker';
  END;
END $$;
DO $$ DECLARE n integer; BEGIN
  SELECT count(*) INTO n FROM test_008_phase1.operator_capabilities WHERE user_id = '08000000-0000-4000-8000-000000000002';
  RAISE NOTICE 'CASE_RESULT|T001.service_role.operator_capability_allow|%|service role can read the provisioned capability', CASE WHEN n = 1 THEN 'PASS' ELSE 'FAIL' END;
END $$;
RESET ROLE;
