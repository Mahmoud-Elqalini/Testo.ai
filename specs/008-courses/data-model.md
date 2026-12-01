# Data Model: Courses, Enrollment, and Teacher Plans

This draft covers Phases 1–4 as defined in `spec.md`. Shapes and state transitions below are **Draft - needs review**. Course practice is MCQ-only and uses separate tables from exams.

## Existing Entities Reused

### Account/Profile (`auth.users`, `public.profiles`)

Identity remains authenticated user ID. No learner, teacher, guardian, or operator profile role is added. Ownership and enrollment are relationships; operator is a private capability.

### Group (`public.groups`)

Optional course link is allowed only when the group and course share an owner. It grants no course access.

## Phase 1: Eligibility, Operator, Plans, Authoring

### Guardian, learner, and consent

Draft entities: `guardian_learner_links` (guardian ID, learner ID, relationship, state, created timestamp) and `consent_records` (learner, consenting account, optional guardian link, terms version, accepted timestamp). Teacher terms acceptance stores teacher ID, terms version, and timestamp. Under-15 watermark resolves to guardian email. No fixed account roles are introduced. Whether to store date of birth or age band remains open; recommended age band minimizes retained data. Legal evidence/retention is open.

### Operator capability

Private operator-capability table keyed by user ID. The project owner provisions the first record once by service-role SQL. No client grants or reads, UI/API promotion, or profile role. The `/operator` route and every privileged action check server-side. Capabilities cover teacher approval, first-course review, refund adjudication/recording, payout recording, plans/configuration, free-course limits, and upload-size settings. A reviewer cannot review their own application, course, refund, or payout.

### Plans and configuration

Phase 1 records: Free 0 EGP/month, 3 paid courses, 20%; Pro 500 EGP/month, 15, 10%; Ultra 1000 EGP/month, 50, 5%. Teachers default to Free. The one free-priced course (maximum 5 hours) is outside the paid-course count. No per-plan video-hour caps. Operator configuration stores plan values, gateway fee rate and fixed fee, material/video upload-size limits, free-course count/duration, and one platform-wide per-teacher video safety limit. The safety-limit default is open. Sale configuration is snapshotted per transaction.

### Teacher approval

Store teacher ID, status, request/review timestamps, reviewer capability, rejection reason, and audit history. Approval is operator-controlled; teacher has accepted the recorded terms version before publishing. No teacher can review their own application.

### Course

| Field | Rule |
|---|---|
| `id`, `owner_id` | UUID and authenticated owner; immutable owner |
| `linked_group_id` | Nullable same-owner group relationship; no access grant |
| title, description | Safe Markdown; Markdown link/image policy is open |
| `cover_asset_id` | Cover visibility policy open; private by default, public derivative only if approved |
| `price_piasters`, `currency` | Nonnegative integer; EGP; offer changes do not change existing sales |
| access duration | Finite or explicit unlimited; unit/calendar arithmetic remains open |
| status | Draft, in review, published, unpublished/taken down; server transitions |

At most one free-priced course per teacher. Editing a course price to zero counts toward the cap. Deleted courses continue to count by recommended default. Deletion is blocked while active enrollments exist; operator takedown is separate and can stop even unlimited access after refund review.

### Lesson and assets

Lesson stores course, title, description, position, timestamps, and optional provider-neutral video reference. Course asset kind is cover or material. Material/video uploads have separate configurable max sizes. Cloudflare Workers R2 binding vs presigned direct-to-R2, CORS, request limits, and size values remain open; no upload path is treated as verified. Only ready assets can be published/served.

## Phase 2: Video

Video metadata stores lesson ID, provider-neutral provider and asset IDs (backend only), processing state, provider-confirmed duration seconds, and timestamps. Publish readiness requires ready video. Phase 2 playback is owner-only; learner access begins Phase 3. Viewer identity comes from server: learner email, or guardian email under 15. Overlay is a deterrent and not prevention. Verify Bunny/HLS behavior and Android/iOS fullscreen in Phase 2.

## Phase 3: Paymob, Enrollment, Refunds, Practice, Payouts

