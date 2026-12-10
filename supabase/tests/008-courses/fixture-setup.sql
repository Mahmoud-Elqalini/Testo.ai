-- TEST ONLY: transactional fixture for Phase 1 deny-by-default probes.
-- These tables are created in an isolated schema, not in supabase/migrations.
DROP SCHEMA IF EXISTS test_008_phase1 CASCADE;
CREATE SCHEMA test_008_phase1;

CREATE TABLE test_008_phase1.teacher_approvals (
  id uuid PRIMARY KEY,
  teacher_user_id uuid NOT NULL,
  status text NOT NULL,
  reviewed_by uuid
);
CREATE TABLE test_008_phase1.operator_capabilities (
  user_id uuid PRIMARY KEY,
  granted_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE test_008_phase1.courses (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL,
  title text NOT NULL,
  status text NOT NULL,
  deleted_at timestamptz
);
CREATE TABLE test_008_phase1.lessons (
  id uuid PRIMARY KEY,
  course_id uuid NOT NULL,
  title text NOT NULL
);
CREATE TABLE test_008_phase1.course_assets (
  id uuid PRIMARY KEY,
  course_id uuid NOT NULL,
  created_by uuid NOT NULL,
  kind text NOT NULL,
  download_allowed boolean NOT NULL DEFAULT false
);
CREATE TABLE test_008_phase1.audit_log (
  id uuid PRIMARY KEY,
  actor_user_id uuid,
  action text NOT NULL,
  target_type text NOT NULL
);
CREATE TABLE test_008_phase1.payout_approvals (
  id uuid PRIMARY KEY,
  payout_id uuid NOT NULL,
  maker_id uuid NOT NULL,
  checker_id uuid NOT NULL,
  payee_id uuid NOT NULL,
  CHECK (maker_id IS DISTINCT FROM checker_id AND maker_id IS DISTINCT FROM payee_id AND checker_id IS DISTINCT FROM payee_id)
);
CREATE TABLE test_008_phase1.write_off_approvals (
  id uuid PRIMARY KEY,
  write_off_id uuid NOT NULL,
  maker_id uuid NOT NULL,
  checker_id uuid NOT NULL,
  affected_teacher_id uuid NOT NULL,
  CHECK (maker_id IS DISTINCT FROM checker_id AND maker_id IS DISTINCT FROM affected_teacher_id AND checker_id IS DISTINCT FROM affected_teacher_id)
);

ALTER TABLE test_008_phase1.teacher_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE test_008_phase1.operator_capabilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE test_008_phase1.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE test_008_phase1.lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE test_008_phase1.course_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE test_008_phase1.audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE test_008_phase1.payout_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE test_008_phase1.write_off_approvals ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA test_008_phase1 TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA test_008_phase1 TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA test_008_phase1 TO service_role;

INSERT INTO test_008_phase1.teacher_approvals (id, teacher_user_id, status)
VALUES
  ('08000000-0000-4000-8000-000000000001', '08000000-0000-4000-8000-000000000001', 'pending'),
  ('08000000-0000-4000-8000-000000000004', '08000000-0000-4000-8000-000000000002', 'pending'),
  ('08000000-0000-4000-8000-000000000002', '08000000-0000-4000-8000-000000000003', 'pending');
INSERT INTO test_008_phase1.operator_capabilities (user_id)
VALUES
  ('08000000-0000-4000-8000-000000000002'),
  ('08000000-0000-4000-8000-000000000004');
INSERT INTO test_008_phase1.courses (id, owner_id, title, status)
VALUES
  ('08000000-0000-4000-8000-000000000011', '08000000-0000-4000-8000-000000000001', 'Owner draft', 'draft'),
  ('08000000-0000-4000-8000-000000000012', '08000000-0000-4000-8000-000000000003', 'Unrelated draft', 'draft');
INSERT INTO test_008_phase1.lessons (id, course_id, title)
VALUES ('08000000-0000-4000-8000-000000000021', '08000000-0000-4000-8000-000000000011', 'Owner lesson');
INSERT INTO test_008_phase1.course_assets (id, course_id, created_by, kind, download_allowed)
VALUES ('08000000-0000-4000-8000-000000000031', '08000000-0000-4000-8000-000000000011', '08000000-0000-4000-8000-000000000001', 'material', true);

DO $$
DECLARE
  missing_count integer;
  rls_off_count integer;
  policy_count integer;
BEGIN
  SELECT count(*) INTO missing_count
  FROM unnest(ARRAY['teacher_approvals','operator_capabilities','courses','lessons','course_assets','audit_log','payout_approvals','write_off_approvals']) AS expected(table_name)
  WHERE to_regclass('test_008_phase1.' || expected.table_name) IS NULL;
  SELECT count(*) INTO rls_off_count
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'test_008_phase1' AND c.relkind = 'r' AND NOT c.relrowsecurity;
  SELECT count(*) INTO policy_count FROM pg_policies WHERE schemaname = 'test_008_phase1';
  IF missing_count <> 0 THEN RAISE EXCEPTION 'TEST_FIXTURE_MISSING_RELATION count=%', missing_count; END IF;
  IF rls_off_count <> 0 THEN RAISE EXCEPTION 'TEST_FIXTURE_RLS_DISABLED count=%', rls_off_count; END IF;
  IF policy_count <> 0 THEN RAISE EXCEPTION 'TEST_FIXTURE_HAS_POLICIES count=%', policy_count; END IF;
  RAISE NOTICE 'TEST_FIXTURE_READY|tables=8|rls=enabled|policies=0';
END $$;
