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
| `monthly_price_piasters bigint`, `paid_course_limit integer`, `commission_rate_basis_points integer` | Nonnegative; commission range constrained | Same | Plan values in spec; effective plan snapshotted per sale |
| `created_at`, `updated_at timestamptz` | Server timestamps | Same | Updated only by operator operation |

### Configuration

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | No client writes; only approved public-safe values may be read | Current value per key |
| `key text`, `value jsonb` | `key` unique; index on key | Operator-only reads/writes; public projections are explicitly allow-listed | Versioned change captured in Audit Record |
| `updated_at timestamptz`, `updated_by uuid` | FK → auth user | Server-only mutation | Operator changes value; value bounds/configured status require validation |

Configuration includes gateway fee rate/fixed fee; Free/Pro/Ultra total video-hour caps (20/100/500 hours); material/video upload maximums (50 MB/2 GB); monthly payout schedule and minimum (200 EGP); and other explicitly operator-configurable settings. The free-priced course's maximum 5 video hours counts toward the configured plan total. Keys include `plan_video_hour_caps`, `material_max_size_mb`, `video_max_size_gb`, `payout_frequency`, and `payout_minimum_piasters`. Values awaiting legal/provider verification remain gated as stated in spec.

### Guardian-Learner Link

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Linked guardian/learner may read their permitted relationship projection; writes through authorized registration flow | Pending/active/revoked; exact verification is open |
| `guardian_user_id uuid`, `learner_user_id uuid` | FKs → auth users; unique pair; no self-link | No unrelated account access | Created with guardian flow; revocation recorded, history retained per policy |
| `relationship_type text`, `created_at timestamptz`, `revoked_at timestamptz?` | Relationship vocabulary requires review | Minimize exposure | Server timestamps |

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
| `id uuid` | PK | Owner/operator access; public reads published projection only; learners via enrollment | Draft → in_review → published → unpublished; operator takedown immediately blocks access and refund review remains separate |
| `owner_id uuid` | FK → auth users; indexed; immutable after creation | Owner scoped | Set from verified identity |
| `linked_group_id uuid?` | FK → existing groups; index; same owner constraint | Group relationship grants no course access | Nullable link only |
| `title text`, `description text?`, `cover_asset_id uuid?`, `public_cover_asset_id uuid?` | Required title; asset FKs → Course Asset; links/images disallowed in Markdown | Draft/original cover private; public projection returns sanitized derivative only | Publish generates/sets sanitized derivative; unpublish/takedown removes it from public projection |
| `price_piasters bigint`, `currency text` | Nonnegative; currency EGP in pilot | Public current offer; immutable order snapshot elsewhere | Offer edits affect only orders created afterward |
| `access_duration_months integer?`, `unlimited_access boolean` | Nonnegative; finite duration in calendar months | Public offer fields | Finite calendar-month duration or unlimited |
| `first_course_reviewed_at timestamptz?`, `created_at`, `updated_at`, `published_at timestamptz?` | Server timestamps; owner/status index | Server controlled | First-course gate per spec |

Course takedown stops access immediately for finite and unlimited enrollments. Refunds are reviewed separately under the refund process. Deletion remains blocked while active enrollments exist. At most one zero-priced course per teacher; its maximum 5 video hours count toward the teacher's configured total plan-hour cap.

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
| `state text`, `created_at`, `updated_at timestamptz` | State/index by course | Access only when ready | Uploading → ready/failed → deleted |

### Video Metadata (spec entity “Video Asset”)

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Owner metadata; learner gets only short-lived playback grant after fresh check | Uploading → processing → ready/failed/deleted |
| `course_asset_id uuid` | FK → Course Asset; unique | Same | One video metadata record per asset |
| `provider text`, `provider_asset_id text` | Provider ID private; unique within provider | Never sent as authorization token | Bunny direct upload; provider-neutral contract |
| `duration_seconds integer?`, `processing_error text?` | Nonnegative; server/provider-confirmed | Owner-safe error projection | Updated only from trusted provider reconciliation |
| `created_at`, `updated_at`, `ready_at timestamptz?` | Server timestamps | Same | State timestamps |

Access grants are revoked within 60 seconds after cancellation, takedown, or expiry. Total plan video hours use provider-confirmed duration across the teacher's courses; the single free-priced course contributes to the same total.

### Operator Capability (spec Key Entity)

See the shared Platform Operator Capability section above; it supplies the operator capability key and self-review constraint used by approval, refund, payout, and course moderation operations.

## Phase 3a: plans, payment, enrollment, email, authenticated lesson journey

### Teacher Plan Period

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Teacher sees own; operators manage; no client mutation of period | Pending/active/expired/cancelled; one-time plan period |
| `teacher_user_id uuid` | FK → auth users; index by teacher, start/end | Same | Authenticated teacher is subject |
| `plan_id uuid` | FK → Plan; plan snapshot recommended | Same | Selected plan |
| `payment_order_id uuid?` | FK → Payment Order; unique where non-null | Same | Verified successful payment activates paid period; Free may have no payment order |
| `starts_at timestamptz`, `ends_at timestamptz` | `ends_at > starts_at`; indexed | Server-time access | One calendar month per purchased period |
| `grace_ends_at timestamptz?` | `>= ends_at`; index | Server-only enforcement | Three-day grace; no period activated by unverified payment |
| `created_at timestamptz` | Server timestamp | Same | Immutable period; renewal creates another row |

