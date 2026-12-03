# Data Model: Courses, Enrollment, and Teacher Plans

**Status: Draft - needs review.** Field types, indexes, constraints, RLS summaries, and transitions below are a migration/test design baseline, not an approved schema. Resolve the listed Open Questions before implementation. Existing profile identity remains `auth.users.id`; do not add fixed teacher/learner/operator roles. All money is integer piasters and EGP unless a future approved decision changes that.

## Shared conventions and existing entities

- Every new table has a UUID primary key unless a composite key is stated, server-generated timestamps, RLS enabled, and no client privilege beyond its explicit policy. Privileged writes use narrow server/database operations and operator capability checks.
- The operator is a private, server-controlled capability. An operator may also be a teacher, buyer, or payee; the same operator cannot review or adjudicate their own item (application, course, refund, or payout).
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

Configuration includes gateway fee rate/fixed fee; material/video upload maximums (50 MB/2 GB); maximum concurrent video processing per teacher (default 3); monthly payout schedule and minimum (200 EGP); the operator-configured teacher debit write-off trigger; and other explicitly operator-configurable settings. Per-plan video-hour caps live only on Plan. The free-priced course's maximum 5 video hours counts toward that plan total. Keys include `material_max_size_mb`, `video_max_size_gb`, `max_concurrent_video_processing`, `payout_frequency`, `payout_minimum_piasters`, and `teacher_debit_write_off_trigger`. Values awaiting legal/provider verification remain gated as stated in spec.

### Guardian-Learner Link

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Linked guardian/learner may read their permitted relationship projection; writes through authorized registration flow | Pending until guardian verifies the unique login alias; then active/revoked |
| `guardian_user_id uuid`, `learner_user_id uuid` | FKs → auth users; unique pair; no self-link | No unrelated account access | Created with guardian flow; revocation recorded, history retained per policy |
| `relationship_type text`, `created_at timestamptz`, `revoked_at timestamptz?` | Relationship vocabulary requires review | Minimize exposure | Server timestamps |

An under-15 learner's login email is a unique guardian-controlled plus-address alias, unique among login emails. Activate the account only after the guardian clicks the verification link delivered to that alias; do not detect provider support. If it remains unverified, show localized AR/EN guidance that the alias must reach the guardian's inbox and suggest a plus-address-supporting provider such as Gmail. Resolve the guardian's primary account email through this link for the under-15 video watermark; never use the child's alias as the watermark identity. Username-based child login is future work only if guardians report problems.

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
| `teacher_user_id uuid` | FK → auth users; index; one current record per teacher (partial unique requires review) | No unrelated account access | Server-controlled status transition |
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
| `video_metadata_id uuid?` | FK → Video Metadata | Only authorized playback grant exposes media | Optional until ready |
| `created_at`, `updated_at timestamptz` | Server timestamps | Same | Server-managed |

### Course Asset (also covers spec entities “Video Asset” and “Material”)

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Owner; active learner only for allowed downloadable material; operator moderation; sanitized public cover derivative only | Uploading → ready/failed → deleted |
| `course_id uuid`, `lesson_id uuid?` | FKs → Course/Lesson; indexed; lesson must belong to course | Same | Required course scope |
| `kind text` | Original cover/public cover derivative/material/video; check constraint | Original covers/material/video private; only sanitized published derivative public | Purpose is fixed at creation |
| `storage_provider text`, `provider_object_key text`, `derived_from_asset_id uuid?` | Private mapping; provider/key unique as applicable; derivative FK to source asset | Private mapping never exposed as authorization input; public derivative uses allow-listed public projection | Materials use presigned direct-to-R2; video uses Bunny direct upload; sanitized derivative created on publish |
| `download_allowed boolean`, `created_by uuid` | Creator FK; server attribution | Download setting enforced server-side | Owner-controlled setting |
| `state text`, `created_at`, `updated_at timestamptz` | State/index by course; state check includes `rejected_over_limit` | Access only when ready | Uploading → processing → ready/failed/rejected_over_limit → deleted; over-limit rejection keeps lesson not publish-ready |

