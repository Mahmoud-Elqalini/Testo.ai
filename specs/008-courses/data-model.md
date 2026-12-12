# Data Model: Courses, Enrollment, and Teacher Plans

**Status: Draft - needs review.** Field types, indexes, constraints, RLS summaries, and transitions below are a migration/test design baseline, not an approved schema. Resolve the listed Open Questions before implementation. Existing profile identity remains `auth.users.id`; do not add fixed teacher/learner/operator roles. All money is integer piasters and EGP unless a future approved decision changes that.

## Shared conventions and existing entities

- Every new table has a UUID primary key unless a composite key is stated, server-generated timestamps, RLS enabled, and no client privilege beyond its explicit policy. Privileged writes use narrow server/database operations and operator capability checks.
- The operator is a private, server-controlled capability. Teacher approval and first-course review use one operator with no subject self-review. Refunds use one operator decision who is not requester, buyer, beneficiary, course owner/teacher, or payee. Only teacher payouts and teacher-debit write-offs use two-person maker-checker approval; creator and approver differ, and neither is the payee/affected teacher. A backup operator exists before the first payout.
- The owner provisions a primary and backup operator before pilot. Both accounts must be tested for login and ability to act. `audit_log` is append-only; no client writes.
- Group references do not grant course access. Course ownership and active enrollment determine access.
- Tables marked “RLS summary” describe intended access only; exact policies need security review.

### Profile / authenticated account (existing)

Identity FK is `auth.users.id`. No fixed account role is introduced. Add a private `date_of_birth date` attribute for all new registrations. It is accessible only through server/RLS-protected operations and is never projected to a client. Age eligibility is computed server-side from DOB. Guardian relationship, consent, teacher terms, and approval are represented by separate entities below.

### Platform Operator Capability (spec Key Entity)

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `user_id uuid` | PK, FK → `auth.users.id`, unique | No client read/write; server-only capability check | Provisioned/revoked only through approved operator procedure; never self-granted |
| `granted_at timestamptz`, `granted_by uuid?` | Server timestamp; grantor FK → auth user when retained | Not exposed to ordinary users | Append/revoke history should be represented by audit records; exact lifecycle needs review |

## Phase 1: eligibility, plans, approval, authoring, and private assets

### Plan

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Public-safe plan projection only; writes operator-only | Active/inactive; operator-controlled |
| `code text` | Unique, indexed | Same | Free/Pro/Ultra identifiers are established in spec |
| `monthly_price_piasters bigint`, `paid_course_limit integer`, `video_hour_cap_hours integer`, `commission_rate_basis_points integer` | Nonnegative; commission range constrained | Same | Plan values in spec; effective plan snapshotted per sale |
| `created_at`, `updated_at timestamptz` | Server timestamps | Same | Updated only by operator operation |

### Configuration

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | No client writes; only approved public-safe values may be read | Current value per key |
| `key text`, `value jsonb` | `key` unique; index on key | Operator-only reads/writes; public projections are explicitly allow-listed | Versioned change captured in Audit Record |
| `updated_at timestamptz`, `updated_by uuid` | FK → auth user | Server-only mutation | Operator changes value; value bounds/configured status require validation |

Configuration stores operator-configurable settings and pilot defaults: `refund_review_buffer` = 2 days; `payment_fulfillment_retry_limit` = 3; `refund_command_retry_limit` = 3; `video_upload_attempt_limit` = 20 upload sessions per teacher per day; `max_concurrent_video_processing` = 3; `upload_session_ttl` = 6 hours and MUST equal Bunny `AuthorizationExpire`; `payout_daily_cap_piasters` = 2,000,000; `teacher_debit_reserve_cap_piasters` = 200,000; `max_material_bytes` = 50 MB and video upload maximum = 2 GB; monthly payout schedule and minimum = monthly/200 EGP; and gateway fee rate/fixed fee. Payments are OFF until live gates pass, uploads are ON, and payouts are OFF until the first payout is approved by two operators. Plan video-hour caps live only on Plan and are stored as seconds.

### Guardian-Learner Link

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Linked guardian/learner may read their permitted relationship projection; writes through authorized registration flow | Pending until guardian verifies the unique login alias; then active/revoked |
| `guardian_user_id uuid`, `learner_user_id uuid` | FKs → auth users; unique pair; no self-link; CHECK/authorized trigger requires guardian age >= 18 for an under-15 account link and validates age before guardian consent/payment | No unrelated account access | Guardian must be >=18 to create/link an under-15 account, consent, or pay for any learner; age derived server-side from DOB |
| `relationship_type text`, `created_at timestamptz`, `revoked_at timestamptz?` | Relationship vocabulary requires review | Minimize exposure | Server timestamps |

