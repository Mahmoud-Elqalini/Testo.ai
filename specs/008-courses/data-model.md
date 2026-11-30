# Data Model: Courses, Enrollment, and Teacher Plans

This model is limited to the phase 1–4 pilot. Phase 5 practice/exam entities and phase 6 plan/subscription management are outlined as future work and MUST NOT be treated as settled schema. The pilot has one configurable maximum upload size per file, independent of teacher plan tiers; its value is intentionally unset until an operator configures it.

## Existing Entities Reused

### Account/Profile (`public.profiles`, `auth.users`)

Identity remains the authenticated Supabase user ID. No `teacher`, `learner`, or `operator` value is added to a profile role column. The current schema after migration 0022 has no fixed account role. Resource ownership and enrollment relationships determine ordinary course access.

### Group (`public.groups`)

A course may optionally reference a group only when both are owned by the same account. That reference does not create a course enrollment or grant access to course materials. Existing group invitation membership remains separate.

## Phase 1: Approval, Course Authoring, Materials

### Teacher Approval

| Field | Rule |
|---|---|
| `user_id` | Authenticated account; one current approval record per account |
| `status` | Pending/approved/rejected/suspended states to be finalized with workflow clarification; server controlled |
| `requested_at`, `reviewed_at` | Server timestamps |
| `reviewed_by` | Platform operator capability holder; not a profile role |
| `decision_reason` | Required for rejection; private to requester/operator unless policy decides otherwise |
| audit metadata | Append-only decision history or immutable audit events; exact retention is open |

The spec does not define the request/intake flow, required identity evidence, suspension behavior, or bootstrap for the first operator. These are clarification gates, not schema defaults.

### Platform Operator Capability

Server-controlled capability associated with a profile, separated from course ownership and any user-facing account type. No client SELECT/INSERT/UPDATE/DELETE or self-grant. Operations read it only through a protected server/database authorization boundary. First operator provisioning and recovery require an approved operational procedure before Phase 1 review flows can be deployed.

### Course

| Field | Rule |
|---|---|
| `id` | UUID primary key |
| `owner_id` | Required FK to profile; set from authenticated identity and immutable to client updates |
| `linked_group_id` | Nullable FK to existing group; must have same `owner_id`; grants no course access |
| `title`, `description` | Required/localized or language-neutral content fields; safe Markdown; title rendering limited to inline formatting |
| `cover_asset_id` | Optional reference to private or intentionally public cover object; exposure policy must be explicit |
| `price_amount`, `currency` | Nonnegative EGP amount snapshot for current offer; zero is allowed; no current offer edit changes an existing payment request |
| `access_duration` | Configurable finite duration or explicit unlimited value; units and calendar arithmetic remain open |
| `status` | Draft, in-review, published, unpublished; transitions checked server-side |
| `first_course_reviewed_at` | Server-managed evidence for first-course gate; exact rule when course is removed/recreated requires clarification |
| timestamps | Server-generated creation/update/publication timestamps; audit relevant transitions |

Course records are not public until status is published and owner approval requirements pass. A course can be unpublished without deleting paid learners' history. Deletion is blocked while active learners exist per spec.

### Lesson

| Field | Rule |
|---|---|
| `id`, `course_id` | Stable ID and required course FK |
| `title`, `description` | Safe Markdown; title inline-only formatting |
| `position` | Owner-selected order, unique within course; transactionally reorderable |
| `video_asset_id` | Optional in Phase 1, provider-neutral reference; readiness required before publish |
| `created_at`, `updated_at` | Server timestamps |

### Course Asset / Material