### Video Metadata (spec entity “Video Asset”)

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Owner metadata; learner gets only short-lived playback grant after fresh check | Uploading → processing → ready/failed/rejected_over_limit/deleted |
| `course_asset_id uuid` | FK → Course Asset; unique | Same | One video metadata record per asset |
| `provider text`, `provider_asset_id text` | Provider ID private; unique within provider | Never sent as authorization token | Bunny direct upload; provider-neutral contract |
| `duration_seconds integer?`, `processing_error text?` | Nonnegative; server/provider-confirmed | Owner-safe error projection | Updated only from trusted provider reconciliation; after processing confirms duration, cap enforcement can reject as `rejected_over_limit` |
| `status text` | CHECK status IN (uploading, processing, ready, failed, rejected_over_limit, deleted); index by status | Owner sees localized status/message; playback only when ready | Count toward plan cap only when ready and non-deleted; unpublished-course and free-priced-course videos count |
| `provider_delete_status text?`, `provider_delete_error_code text?`, `provider_delete_last_attempt_at timestamptz?` | CHECK status IN (pending, succeeded); index pending deletes; provider error code only, no payload | Server-only; owner sees rejection message, not provider details | On `rejected_over_limit`, request Bunny deletion immediately; reconciliation retries while pending and marks provider deletion succeeded |
| `created_at`, `updated_at`, `ready_at timestamptz?` | Server timestamps | Same | State timestamps |

At video upload-session creation, deny a session if ready, non-deleted teacher video hours already meet the Plan `video_hour_cap_hours`, or if the teacher already has the configured maximum number of videos uploading/processing (default 3). When trusted provider processing completes and confirms `duration_seconds`, serialize the per-teacher cap check (for example, with a lock on a teacher Plan/usage row or an advisory lock) so concurrent completions cannot both pass. Count only ready, non-deleted videos across all courses, including unpublished courses and free-priced courses. An over-cap video is `rejected_over_limit`, the owner receives a localized message, the lesson cannot be publish-ready, and Bunny deletion is requested immediately through the provider adapter. If deletion fails, retain a pending provider-delete status and retry through reconciliation until succeeded. Access grants are revoked within 60 seconds after cancellation, takedown, or expiry.

### Operator Capability (spec Key Entity)

See the shared Platform Operator Capability section above; it supplies the operator capability key and self-review constraint used by approval, refund, payout, and course moderation operations.

## Phase 3a: plans, payment, enrollment, email, authenticated lesson journey

### Teacher Plan Period

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Teacher sees own; operators manage; no client mutation of period | Pending/scheduled/active/expired/cancelled; expiry job or access-time check activates a scheduled period when `starts_at <= now()` |
| `teacher_user_id uuid` | FK → auth users; index by teacher, start/end | Same | Authenticated teacher is subject |
| `plan_id uuid` | FK → Plan; plan snapshot recommended | Same | Selected plan |
| `payment_order_id uuid?` | FK → Payment Order; unique where non-null | Same | Verified successful payment activates paid period; Free may have no payment order |
| `starts_at timestamptz`, `ends_at timestamptz` | `ends_at > starts_at`; indexed; no-overlap constraint for periods per teacher | Server-time access | One calendar month per purchased period; early renewal starts exactly at the current period's `ends_at` and remains scheduled until activation |
| `grace_ends_at timestamptz?` | `>= ends_at`; index | Server-only enforcement | Three-day grace; no period activated by unverified payment |
| `created_at timestamptz` | Server timestamp | Same | Immutable period; renewal creates another row |