Under-15 account authentication, verification, and watermark identity follow the product decision in `spec.md` G2. DOB remains private and available only to server/RLS-protected operations.

### Consent Record

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Subject/guardian scoped read; authorized server writes | Recorded/revoked or superseded; exact consent lifecycle needs review |
| `learner_user_id uuid`, `guardian_user_id uuid?` | FKs → auth users; indexed by learner and time | No unrelated account access | Guardian link required for under-15 consent; 15–17 consent actor follows spec |
| `consent_version text`, `consented_at timestamptz`, `consent_actor_user_id uuid` | FK actor; immutable evidence | Server-created | Append new evidence on changed version; do not overwrite prior evidence |

Consent evidence is limited to who consented, terms version, and timestamp. Keep it while the account exists; legal review sets the final post-account-closure retention. Audit records capture the same evidence without DOB or extra identity data.

### Teacher Terms Acceptance

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Teacher sees own; operator sees for review | Append-only version acceptance |
| `teacher_user_id uuid` | FK → auth users; index by teacher and accepted time | No unrelated account access | One row per acceptance/version (unique teacher + version) |
| `terms_version text`, `accepted_at timestamptz` | Required, server timestamp | Server-created from authenticated teacher | New version requires new row |

### Teacher Approval

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Applicant sees own status/reason; authorized operators review | Pending → approved/rejected; approved may be suspended; details need workflow review |
| `teacher_user_id uuid` | FK → auth users; index; no overlapping active/scheduled periods enforced by exclusion constraint | No unrelated account access | Server-controlled status transition |
| `status text`, `requested_at timestamptz`, `reviewed_at timestamptz?` | State check; timestamps | Applicant/operator scoped | Pending → approved/rejected; suspension policy per spec |
| `reviewed_by uuid?`, `decision_reason text?` | Reviewer FK; reason required for rejection | Operator-only decision data; applicant gets allowed reason | Reviewer cannot be the application subject even if also teacher |

### Course

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Owner/operator access; public reads published projection only; learners via enrollment | Lifecycle is enforced by the status column below |
| `owner_id uuid` | FK → auth users; indexed; immutable after creation | Owner scoped | Set from verified identity |
| `linked_group_id uuid?` | FK → existing groups; index; same owner constraint | Group relationship grants no course access | Nullable link only |
| `title text`, `description text?`, `cover_asset_id uuid?`, `public_cover_asset_id uuid?` | Required title; asset FKs → Course Asset; links/images disallowed in Markdown | Draft/original cover private; public projection returns sanitized derivative only for published courses | Publish generates/sets sanitized derivative; unpublish/takedown removes it from public projection |
| `price_piasters bigint`, `currency text` | Nonnegative; currency EGP in pilot | Public current offer; immutable order snapshot elsewhere | Offer edits affect only orders created afterward |
| `access_duration_months integer?`, `unlimited_access boolean` | Nonnegative; finite duration in calendar months | Public offer fields | Finite calendar-month duration or unlimited |
| `status text` | CHECK status IN (draft, in_review, published, unpublished, taken_down); indexed with owner | Server controlled; public projection only for published and not deleted | Unpublished removes catalog/search visibility and blocks new purchases but preserves active learner access through end and allows existing learners to renew; only taken_down blocks existing access immediately |
| `taken_down_at timestamptz?`, `taken_down_by uuid?`, `takedown_reason text?`, `deleted_at timestamptz?` | Actor FK; indexes for takedown/deleted queries | Operator-only writes; exclude deleted rows from normal projections | Soft delete only; hard delete prohibited after an enrollment exists or while free-course counting applies |
| `first_course_reviewed_at timestamptz?`, `created_at`, `updated_at`, `published_at timestamptz?` | Server timestamps; owner/status index | Server controlled | First-course gate per spec |

Unpublishing removes a course from catalog/search and blocks new purchases, while existing active learners keep access through the enrollment end and existing learners may renew. Only operator takedown stops access immediately for finite and unlimited enrollments. Refunds are reviewed separately under the refund process. Soft deletion is used rather than hard deletion. Hard delete is prohibited once any enrollment exists or free-course counting applies. At most one zero-priced course per teacher; its maximum 5 video hours count toward the teacher's Plan `video_hour_cap_hours`. Soft-deleted free-priced courses continue to count toward the one-free-course cap.

### Lesson

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Owner, enrolled learner under active access, or operator | Draft/available follows course publication; inaccessible with taken-down course |
| `course_id uuid` | FK → Course; index | Same as course | Required |
| `title text`, `description text?`, `position integer` | Unique `(course_id, position)`; nonnegative | Authorized course projection | Reordering is transactional |
| `created_at`, `updated_at timestamptz` | Server timestamps | Same | Server-managed |