### Payment order

Store purchase intent ID, user/course or plan target, amount/currency and duration snapshot, Paymob order and transaction IDs, state (`pending`, `paid`, `failed`, `expired`, `refunded`), created/expiry/confirmation times, and immutable plan/fee snapshots. Webhook authenticity is verified using Paymob's documented method. Callback processing is idempotent for late, duplicate, and out-of-order events. Reconciliation checks gateway status. Browser return never grants access. Credentials remain server-only; Paymob types stay behind a narrow adapter.

### Enrollment

Paid enrollment references confirmed Paymob transaction/order; a zero-priced course creates an enrollment without payment or sale. Period rows are immutable. A pre-expiry renewal creates a new row starting at the old end; post-expiry renewal starts at confirmation. A scheduled job flips expired status, and every access check independently compares server time. A unique active-period constraint excludes expired rows. Active finite access requires `starts_at <= now < ends_at`; unlimited uses explicit null end. Course deletion is blocked while active enrollments exist; retained history is preserved separately. Operator takedown stops finite and unlimited access and routes refunds for review. Teacher suspension blocks new publishing/sales; enrolled access continues unless an operator takes the course down.

### Refund request

Store payment/sale ID, learner, request time, reason/evidence references, status, distinct operator reviewer, decision time/reason, Paymob refund transaction, and ledger postings. No teacher can adjudicate their own course refund. Refund window is 14 days. Whether eligibility should rely on progress/download logging moved into Phase 3 or be simplified remains open; do not invent missing logs. Paymob refund completion is reflected from authenticated callback/reconciliation.

### Course questions and answers

Use `course_questions` and `course_answers`, separate from `questions` and exam answers. Existing `questions.exam_id NOT NULL`, attempt-bound answers, and migration 0024 exam-scoped cap trigger remain unchanged. Questions are MCQ only; course owner authors. The learner projection excludes the correct choice. Server checks active enrollment before listing or accepting an answer and evaluates the answer before returning feedback. Persist one response per learner/question; retries of the same submission are idempotent. RLS tests prove owner authoring and learner access/denials. Essay/short-answer is future work.

### Ledger

Store signed integer piasters. Positive is platform credit; negative is platform debit; sale postings balance to zero. Snapshot plan commission, gateway rate/fixed fee, gateway fee, net, commission, and teacher share. `net = price - fee`; `commission = plan_rate × net`; `teacher_share = net - commission`. Fee and commission round half-up to piaster; teacher share is remainder. Teacher sale earnings become payable only after the 14-day refund window. Illustrative fee schedule 2.75% + 3 EGP plus 14% VAT on fee is not contractual.

Refund reverses sale. Paymob fee loss split: platform bears plan rate × fee (half-up); teacher bears remainder, deducted from next payable and carried as negative if necessary. Refund after payout creates negative next-payable adjustment. Refunds go through Paymob and are ledgered; payouts are recorded manually by operator. No application update/delete on ledger entries. Fee schedule, exact provider settlements, and whether teacher bears entire fee remain open pending contract/finance.

## Phase 4: Catalog and Progress

Public projection returns only published/approved fields and no private IDs, payment, learner, or operator data. Cover image policy remains open. Lesson progress stores learner, lesson, bounded seconds, and timestamps, is private, and never grants exam access. Course/lesson resume is Phase 4.

## Phase 5 (Future Only)

Course-exam linking remains future scope and must preserve existing exam authorization. Automatic plan renewal is research-only; no subscription schema is planned now.

## Draft - needs review

Table shapes, exact indexes/foreign keys, status transitions, HMAC event-to-domain mapping, renewal row policy, zero-price enrollment transaction, and ledger balancing entries are draft technical design. Review before implementation.

## Open Questions

See the complete numbered list in `spec.md`: age rule scope, payer at 15–17, age storage, teacher legal terms, merchant eligibility, Marketplace/Send, refund evidence choice, fee split, downgrade/expiry behavior, grace period, platform safety default, future recurring billing/wallet support, upload binding and sizes, revocation bound, cover policy, Markdown link/image policy, and contractual fee confirmation.