### Payment Order

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Buyer reads own order; operator limited support projection; provider secrets hidden | created → pending → paid/failed/expired/refunded |
| `buyer_user_id uuid` | FK → auth users; index | Own order only | Set from auth, including guardian payer where permitted |
| `beneficiary_learner_user_id uuid?` | FK → auth users; required for course purpose; null for teacher-plan purpose | Learner projection follows enrollment policy | Course enrollment beneficiary is fixed at order creation |
| Buyer/beneficiary authorization | Cross-row database constraint/trigger: under 15, buyer must be the linked guardian; ages 15–17, buyer may be learner or linked guardian; otherwise buyer must be learner | Server validates age/guardian link at order creation; webhook cannot change beneficiary | For teacher-plan purpose beneficiary is null; verified course-payment webhook enrolls the stored beneficiary learner |
| `purpose text`, `course_id uuid?`, `plan_id uuid?` | FKs; exactly one target by purpose constraint | Own order | Course or teacher-plan purchase |
| `price_piasters bigint`, `currency text`, `access_duration_snapshot jsonb?` | Nonnegative; immutable at creation | Own order | Price at order creation applies if offer changes later |
| `provider text`, `provider_order_id text?`, `provider_transaction_id text?` | Unique provider identifiers when present | Server-only mapping except safe status | Never accept browser return as payment authority |
| `status text`, `created_at`, `paid_at timestamptz?`, `expires_at timestamptz?` | Indexed by status/expiry; unique idempotency key | Server/webhook writes | Only verified webhook/reconciliation sets paid |
| `idempotency_key text` | Unique in buyer/provider scope | Server-only | Duplicate order creation returns same order |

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
| `course_id uuid`, `learner_user_id uuid` | FKs; indexed; partial unique index `(course_id, learner_user_id) WHERE status = 'active'`; scheduled rows are outside this index until activated | Same | No duplicate active enrollment; concurrent activation idempotent |
| `payment_order_id uuid?` | FK → Payment Order; unique when present | Same | Null for zero-price enrollment |
| `source text`, `price_paid_piasters bigint`, `currency text` | Nonnegative, immutable snapshots | Same | Paid order or zero-priced source; no sale ledger event for zero price |
| `starts_at timestamptz`, `ends_at timestamptz?` | Index; null only for explicit unlimited | Server-time access check | Starts at confirmation, or prior end for early renewal |
| `status text`, `cancelled_at timestamptz?`, `cancel_reason text?` | CHECK includes scheduled, active, expired, cancelled, refunded; index by state; partial unique active index on course/learner | Server controlled | Early renewal is inserted as scheduled while the current row remains active; expiry job or access-time check first expires elapsed rows, then activates due rows when `starts_at <= now()`; every access compares expiry with server time; renewal inserts a new immutable row; takedown immediately denies access; refund decision separate |
| `created_at`, `updated_at timestamptz` | Server timestamps | Same | State changes audited; renewal inserts a new immutable row |

## Phase 3b: refunds, payouts, and MCQ practice

### Refund Request

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Learner/guardian sees own allowed fields; operator adjudicates | submitted → under_review → approved/rejected → processing/completed/failed |
| `payment_order_id uuid`, `enrollment_id uuid`, `requester_user_id uuid` | FKs; indexed; one active request per order (draft constraint) | Scoped only | Requested within 14 days; operator adjudicates, may deny for heavy use or repeated requests |
| `reason text?`, `created_at timestamptz` | Safe content, server timestamp | Own request | Request reason is not an eligibility metric |
| `decision text?`, `decision_reason text?`, `reviewed_by uuid?`, `reviewed_at timestamptz?` | Reviewer FK; operator capability; no self-review | Operator-only decision fields | The reviewing operator cannot be the requester, buyer, teacher, payee, or other item subject for that decision |
| `provider_refund_id text?`, `completed_at timestamptz?` | Unique per provider when present | Server-only provider fields | Completion follows verified provider result |

### Ledger Entry (append-only)

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | No client writes; teacher/payee reads a derived balance statement; operator/finance read by capability | Immutable; corrections are new compensating entries |
| `journal_id uuid` | Index/group key; all entries in a journal event must sum to zero | Server operation only | One financial event per journal |
| `journal_type text` | CHECK: `sale`, `fee_settlement`, `gateway_payout_received`, `refund`, `refund_fee_allocation`, `payout`, `platform_top_up`, `teacher_debit_write_off` | Server only | Identifies the balanced financial event represented |
| `account text` | Check: `payment_clearing`, `platform_cash`, `platform_revenue`, `teacher_payable`, `gateway_fee_expense`, `platform_funding`, `platform_expense` | No direct client access | Account class identifies party/account dimension |
| `teacher_user_id uuid?`, `course_id uuid?`, `learner_user_id uuid?` | FKs; contextual indexes | Restricted projections | Required for teacher payable context where relevant |
| `payment_order_id uuid?`, `enrollment_id uuid?`, `refund_request_id uuid?`, `payout_id uuid?`, `reverses_entry_id uuid?` | FKs; idempotency uniqueness by event/source/account | Server only | Links source and reversal/compensation |
| `amount_piasters bigint`, `currency text` | Signed; EGP pilot; integer piasters | Server only | Positive = debit; negative = credit; each journal sums exactly zero |
| `plan_code_snapshot text?`, `commission_rate_bps integer?`, `gateway_fee_piasters bigint?` | Immutable source snapshots | Restricted | Sale values captured at order/payment confirmation |
| `eligible_at timestamptz?`, `recorded_at timestamptz`, `recorded_by uuid?` | Indexed for payable maturity; actor FK | Server-generated | Eligibility time is sale time + 14 days; payout includes only matured sales older than 14 days; posting remains immutable |