Lesson-to-video is represented only by `course_assets.lesson_id`; do not store a writable video metadata FK on Lesson. Where a lesson may have only one video, enforce that with a partial unique index on video Course Assets by `lesson_id`.

### Course Asset (also covers spec entities “Video Asset” and “Material”)

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Phase 1: owner/operator; Phase 3a adds learners only after current enrollment authorization exists; operator moderation; sanitized published cover derivative only | Uploading → ready/failed → delete_pending → deleted |
| `course_id uuid`, `lesson_id uuid?` | FKs → Course/Lesson; indexed; lesson must belong to course; partial unique index on `lesson_id` for video assets if one video per lesson | Same | Required course scope |
| `kind text` | Original cover/public cover derivative/material/video; check constraint | Original covers/material/video private; only sanitized published derivative public | Purpose is fixed at creation |
| `storage_provider text`, `provider_object_key text`, `derived_from_asset_id uuid?` | Private mapping; provider/key unique as applicable; derivative FK to source asset | Private mapping never exposed as authorization input; public derivative uses allow-listed public projection | Materials use presigned direct-to-R2; video uses Bunny direct upload; sanitized derivative created on publish |
| `original_file_name text?`, `content_type text?`, `size_bytes bigint?` | Material requires bounded non-empty original name, allow-listed PDF/raster image type, and positive size at or below configured maximum; original name is metadata only and never part of object key | Private metadata; never included in public projection | Verified against R2 object metadata before `ready` |
| `download_allowed boolean`, `created_by uuid` | Creator FK; server attribution | Download setting enforced server-side | Owner-controlled setting |
| `state text`, `created_at`, `updated_at timestamptz` | Sole lifecycle CHECK: uploading, processing, ready, failed, rejected_over_limit, delete_pending, deleted; index by course/state | Access only when ready | Provider metadata never duplicates this state; failed object deletion/finalization remains `delete_pending` for retry; over-limit rejection keeps lesson not publish-ready |

### Video Metadata (spec entity “Video Asset”)

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Owner metadata; learner gets only short-lived playback grant after fresh check | No independent state; lifecycle is Course Asset.state |
| `course_asset_id uuid` | FK → Course Asset; unique | Same | One video metadata record per asset |
| `provider text`, `provider_asset_id text` | Provider ID private; unique within provider | Never sent as authorization token | Bunny direct upload; provider-neutral contract |
| `duration_seconds integer?`, `processing_error text?` | Nonnegative; duration server/provider-confirmed | Owner-safe error projection | Updated only from trusted provider reconciliation; cap enforcement updates Course Asset.state to `rejected_over_limit` |
| `created_at`, `updated_at`, `ready_at timestamptz?` | Server timestamps | Same | State timestamps |

At upload-session creation and provider processing completion, lock the teacher row. Deny a new session when ready, non-deleted teacher video seconds already reach the Plan cap; otherwise enforce the configured concurrency limit using active, unexpired upload sessions. `upload_sessions` exist only for concurrency counting and expiry; TTL is six hours and equals Bunny `AuthorizationExpire`, and scheduled cleanup releases expired sessions. At provider processing completion, serialize the per-teacher cap check against confirmed duration; count ready, non-deleted videos across unpublished courses and free-priced courses. An over-cap asset transitions to `rejected_over_limit`, cannot be publish-ready, and enters the retryable deletion queue. Every removal (rejection, owner deletion, replacement, or course deletion) creates a `video_delete_requests` row; retries continue until confirmed deleted. Daily reconciliation compares Bunny assets with Course Assets and queues orphan deletion. Bunny callbacks enter the shared webhook inbox keyed by provider `EventId`; do not trust callback fields until provider authentication is confirmed against official documentation. If no verified signature method is available, use callback only as a hint and fetch authenticated Bunny API state before state changes. Phase 2 activation depends only on the existing Bunny trial checks. Access grants are revoked within 60 seconds after cancellation, takedown, or expiry.

### Upload Session

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Owner sees safe status; server manages | `active` → `completed` / `failed` / `expired` / `cancelled` |
| `teacher_id uuid`, `course_asset_id uuid` | FKs; indexed by teacher/status/expiry; asset unique while active | Owner-scoped; no direct client mutation | Created only after locked admission check |
| `bunny_video_id text` | Private provider identifier; unique | Never public | Server-only provider mapping |
| `status text`, `created_at timestamptz`, `expires_at timestamptz` | State CHECK; expiry = Bunny `AuthorizationExpire`; index on teacher and active status/expiry | Server clock | TTL default 6 hours; cleanup releases expired sessions |
| `attempt_bucket text?` | Server-created per-teacher/day rate-limit window, indexed with teacher | Restricted | Default 20 sessions per teacher per day; operator-configurable |

