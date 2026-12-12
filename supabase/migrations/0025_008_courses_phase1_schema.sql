-- 008 Courses Phase 1 foundation.
-- Client access remains closed until the narrowly-scoped operations and policies
-- are added by the follow-up authorization task.

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO service_role;

CREATE TABLE private.user_demographics (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  date_of_birth date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_demographics_birth_date_valid CHECK (date_of_birth <= CURRENT_DATE)
);
ALTER TABLE private.user_demographics ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.user_demographics FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.user_demographics FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE private.user_demographics TO service_role;

CREATE TABLE public.operator_capabilities (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  granted_at timestamptz NOT NULL DEFAULT now(),
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE public.guardian_learner_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guardian_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  learner_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'revoked')),
  relationship_type text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  activated_at timestamptz,
  revoked_at timestamptz,
  CONSTRAINT guardian_learner_not_self CHECK (guardian_user_id <> learner_user_id),
  CONSTRAINT guardian_learner_pair_unique UNIQUE (guardian_user_id, learner_user_id)
);
CREATE INDEX guardian_learner_learner_idx ON public.guardian_learner_links (learner_user_id, status);

CREATE TABLE public.consent_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  learner_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  guardian_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  consent_actor_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  terms_version text NOT NULL,
  consented_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX consent_records_learner_time_idx ON public.consent_records (learner_user_id, consented_at DESC);

CREATE TABLE public.teacher_terms_acceptances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  terms_version text NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT teacher_terms_version_unique UNIQUE (teacher_user_id, terms_version)
);
CREATE INDEX teacher_terms_teacher_time_idx ON public.teacher_terms_acceptances (teacher_user_id, accepted_at DESC);

CREATE TABLE public.teacher_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  decision_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT teacher_approval_not_self CHECK (reviewed_by IS NULL OR reviewed_by <> teacher_user_id),
  CONSTRAINT teacher_approval_rejection_reason CHECK (status <> 'rejected' OR decision_reason IS NOT NULL)
);
CREATE INDEX teacher_approvals_status_requested_idx ON public.teacher_approvals (status, requested_at);

CREATE TABLE public.plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code IN ('free', 'pro', 'ultra')),
  monthly_price_piasters bigint NOT NULL CHECK (monthly_price_piasters >= 0),
  paid_course_limit integer NOT NULL CHECK (paid_course_limit >= 0),
  video_hour_cap_hours integer NOT NULL CHECK (video_hour_cap_hours >= 0),
  commission_rate_basis_points integer NOT NULL CHECK (commission_rate_basis_points BETWEEN 0 AND 10000),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX plans_active_code_idx ON public.plans (is_active, code);

INSERT INTO public.plans (code, monthly_price_piasters, paid_course_limit, video_hour_cap_hours, commission_rate_basis_points)
VALUES ('free', 0, 3, 20, 2000), ('pro', 50000, 15, 100, 1000), ('ultra', 100000, 50, 500, 500)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE public.configuration (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);
CREATE INDEX configuration_key_idx ON public.configuration (key);

INSERT INTO public.configuration (key, value) VALUES
  ('refund_review_buffer', '2'::jsonb),
  ('payment_fulfillment_retry_limit', '3'::jsonb),
  ('refund_command_retry_limit', '3'::jsonb),
  ('video_upload_attempt_limit', '20'::jsonb),
  ('max_concurrent_video_processing', '3'::jsonb),
  ('upload_session_ttl_seconds', '21600'::jsonb),
  ('payout_daily_cap_piasters', '2000000'::jsonb),
  ('teacher_debit_reserve_cap_piasters', '200000'::jsonb),
  ('max_material_bytes', '52428800'::jsonb),
  ('max_video_bytes', '2147483648'::jsonb),
  ('payout_schedule', '"monthly"'::jsonb),
  ('minimum_payout_piasters', '20000'::jsonb),
  ('gateway_fee_rate_basis_points', 'null'::jsonb),
  ('gateway_fee_fixed_piasters', 'null'::jsonb),
  ('teacher_debit_write_off_trigger', 'null'::jsonb),
  ('payments_enabled', 'false'::jsonb),
  ('uploads_enabled', 'true'::jsonb),
  ('payouts_enabled', 'false'::jsonb)
ON CONFLICT (key) DO NOTHING;