### Payment Order

| Column | Keys / constraints / index | RLS summary | States / transitions |
|---|---|---|---|
| `id uuid` | PK | Buyer reads own order; operator limited support projection; provider secrets hidden | created → pending → paid/failed/expired/refunded |
| `buyer_user_id uuid` | FK → auth users; index | Own order only | Set from auth, including guardian payer where permitted |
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
| `id uuid` | PK | Learner and course owner through authorized projection; operator as needed | active → expired/cancelled/refunded; course takedown independently blocks access |
| `course_id uuid`, `learner_user_id uuid` | FKs; index; uniqueness policy for current enrollment requires review | Same | No self-purchase; concurrent activation idempotent |
| `payment_order_id uuid?` | FK → Payment Order; unique when present | Same | Null for zero-price enrollment |
| `source text`, `price_paid_piasters bigint`, `currency text` | Nonnegative, immutable snapshots | Same | Paid order or zero-priced source; no sale ledger event for zero price |
| `starts_at timestamptz`, `ends_at timestamptz?` | Index; null only for explicit unlimited | Server-time access check | Starts at confirmation, or prior end for early renewal |
| `status text`, `cancelled_at timestamptz?`, `cancel_reason text?` | State check/index | Server controlled | Operator takedown immediately denies access; refund decision separate |
| `created_at`, `updated_at timestamptz` | Server timestamps | Same | State changes audited |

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
| `account text` | Check: `payment_clearing`, `platform_revenue`, `teacher_payable`, `gateway_fee_expense` | No direct client access | Account class identifies party/account dimension |
| `teacher_user_id uuid?`, `course_id uuid?`, `learner_user_id uuid?` | FKs; contextual indexes | Restricted projections | Required for teacher payable context where relevant |
| `payment_order_id uuid?`, `enrollment_id uuid?`, `refund_request_id uuid?`, `payout_id uuid?`, `reverses_entry_id uuid?` | FKs; idempotency uniqueness by event/source/account | Server only | Links source and reversal/compensation |
| `amount_piasters bigint`, `currency text` | Signed; EGP pilot; integer piasters | Server only | Positive = debit; negative = credit; each journal sums exactly zero |
| `plan_code_snapshot text?`, `commission_rate_bps integer?`, `gateway_fee_piasters bigint?` | Immutable source snapshots | Restricted | Sale values captured at order/payment confirmation |
| `eligible_at timestamptz?`, `recorded_at timestamptz`, `recorded_by uuid?` | Indexed for payable maturity; actor FK | Server-generated | Eligibility time is sale time + 14 days; payout includes only matured sales older than 14 days; posting remains immutable |

**Balancing rule (single rule):** every journal event's signed entries sum to zero. No batch is required to sum to the captured price; account balances are the signed sums of their entries. For a 500 EGP sale with Free terms, create one sale journal: payment clearing `+50,000`, platform revenue `-11,528`, teacher payable `-38,472` piasters; total `0`. Platform revenue includes the captured gateway fee amount; after fee settlement it nets to the 9,618-piaster commission. For the illustrative 1,910-piaster gateway fee, a separate fee-settlement journal debits gateway fee expense `+1,910` and credits payment clearing `-1,910`; total `0`. The resulting teacher payable is 38,472 piasters, subject to maturity and later adjustments. Fee/commission values and shares are snapshots.

An approved in-window refund reverses the sale journal with payment clearing `-50,000`, platform revenue `+11,528`, teacher payable `+38,472`; total `0`. Since the illustrative 1,910-piaster gateway fee was already recorded as an expense and is not returned, the separately balanced fee-loss allocation journal records the platform share as platform revenue `+382`, teacher share as teacher payable `+1,528`, and clears gateway fee expense with `-1,910`; total `0`. This assigns 382 piasters to platform revenue and 1,528 piasters against the teacher's future payable. After reversal and allocation, the teacher payable account has a 1,528-piaster debit balance, carried against future payable. Equivalent Pro/Ultra allocations are platform/teacher 191/1,719 and 96/1,814 piasters respectively. The 14-day operator decision rule is stated in spec; a usage-based rule may be considered after Phase 4 progress logging.

Teacher payable due = the negative of the signed sum of that teacher's `teacher_payable` entries (a credit is stored as a negative amount; a debit balance can make the amount due negative). “Payable only after the 14-day refund window” is enforced by excluding immature sale credits from withdrawable value, then applying linked refund/fee debits and payouts. Payouts are recorded monthly, and only sales older than 14 days count toward the operator-configurable 200 EGP minimum. SC-005 checks that the derived teacher balance equals the payable-account entries after sign conversion and that each journal balances. SC-015 checks maturity gating, refund reversal/fee-share allocation, and zero journal totals. A payout journal debits teacher payable and credits payment clearing for the same amount.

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