### Webhook Inbox

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | No client access | `received` → `processing` → `done` / `failed` |
| `provider text`, `provider_txn_id text?`, `event_kind text`, `provider_event_id text?`, `event_fingerprint text` | Unique `(provider, provider_txn_id, event_kind, event_fingerprint)`; also unique `(provider, provider_event_id)` when present | Server-only | Fingerprint includes authenticated event identity/state needed to distinguish later cumulative partial-refund updates from a replay; duplicate callbacks return existing row |
| `raw_payload jsonb`, `authenticated_at timestamptz?`, `authentication_method text?` | Paymob payload persisted only after verified HMAC; unauthenticated Bunny callback is a hint, not trusted state | Restricted; never user-projected | Provider/event/transaction unique key; authenticated Bunny API lookup required if webhook signature verification is unavailable |
| `status text`, `attempts integer`, `last_error text?`, `received_at timestamptz`, `processed_at timestamptz?` | Nonnegative attempts; status/received index | Worker only | Durable insert precedes 2xx acknowledgement; async bounded retries |

### Video Delete Request

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Owner sees safe completion state; server manages | `pending` → `processing` → `succeeded` / `failed` |
| `bunny_video_id text` | Private provider ID; unique while request is active | Server-only | Every deletion reason uses this queue |
| `reason text` | CHECK: rejection, owner_delete, replacement, course_delete, orphan_reconciliation | Safe reason only | Immutable request reason |
| `attempts integer`, `last_error_code text?`, `created_at timestamptz`, `completed_at timestamptz?` | Nonnegative; retry/status index | Server-only | Retry errors exclude secrets and raw provider payloads |

### Operator Capability (spec Key Entity)

See the shared Platform Operator Capability section above; it supplies the operator capability key and differentiated one-operator/two-operator constraints for approval, refund, payout, and course moderation operations.

## Phase 3a: plans, payment, enrollment, email, authenticated lesson journey

### Teacher Plan Period

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Teacher sees own; operators manage; no client mutation of period | Pending/scheduled/active/expired/cancelled; expiry job or access-time check activates a scheduled period when `starts_at <= now()` |
| `teacher_user_id uuid` | FK → auth users; index by teacher, start/end | Same | Authenticated teacher is subject |
| `plan_id uuid` | FK → Plan; plan snapshot recommended | Same | Selected plan |
| `payment_order_id uuid?` | FK → Payment Order; unique where non-null | Same | Verified successful payment activates paid period; Free may have no payment order |
| `starts_at timestamptz`, `ends_at timestamptz`, `validity tstzrange` | `ends_at > starts_at`; half-open `[)` range; `btree_gist` exclusion constraint prevents overlap for a teacher's active/scheduled periods | Server-time access | One calendar month per purchased period; early renewal starts exactly at the current period's `ends_at` and remains scheduled until activation |
| `grace_ends_at timestamptz?` | `>= ends_at`; index | Server-only enforcement | Three-day grace; no period activated by unverified payment |
| `created_at timestamptz` | Server timestamp | Same | Immutable period; renewal creates another row |

### Payment Order

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Buyer reads own order; operator limited support projection; provider secrets hidden | Payment status and fulfillment status transition independently |
| `buyer_user_id uuid` | FK → auth users; index | Own order only | Set from auth, including guardian payer where permitted |
| `beneficiary_learner_user_id uuid?` | FK → auth users; required for course purpose; null for teacher-plan purpose | Learner projection follows enrollment policy | Course enrollment beneficiary is fixed at order creation |
| Buyer/beneficiary authorization | Cross-row database constraint/trigger follows `spec.md` G2 | Server validates age/guardian link at order creation; webhook cannot change beneficiary | For teacher-plan purpose beneficiary is null; verified course-payment webhook enrolls the stored beneficiary learner |
| `purpose text`, `course_id uuid?`, `plan_id uuid?` | FKs; exactly one target by purpose constraint | Own order | Course or teacher-plan purchase |
| `price_piasters bigint`, `currency text`, `access_duration_snapshot jsonb?` | Nonnegative; immutable at creation | Own order | Price at order creation applies if offer changes later |
| `provider text`, `provider_order_id text?`, `provider_transaction_id text?` | Unique provider identifiers when present | Server-only mapping except safe status | Never accept browser return as payment authority |
| `payment_status text` | CHECK: `pending`, `paid`, `failed`, `expired`, `partially_refunded`, `refunded`; indexed with expiry | Server/webhook writes | Only verified Transaction Processed Callback/reconciliation changes payment status; verified late success can move expired to paid |
| `fulfillment_status text` | CHECK: `pending`, `fulfilled`, `paid_unfulfilled`, `refund_pending`, `refund_failed`, `refunded`; indexed | Server worker/operator projection | Late/paid order with impossible fulfillment becomes `paid_unfulfilled`; never grants access |
| `learner_age_at_purchase integer?`, `consent_state_at_purchase text?` | Nonnegative derived age; immutable consent-state snapshot | Restricted; DOB is not copied to order or exposed | Captured on course order creation |
| `refunded_amount_piasters bigint`, `created_at timestamptz`, `paid_at timestamptz?`, `expires_at timestamptz?` | Nonnegative cumulative integer piasters; indexed by status/expiry; unique idempotency key | Server/webhook writes | Partial refund derives from cumulative provider refunded amount, not a boolean |
| `idempotency_key text` | Unique in buyer/provider scope | Server-only | Duplicate order creation returns same order |