| Field | Rule |
|---|---|
| `id`, `course_id`, `lesson_id` | Stable identity and owning scope |
| `storage_provider`, `provider_object_key` | Server-only provider mapping; never returned as a public URL or accepted as authorization input |
| `kind` | Cover, downloadable material, receipt, or future video metadata; prevent cross-purpose access |
| `download_allowed` | Owner-set material download choice; server enforced |
| `state` | Uploading, ready, failed, deleted; only ready objects can be published/accessed |
| `created_by`, timestamps` | Actor and server timestamps |

Object bytes are held in private storage. Receipts require separate row/storage authorization from course materials, despite a shared provider. Upload initiation and finalization enforce one operator-configured maximum byte size per individual file across pilot course uploads. Do not invent a default; when unset, uploads are unavailable until the operator configures a value. This is an upload guard, not a storage quota or teacher-plan entitlement.

### Pilot Upload Configuration

Keep the pilot setting minimal: one server-controlled `max_upload_bytes` value for a single uploaded file. It applies to each material and video upload, is editable only by the platform operator, and is checked before upload and again during finalization. Do not add per-plan storage quotas or usage tiers to this setting. The configured value is an operational prerequisite and remains unset in this document.

## Phase 2: Video Assets

### Video Asset

| Field | Rule |
|---|---|
| `id`, `lesson_id` | Stable domain identity and lesson relation |
| `provider` | `bunny_stream` for pilot; provider-neutral field to support FR-021 |
| `provider_asset_id` | Private backend mapping; never a standalone authorization token |
| `processing_state` | Uploading, processing, ready, failed, deleted; only ready video can publish/play |
| `duration_seconds`, metadata | Server/provider-confirmed values only |
| timestamps | Server-managed state transition times |

The browser receives a short-lived playback grant after a fresh authorization check. In Phase 2, playback grants are owner-only because the enrollment schema does not exist yet. Phase 3 adds the active-enrollment learner path after its schema and denial tests are in place. Provider asset IDs and API keys are not course identity and are not displayed in API responses.

## Phase 3: Payment and Enrollment

### Payment Request

| Field | Rule |
|---|---|
| `id`, `course_id`, `learner_id` | Stable request; learner derived from auth; no owner self-purchase |
| `status` | Pending, approved, rejected; duplicate-reference flag is auditable |
| `price_amount`, `currency` | Immutable snapshot of course price at request submission |
| `access_duration_snapshot` | Immutable duration snapshot shown at request time |
| `transfer_reference` | Normalized protected reference with uniqueness/collision handling; exact format open |
| `receipt_asset_id` | Private receipt, visible only to learner and operator |
| `reviewed_by`, `reviewed_at`, `rejection_reason` | Server-controlled operator decision and learner-visible reason |
| timestamps | Server timestamps; retries cannot create duplicate pending requests for same learner/course |

### Enrollment

| Field | Rule |
|---|---|
| `id`, `course_id`, `learner_id` | Unique active enrollment per learner/course; concurrent requests are idempotent |
| `source` | Payment or owner-issued code |
| `source_id` | Related approved payment or code grant; no client-selected arbitrary source |
| `status` | Active, expired, cancelled, refunded; transitions checked server-side |
| `starts_at`, `ends_at` | Set by server approval time and immutable access-duration snapshot; null end only for explicit unlimited access |
| `price_paid`, `currency` | Paid amount snapshot; code-granted access has no payment entry and needs explicit representation without fabricating a sale |
| cancellation/refund references | Reason, actor, timestamp and review reference; refund completion only after configured rule/operator decision |
| timestamps | Server-generated; expiry is evaluated using server/database time on every access, not just a scheduled job |

Renewal before expiry starts from the existing end time. Changes to a course offer do not mutate the existing enrollment. Expiry/cancellation preserves learning progress and ledger/payment history. Phase 3 introduces learner access to the authenticated course detail/purchase view and lesson navigation using these enrollment checks; public catalog/search are separate Phase 4 work.

### Enrollment Code (pilot requirement)

Opaque random code issued by course owner, bound to one course, revocable/expiring per a future clarified rule, stored as a non-reversible digest. Redemption takes only the code, derives the learner from auth, and creates an audited code-source enrollment without a payment ledger sale. Lifetime, usage count, rotation, and owner display behavior are not specified and require clarification before final contract.

### Ledger Entry (Append-only)

| Field | Rule |
|---|---|
| `id` | UUID, immutable |
| `entry_type` | Sale, commission, teacher share/payable, refund, payout, or compensating adjustment |
| `course_id`, `teacher_id`, `learner_id` | Nullable contextual references as applicable; identity is never supplied as authorization proof |
| `payment_request_id`, `enrollment_id`, `reverses_entry_id` | Traceable source/reference; corrections point to prior entry |
| `amount`, `currency` | Signed amount/side semantics to be defined in contract; EGP pilot currency |
| `commission_rate_snapshot`, `commission_amount`, `teacher_share` | Immutable at approval; values come from configurable operator/manual phase-3 input, not a literal in code |
| `recorded_at`, `recorded_by` | Server timestamp and actor; actor ID never client asserted |

No application operation may update or delete ledger entries. A balance is derived from entries (or a cache is reconciled to the journal), never treated as the audit source. Phase 3 records approved sale, commission, and teacher-share payable entries. Refund and payout entry types may be reserved, but their posting operations are not enabled in the pilot until refund rules are approved; payout workflow belongs to phase 6. Exact double-entry representation and refund/payout posting rules need finance review; no schema arithmetic is finalized until that review.

### Audit Record

Capture approvals, rejections, publication decisions, receipt decisions, code grants, cancellation, refund review, and payout recording with actor capability/relationship, target, action, timestamp, and safe metadata. Do not store receipt bytes, secrets, full signed URLs, or payment credentials in audit metadata. Retention is open.

## Phase 4: Public Catalog, Search, Progress

### Public Course Projection

Return only `published` courses and approved display fields: title, safe description, cover if public-safe, current price/access duration, and owner display name only if the public policy permits it. Never return private object keys, receipt/payment state, enrollment identifiers, learner names/emails, operator state, or unpublished content. Existing 006 synthetic fixture is disabled/removed from public home and search when this source is integrated.

### Lesson Progress

| Field | Rule |
|---|---|
| `learner_id`, `lesson_id`, `course_id` | Composite uniqueness; learner is authenticated identity and enrollment is rechecked |
| `last_position_seconds` | Nonnegative bounded progress from authorized playback; not proof of completion |
| `completed_at` | Set only by the defined product rule; threshold/meaning requires clarification if used |
| timestamps | Server-generated update times |

Progress is private to the learner and course owner only where required for course delivery/analytics; any owner visibility beyond basic teaching use needs an explicit policy. Retain progress after expiry/cancellation as specified.

## Phase 5 and 6 (Future Only)

- **Practice question**: MCQ prompt/options and hidden correct answer; attachment to a course or lesson; response/feedback storage. Answer secrecy and retry/scoring behavior require a new spec and tests.
- **Course exam link**: relation to existing exam/course/optional lesson with access derived from active enrollment and existing exam state. No migration design or authorization shortcut is approved here.
- **Plan and teacher subscription**: configurable Free/Pro/Ultra catalog, effective-dated values for video-hours allowance/viewing limit/commission, usage counters, subscription status, manual plan payment, and operator activation. Plan storage-size limits are not part of the agreed dimensions. Values, reset windows, downgrade effects, and overage behavior remain open.
- **Payout**: operator-recorded immutable payout entries linked to ledger obligations, with payout request/approval/status if later specified. Schedule, minimum, methods, and legal handling remain open.