**Balancing rule (single rule):** every journal event's signed entries sum to zero. No batch is required to sum to the captured price. `payment_clearing` is the platform's cash/settlement control asset: a debit means money owed to or held for the platform by the gateway. `platform_cash` records funds received to the platform account. Positive is debit and negative is credit.

For a 500 EGP sale with Free terms (50,000 piasters; illustrative gateway fee 1,910; net 48,090; commission 9,618; teacher share 38,472), create one sale journal: payment clearing `+50,000`, platform revenue `-11,528` (commission plus fee), teacher payable `-38,472`; total `0`. Fee settlement is gateway fee expense `+1,910`, payment clearing `-1,910`; total `0`. When the gateway pays out the net 48,090, the `gateway_payout_received` journal is platform cash `+48,090`, payment clearing `-48,090`; total `0`.

For an in-window refund after that gateway payout, reverse the sale against cash: platform cash `-50,000`, platform revenue `+11,528`, teacher payable `+38,472`; total `0`. The non-returned fee allocation journal is platform revenue `+382`, teacher payable `+1,528`, gateway fee expense `-1,910`; total `0`. That leaves platform cash short by 1,910 piasters. Record a `platform_top_up` journal: platform cash `+1,910`, platform funding `-1,910`; total `0`. Pro allocation is platform/teacher 191/1,719; Ultra is 96/1,814 piasters. Teacher payable ends with a 1,528-piaster debit balance; platform revenue with a 382-piaster debit balance; the top-up credit of 1,910 piasters offsets both. Each event balances independently.

If the teacher leaves or becomes inactive with no future earnings, an operator may execute the configured `teacher_debit_write_off` trigger. Write off the 1,528-piaster teacher debit with teacher payable `-1,528` (credit) and platform expense `+1,528` (debit); total `0`. The platform absorbs the amount and never requests repayment from the teacher. If future earnings continue, carry the debit forward and deduct it from those earnings instead.

Teacher payable due is the negative of the signed sum of that teacher's `teacher_payable` entries (a credit is stored as a negative amount; a debit balance can make the amount due negative). “Payable only after the 14-day refund window” is enforced by excluding immature sale credits from withdrawable value, then applying linked refund/fee debits and payouts. Payouts are recorded monthly, and only sales older than 14 days count toward the operator-configurable 200 EGP minimum. A payout journal debits teacher payable and credits platform cash for the same amount. SC-005 checks that the derived teacher balance equals payable-account entries after sign conversion and each journal balances. SC-015 checks maturity gating, refund reversal/fee-share allocation, and zero journal totals.

### Payout

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Payee sees status/amount; operator manages; no self-review | `recorded` |
| `teacher_user_id uuid` | FK → auth users; indexed | Own payout summary only | Payee cannot review/record own payout |
| `amount_piasters bigint`, `currency text` | Positive integer; cannot exceed matured payable balance net of adjustments | Restricted | Payout is manually recorded monthly; only sales older than 14 days are eligible |
| `status text`, `recorded_by uuid`, `recorded_at timestamptz` | Operator FK/capability, server timestamp | Operator-only mutation | `recorded`; any additional outcome states require process review |
| `ledger_journal_id uuid?` | FK/source key | Hidden from public | Link to payout journal |

### Audit Record

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK; index `(target_type,target_id,created_at)` | No client writes; operator/security scoped reads | Append-only |
| `actor_user_id uuid?`, `actor_capability text?` | Actor FK; capability snapshot | Restricted | Actor derived server-side |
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
- Refund Request and Payout review require an operator capability and deny self-review for the operator who is the requester, teacher, buyer, payee, or other item subject as relevant.
- Plan prices, gateway fee terms, consent-evidence retention after account closure, age/legal review, payout-provider availability, and refund fee allocation remain subject to the spec Open Questions. This draft adds no unapproved values.