Only the authenticated Transaction Processed Callback changes payment status; response redirects only display status. A verified callback is durably inserted into Webhook Inbox before acknowledgement and processed asynchronously. A fulfillment worker locks the order with `SELECT ... FOR UPDATE`, validates amount, course, beneficiary and order state, then writes payment/fulfillment state, Enrollment and Ledger effects in one database transaction. If a paid order cannot be fulfilled because the order expired, a competing order already fulfilled the learner, or the course was taken down, persist payment `paid` + fulfillment `paid_unfulfilled`; do not grant access. Retry fulfillment up to the configured default of 3 times, then create a system-originated Refund Request and require one eligible operator decision before setting `refund_pending` and enqueueing the refund command. A separate worker calls Paymob outside the database transaction; verified callback/reconciliation moves it to `refunded` or `refund_failed`. Terminal refund-command failure raises an operator task.

### Refund Command (outbox)

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | No client access | `queued` → `processing` → `submitted` / `failed` / `completed` |
| `payment_order_id uuid`, `provider_transaction_id text` | FKs/index; one active command per payment/refund attempt | Server-only | Tied to the paid-unfulfilled order or approved refund |
| `amount_piasters bigint`, `idempotency_key text` | Positive integer piasters; unique idempotency key | Server-only | Amount reconciled to cumulative refunded amount |
| `attempts integer`, `last_error_code text?`, `created_at timestamptz`, `updated_at timestamptz` | Nonnegative attempts; retry index | Server-only | Default retry limit is 3; failed terminal command raises operator task |

### Email Outbox

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | No client access; server dispatcher only | pending → sent/failed |
| `idempotency_key text` | Unique; derived from notification event identity | Server-only | Duplicate scheduling returns the existing row; send decision is idempotent |
| `event_type text`, `recipient_user_id uuid?`, `recipient_email text` | Recipient FK where applicable; indexed by event/status/time | Restricted; never included in public projections | Recipient and event captured at enqueue time |
| `template_key text`, `locale text` | FK or composite FK → Email Template; locale `en` or `ar` | Server-only templates; localized output | Template resolved when queued or dispatched per approved implementation |
| `status text`, `attempt_count integer`, `max_attempts integer`, `next_attempt_at timestamptz?` | `attempt_count >= 0`; `max_attempts > 0`; status index | Server-only | Retry stops at finite configured max; no unlimited retries |
| `created_at timestamptz`, `last_attempt_at timestamptz?`, `sent_at timestamptz?`, `last_error_code text?` | Server timestamps; no secret/provider payload in errors | Server-only | Each attempt/status change recorded; never claim transport guarantees against duplicate delivery |

Email Outbox events in scope: plan reminders at 7 and 1 days before expiry, teacher approval/rejection, and refund decisions. A narrow HTTP API email adapter sends messages; provider choice and pricing verification remain open. Constitution V requires persistent status, idempotent send decisions, and bounded retries.

### Email Template

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `template_key text`, `locale text` | Composite PK; locale is `en` or `ar` | No client writes; content is reviewed before use | Active/inactive versioned template |
| `subject text`, `body text` | Required; safe template variables allow-list | Server-rendered; no caller-provided arbitrary template | Updated through reviewed deployment/config operation |
| `version integer`, `updated_at timestamptz` | Positive version | Server-only | New version does not mutate already queued content unless implementation chooses key/version snapshot |