CREATE TABLE public.courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  linked_group_id uuid REFERENCES public.groups(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (length(btrim(title)) > 0),
  description text,
  cover_asset_id uuid,
  public_cover_asset_id uuid,
  price_piasters bigint NOT NULL DEFAULT 0 CHECK (price_piasters >= 0),
  currency text NOT NULL DEFAULT 'EGP' CHECK (currency = 'EGP'),
  access_duration_months integer CHECK (access_duration_months IS NULL OR access_duration_months > 0),
  unlimited_access boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'in_review', 'published', 'unpublished', 'taken_down')),
  taken_down_at timestamptz,
  taken_down_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  takedown_reason text,
  deleted_at timestamptz,
  first_course_reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  CONSTRAINT course_access_duration_consistent CHECK (unlimited_access OR access_duration_months IS NOT NULL)
);
CREATE INDEX courses_owner_status_idx ON public.courses (owner_id, status) WHERE deleted_at IS NULL;
CREATE INDEX courses_catalog_idx ON public.courses (status, published_at DESC) WHERE status = 'published' AND deleted_at IS NULL;
CREATE INDEX courses_group_idx ON public.courses (linked_group_id) WHERE linked_group_id IS NOT NULL;
CREATE INDEX courses_takedown_deleted_idx ON public.courses (taken_down_at, deleted_at);

CREATE TABLE public.lessons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (length(btrim(title)) > 0),
  description text,
  position integer NOT NULL CHECK (position >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lesson_course_position_unique UNIQUE (course_id, position),
  CONSTRAINT lesson_id_course_unique UNIQUE (id, course_id)
);
CREATE INDEX lessons_course_position_idx ON public.lessons (course_id, position);

CREATE TABLE public.course_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  lesson_id uuid REFERENCES public.lessons(id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK (kind IN ('cover_original', 'cover_public_derivative', 'material', 'video')),
  storage_provider text NOT NULL CHECK (storage_provider IN ('r2', 'bunny')),
  provider_object_key text NOT NULL UNIQUE,
  derived_from_asset_id uuid REFERENCES public.course_assets(id) ON DELETE RESTRICT,
  original_file_name text,
  content_type text,
  size_bytes bigint CHECK (size_bytes IS NULL OR size_bytes > 0),
  download_allowed boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  state text NOT NULL DEFAULT 'uploading' CHECK (state IN ('uploading', 'processing', 'ready', 'failed', 'rejected_over_limit', 'delete_pending', 'deleted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT course_asset_kind_provider CHECK ((kind IN ('material', 'cover_original', 'cover_public_derivative') AND storage_provider = 'r2') OR (kind = 'video' AND storage_provider = 'bunny')),
  CONSTRAINT course_asset_lesson_course_fk FOREIGN KEY (lesson_id, course_id) REFERENCES public.lessons (id, course_id) ON DELETE RESTRICT
);
CREATE INDEX course_assets_course_state_idx ON public.course_assets (course_id, state);
CREATE INDEX course_assets_lesson_idx ON public.course_assets (lesson_id) WHERE lesson_id IS NOT NULL;
CREATE INDEX course_assets_creator_state_idx ON public.course_assets (created_by, state);
CREATE UNIQUE INDEX course_assets_one_video_per_lesson_idx ON public.course_assets (lesson_id) WHERE kind = 'video' AND lesson_id IS NOT NULL;

ALTER TABLE public.courses
  ADD CONSTRAINT courses_cover_asset_fk FOREIGN KEY (cover_asset_id) REFERENCES public.course_assets(id) ON DELETE SET NULL,
  ADD CONSTRAINT courses_public_cover_asset_fk FOREIGN KEY (public_cover_asset_id) REFERENCES public.course_assets(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX courses_one_free_priced_course_per_owner_idx ON public.courses (owner_id) WHERE price_piasters = 0;

CREATE TABLE public.video_metadata (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_asset_id uuid NOT NULL UNIQUE REFERENCES public.course_assets(id) ON DELETE RESTRICT,
  provider text NOT NULL CHECK (provider = 'bunny'),
  provider_asset_id text NOT NULL,
  duration_seconds integer CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  processing_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  ready_at timestamptz,
  CONSTRAINT video_metadata_provider_asset_unique UNIQUE (provider, provider_asset_id)
);

CREATE TABLE public.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_capability text,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_target_created_idx ON public.audit_log (target_type, target_id, created_at DESC);
CREATE INDEX audit_log_actor_created_idx ON public.audit_log (actor_user_id, created_at DESC);

-- These tables deliberately have RLS enabled and no client policies in this
-- schema foundation. Follow-up operations add only the reviewed access paths.
DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'operator_capabilities', 'guardian_learner_links', 'consent_records',
    'teacher_terms_acceptances', 'teacher_approvals', 'plans', 'configuration',
    'courses', 'lessons', 'course_assets', 'video_metadata', 'audit_log'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', table_name);
    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC, anon, authenticated', table_name);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO service_role', table_name);
  END LOOP;
END $$;

REVOKE UPDATE, DELETE ON TABLE public.consent_records, public.teacher_terms_acceptances, public.audit_log FROM service_role;
-- Course deletion is soft-delete only; callers use deleted_at transitions.
REVOKE DELETE ON TABLE public.courses FROM service_role;