### Enrollment

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Learner and course owner through authorized projection; operator as needed | scheduled → active → expired/cancelled/refunded; course takedown independently blocks access |
| `course_id uuid`, `learner_user_id uuid` | FKs; indexed; `btree_gist` required; exclusion constraint `EXCLUDE USING gist (course_id WITH =, learner_user_id WITH =, validity WITH &&) WHERE (status IN ('scheduled','active'))` | Same | Prevent overlapping active/scheduled periods |
| `payment_order_id uuid?` | FK → Payment Order; unique when present | Same | Null for zero-price enrollment |
| `source text`, `price_paid_piasters bigint`, `currency text` | Nonnegative, immutable snapshots | Same | Paid order or zero-priced source; no sale ledger event for zero price |
| `validity tstzrange`, `starts_at timestamptz`, `ends_at timestamptz?` | Generated/stored `[starts_at, ends_at)` range; upper `infinity` for unlimited; GiST index | Server-time access check | Early renewal begins at current upper bound; renewal after expiry begins at payment confirmation |
| `status text`, `cancelled_at timestamptz?`, `cancel_reason text?` | CHECK includes scheduled, active, expired, cancelled, refunded; exclusion constraint on scheduled/active | Server controlled | Conflicting concurrent renewal fails with SQLSTATE `23P01`; expiry job/access check expires elapsed rows then activates due rows; every access compares server time; renewal inserts a new immutable row; unlimited active enrollment cannot be renewed into overlap; takedown immediately denies access |
| `created_at`, `updated_at timestamptz` | Server timestamps | Same | State changes audited; renewal inserts a new immutable row |

## Phase 3b: refunds, payouts, and MCQ practice

### Refund Request

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Learner/guardian sees own allowed fields; operator adjudicates | submitted → under_review → approved/rejected → processing/completed/failed |
| `payment_order_id uuid`, `enrollment_id uuid?`, `requester_user_id uuid?`, `request_origin text` | FKs/indexes; one active request per order; origin CHECK distinguishes learner request from system-generated `paid_unfulfilled` recovery; requester is null only for system-generated recovery | Scoped only | Learner requests are within the 14-day window; exception source is takedown/fraud/chargeback; one operator decision is required for either path |
| `reason text?`, `created_at timestamptz` | Safe content, server timestamp | Own request | Request reason is not an eligibility metric |
| `decision text?`, `decision_reason text?`, `decided_by uuid?`, `decided_at timestamptz?` | Operator FK; CHECK/trigger requires one decider distinct from requester, buyer, beneficiary, course owner/teacher, and payee; no creator/approver maker-checker columns | Operator-only decision fields | One operator decision; refund hold remains open until rejection or verified refund completion |
| `provider_refund_id text?`, `completed_at timestamptz?` | Unique per provider when present | Server-only provider fields | Completion follows verified provider result |

### Refund Hold

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | No client writes; operator-safe projection | Open until rejected or provider refund completes |
| `sale_id uuid` | FK to originating sale journal; unique while open; indexed | Server-only linkage | Payout eligibility excludes a sale with an open hold |
| `opened_at timestamptz`, `released_at timestamptz?`, `outcome text?` | Server timestamps; CHECK release/outcome consistency | Restricted | Reject releases; approved stays held through provider processing |

### Journal Entry and Journal Line (append-only ledger)

#### `journal_entries`

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK; indexed by source and creation time | No client writes; operator/finance read by capability | Immutable; corrections use reversing entries |
| `entry_type text` | CHECK: `sale`, `fee_settlement`, `settlement_adjustment`, `gateway_payout_received`, `refund`, `refund_fee_allocation`, `payout`, `platform_top_up`, `teacher_debit_write_off`, `plan_purchase`, `plan_refund` | Server only | Commission is part of `sale`, not a separate type; batch differences post to settlement variance |
| `idempotency_key text` | Unique, required | Server-only | Exactly-once ledger effect per business event |
| `source_payment_order_id uuid?`, `refund_request_id uuid?`, `payout_id uuid?`, `settlement_batch_id text?` | FKs/indexes; settlement batch indexed | Server only | Source and provider reconciliation links |
| `actual_collected_piasters bigint?`, `actual_fees_piasters bigint?`, `currency text` | Nonnegative amounts; EGP in pilot | Finance/operator only | Actual Paymob values are recorded, separate from estimates |
| `recorded_at timestamptz`, `recorded_by uuid?`, `created_by uuid?`, `approved_by uuid?` | Server timestamps/actor FKs; maker-checker CHECK applies only to payout and teacher-debit-write-off journals, requiring distinct operators and neither actor equal to payee/affected teacher; refund journals record the single `decided_by` actor | Server-only mutation | Append-only audit trail; scope of two-person approval is limited to payout/write-off |

#### `journal_lines`

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK; indexed by journal and sale | No client writes; derived balance projections only | Immutable |
| `journal_entry_id uuid` | FK → `journal_entries`; indexed | Server-only | Every journal line belongs to one entry |
| `sale_id uuid` | FK → originating course sale or plan purchase entry; indexed; required | Server-only | Refunds, fee allocations, payouts, and write-offs link to the originating sale; purchase entries self-link |
| `account text` | CHECK includes `payment_clearing`, `platform_cash`, `platform_revenue`, `teacher_payable`, `gateway_fee_expense`, `platform_funding`, `platform_expense`, `settlement_variance`, and `teacher_debit_reserve` | No direct client access | Party/account dimension |
| `debit_piasters bigint`, `credit_piasters bigint` | Nonnegative; CHECK exactly one side is positive; integer piasters | Server-only | Deferred constraint trigger enforces total debit equals total credit for each journal at commit |
| `teacher_user_id uuid?`, `course_id uuid?`, `learner_user_id uuid?` | FKs and contextual indexes | Restricted projections | Required where relevant to teacher payable |

Database privileges and triggers block UPDATE/DELETE on both tables. A deferred constraint trigger validates nonempty journals and `sum(debit_piasters) = sum(credit_piasters)` at transaction commit. Corrections are new reversing entries. Plan-purchase and plan-refund entry types are included, but the credit account/revenue recognition timing remains open for the accountant.

**Balancing rule (single rule):** every journal event's signed entries sum to zero. No batch is required to sum to the captured price. `payment_clearing` is the platform's cash/settlement control asset: a debit means money owed to or held for the platform by the gateway. `platform_cash` records funds received to the platform account. Positive is debit and negative is credit.

For a 500 EGP sale with Free terms (50,000 piasters; illustrative gateway fee 1,910; net 48,090; commission 9,618; teacher share 38,472), create one sale journal: payment clearing `+50,000`, platform revenue `-11,528` (commission plus fee), teacher payable `-38,472`; total `0`. Fee settlement is gateway fee expense `+1,910`, payment clearing `-1,910`; total `0`. When the gateway pays out the net 48,090, the `gateway_payout_received` journal is platform cash `+48,090`, payment clearing `-48,090`; total `0`.

For an in-window refund after that gateway payout, reverse the sale against cash: platform cash `-50,000`, platform revenue `+11,528`, teacher payable `+38,472`; total `0`. The non-returned fee allocation journal is platform revenue `+382`, teacher payable `+1,528`, gateway fee expense `-1,910`; total `0`. That leaves platform cash short by 1,910 piasters. Record a `platform_top_up` journal: platform cash `+1,910`, platform funding `-1,910`; total `0`. Pro allocation is platform/teacher 191/1,719; Ultra is 96/1,814 piasters. Teacher payable ends with a 1,528-piaster debit balance; platform revenue with a 382-piaster debit balance; the top-up credit of 1,910 piasters offsets both. Each event balances independently.

If the teacher was already paid the 38,472-piaster share before an allowed exception refund (takedown, fraud, or chargeback), the payout journal first debits teacher payable `+38,472` and credits platform cash `-38,472` (sum `0`). The refund reversal then debits teacher payable `+38,472` alongside platform cash `-50,000`, platform revenue `+11,528` (sum `0`); the fee allocation debits teacher payable another `+1,528`, debits platform revenue `+382`, and credits gateway fee expense `-1,910` (sum `0`). The teacher's carried debit is therefore 40,000 piasters: the full 38,472 already paid plus the 1,528 fee allocation. A separate balanced top-up covers the cash deficit as above. Carry the debit against future earnings; if none remain, two distinct operators approve a `teacher_debit_write_off`, neither being the affected teacher/payee. The platform absorbs the debt and never requests repayment.

If the teacher leaves or becomes inactive with no future earnings, an operator may execute the configured `teacher_debit_write_off` trigger. Write off the 1,528-piaster teacher debit with teacher payable `-1,528` (credit) and platform expense `+1,528` (debit); total `0`. The platform absorbs the amount and never requests repayment from the teacher. If future earnings continue, carry the debit forward and deduct it from those earnings instead.

`matured_at` for a sale is purchase time plus the 14-day refund window and the configured 2-day review buffer. `refund_holds` has one row per held sale with `opened_at`, `released_at`, and `outcome`; a payout is eligible only when the sale is mature and no open hold exists. The single payout-eligibility view computes net due from that sale's own journal lines, so a sale reversal is not subtracted again after excluding an immature credit. A rejected refund releases its hold. An approved refund keeps the hold until provider refund completion/reconciliation; the sale reversal and fee allocation are each linked and posted once. Payouts are monthly, only sales older than the refund window are eligible, and the operator-configurable minimum remains 200 EGP. Post-payout exception refunds for takedown, fraud, or chargeback create debt for the full paid teacher share plus fee allocation, carried against future earnings; if no future earnings remain, two distinct operators approve a write-off against the dedicated `teacher_debit_reserve`, subject to the 200,000-piaster cap. Neither approver may be the affected teacher/payee. The platform absorbs this debt and never requests repayment. SC-005 checks payable balances from journal lines and per-entry debit/credit equality; SC-015 checks maturity, open holds, reversal, fee allocation, and zero sums.

### Payout

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Payee sees status/amount; operator manages; no self-review | `recorded` |
| `teacher_user_id uuid` | FK → auth users; indexed | Own payout summary only | Payee cannot review/record own payout |
| `amount_piasters bigint`, `currency text` | Positive integer; cannot exceed payout-eligibility view | Restricted | Monthly manual payout from mature, unheld per-sale payable |
| `status text`, `created_by uuid`, `approved_by uuid`, `recorded_at timestamptz` | Operator FKs; CHECK creator `IS DISTINCT FROM` approver and neither equals payee; daily cap defaults to 2,000,000 piasters | Operator-only mutation | Two-person maker-checker; backup operator exists before first payout |
| `ledger_journal_id uuid?` | FK/source key | Hidden from public | Link to payout journal |

### Audit Log (spec entity “Audit Record”)

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK; table `audit_log`; index `(target_type,target_id,created_at)` | No client writes; operator/security scoped reads | Append-only; UPDATE/DELETE denied by grants and trigger |
| `actor_user_id uuid?`, `actor_capability text?` | Actor FK; capability snapshot | Restricted | Actor derived server-side; record the second approver only for payout and teacher-debit write-off maker-checker |
| `action text`, `target_type text`, `target_id uuid?` | Required; indexed | Restricted | Approval, publication, consent, cancellation, refund, payout, ledger/config changes |
| `metadata jsonb`, `created_at timestamptz` | Safe allow-listed metadata; server timestamp | No secrets, credentials, private object keys, or signed URLs | Immutable; retention requires review |

## Phase 3b: questions and answers

### Course Question

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Owner authoring; enrolled learner gets safe projection; no answer key before submission | draft/published/archived |
| `course_id uuid`, `lesson_id uuid?`, `owner_id uuid` | FKs; lesson must belong to course; indexed | Course owner and active enrollment | Owner derived from Course |
| `prompt text`, `choices jsonb`, `correct_choice integer`, `explanation text?` | Content validation; correct choice excluded from learner projection | Key only to owner and trusted evaluator | MCQ only in current scope |
| `position integer`, `created_at`, `updated_at timestamptz` | Ordered index by scope/position | Same | Owner-controlled |

### Course Answer

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Learner sees own response/feedback after submission; owner sees only teaching projection allowed by policy | submitted/evaluated; no client transition |
| `question_id uuid`, `learner_user_id uuid`, `enrollment_id uuid` | FKs; unique idempotency key; indexes by learner/question | Active enrollment checked on read/write | One response per retry key; exact retry policy reviewed |
| `selected_choice integer`, `is_correct boolean`, `feedback jsonb?` | Server validates/evaluates; feedback after submission | Correctness server-set | Never accepted as client truth |
| `idempotency_key text`, `submitted_at timestamptz` | Unique per learner/question/key | Server write | Duplicate retry returns same result |

## Phase 4: learner progress

### Lesson Progress

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `learner_user_id uuid`, `lesson_id uuid` | Composite PK; FK → auth/Lesson; course relationship validated | Learner only; owner visibility only per approved policy | Upsert for learner/lesson |
| `last_position_seconds integer` | Nonnegative and bounded by trusted duration when known | Server validates | Progress is not proof of completion |
| `completed_at timestamptz?`, `updated_at timestamptz` | Server timestamps | Same | Completion threshold is not defined unless product rule approved |

## State and authorization invariants

- Payment confirmation comes only from a verified provider event/reconciliation; browser return never creates an Enrollment.
- Active enrollment and course status are checked at each media/material/question access. Course takedown blocks finite and unlimited access immediately; refund adjudication is separate. Access revocation meets 60 seconds. An already-started exam attempt may finish after course expiry.
- Refund Request uses one operator decision who is not requester, buyer, beneficiary, course owner/teacher, or payee. Payout and teacher-debit write-off require two distinct operators, neither the payee/affected teacher; teacher approval and first-course review use one operator who is not the subject.
- Plan prices, gateway fee terms, consent-evidence retention after account closure, age/legal review, payout-provider availability, and refund fee allocation remain subject to the spec Open Questions. This draft adds no unapproved values.
