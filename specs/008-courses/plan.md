# Implementation Plan: Courses, Enrollment, and Teacher Plans

**Branch**: `008-courses` | **Spec**: [spec.md](./spec.md) | **Research**: [research.md](./research.md)

## Summary

Implement five delivery slices with one shared authorization model: Phase 1 registration for all new accounts with private date-of-birth enforcement, consent, placeholder teacher terms and approval, private operator capability/`/operator`, plans/configuration, authoring and materials; Phase 2 protected video and watermark; Phase 3a Paymob course/plan checkout, webhook and reconciliation, enrollment/expiry, email outbox/reminders, and authenticated lesson journey; Phase 3b refunds, payouts and MCQ practice; Phase 4 public catalog/search and progress. These phase outcomes match `spec.md`, `tasks.md`, and `contracts/courses-pilot.md`.

Teacher plans are fixed in the first release: Free 0 EGP/month, max 3 paid courses, 20%, and 20 total video hours; Pro 500 EGP/month, max 15 paid courses, 10%, and 100 total video hours; Ultra 1000 EGP/month, max 50 paid courses, 5%, and 500 total video hours. Caps are operator-configurable. The single free-priced course is limited to 5 hours and counts toward the teacher's total plan hours. Plan entity/configuration is Phase 1; video-hour caps are stored on Plan and are operator-configurable; one-time monthly purchase is Phase 3a, renewal is manual, and expiry returns the teacher to Free after a 3-day grace period.

## Repository and Research Findings

- Current branch is `008-courses` at baseline `9ce364c`; migrations end at 0024. The checkout has no production course/payment/enrollment tables and no pre-existing accounts require backfill.
- Unified identity is established; do not add profile roles. Existing exam questions require `exam_id`; exam answers are attempt-bound and migration 0024 caps by exam. Course MCQ uses separate tables and does not alter those artifacts.
- Cloudflare runtime includes text bindings, ASSETS, and IMAGES, but no R2 binding. Course materials use presigned direct-to-R2; videos use Bunny direct upload. Phase 1 must verify CORS and Workers limits. Operator-configurable defaults are 50 MB per material and 2 GB per video.
- Paymob official docs describe intention creation, Unified Checkout, HMAC callbacks, transaction inquiry, refunds, and subscription plans. Their details and exact citations are in `research.md`. Merchant eligibility, final fees, fee-split confirmation, tax/legal approval, and Marketplace/Send remain unverified/open.
- The repository has no email-sending code. Phase 3a adds a small persistent outbox with idempotency, delivery status, bounded retries, localized templates, and a narrow HTTP API adapter. Provider selection and pricing verification remain open.
- Bunny Stream is the planned video provider; the phase 2 trial must test the overlay/HLS capabilities and Android/iOS fullscreen. The overlay is a deterrent, not prevention.

## Technical Context

**Dependencies**: Next.js App Router, React, Supabase Auth/PostgreSQL, Paymob, Bunny Stream, Cloudflare Workers, and proposed R2.

**Storage**: PostgreSQL for relationships, private date of birth, payments, plans, configuration, email outbox, course questions, and append-only ledger. Materials use private R2 with presigned direct uploads; videos use Bunny direct upload.

**Testing**: SQL authorization/invariant probes, Vitest service/component tests, local Supabase integration, Paymob test-account callback/reconciliation tests, provider contract tests, and bilingual responsive visual review.

**Target Platform**: Responsive web app; protected video playback on supported desktop/mobile browsers.

**Performance Goals**: Preserve p95 video start under 3 seconds on a typical Egypt connection. The 1,000-viewer target in SC-007 is unconfirmed and is not a promise until validated. Track actual Bunny delivery/storage, R2 use, and Paymob costs before changing limits.

**Constraints**: ages/consent, teacher age and approval, terms acceptance, no client grants, operator capability table, server-time expiry, private media, Paymob verified webhook only, integer-piaster money, English/Arabic and responsive/theme behavior.

## Phase Boundaries

| Phase | Deployable outcome | Check | Blockers |
|---|---|---|---|
| 1. Eligibility, operator, plans, authoring, materials | DOB-based age/consent; placeholder teacher terms/approval/intake; in-product approval/rejection status; operator capability; per-plan course/hour caps stored on Plan; authoring; presigned material uploads; private originals/drafts and sanitized cover derivative | Registration/consent and privacy tests; RLS; plan caps; CORS/Workers limits; upload-size and cover exposure checks | Operator provisioning; Phase 1 CORS and Workers limit verification. Legal terms text and post-account consent retention gate live launch only. |
| 2. Video and watermark | Bunny direct upload, protected playback, watermark; deny sessions at ready-hour cap; operator-configurable maximum 3 concurrent uploads/processing; serialize cap checks at processing completion; delete over-cap Bunny assets and retry failed deletion; 5-hour free-course cap contributes to Plan cap | Provider tests; upload-session denial/concurrency; serialized ready/non-deleted duration aggregation including unpublished courses; over-cap deletion/retry and publish-readiness denial; HLS/token expiry; overlay/fullscreen Android/iOS; revocation within 60 seconds | Bunny trial; overlay behavior and actual provider support |
| 3a. Checkout, enrollment, email | TEST-first course and teacher-plan checkout; beneficiary-bound webhook enrollment; partial unique active enrollment with scheduled renewal; expiry; calendar-month access; teacher-plan grace; owner cancellation; zero-price enrollment; unpublished-course access/renewal; outbox and reminders; authenticated lesson journey | Buyer/beneficiary authorization; unpublished active learner/new buyer/prior-learner renewal cases; no access from browser return; authentic/idempotent callbacks; scheduled activation/expiry plus access-time checks; sale journal TDD; outbox idempotency/retry bounds; 60-second revocation | Paymob test account; verified merchant and legal/tax approval for live; email provider/pricing |
| 3b. Refunds, payouts, MCQ | Operator refund decisions; monthly operator-configurable payouts (200 EGP minimum, sales older than 14 days); course MCQ | Refund decision/audit and ledger invariants; payout maturity/minimum; MCQ privacy and authorization | Confirmed Paymob refund/fee terms and legal/finance approval |
| 4. Catalog, search, progress | Public real published catalog/search; learner progress/resume | Only public fields; no fixture leak; progress privacy/authorization | Public-field policy and phases 1–3b contracts |
| 5. Course-linked exams (future only) | Existing started exam attempt may finish after course expiry; course/exam link remains future scope | Existing exam permissions, timing, session, answer-key and grading rules remain intact | New approved spec and authorization design |

Automatic recurring plan billing is future work outside these phases.

## Operational Accounts, Configuration, and Cost

Pricing checked 2026-12-01 on official vendor pages; recheck before account purchase. Costs exclude tax, currency conversion, and actual volume.

| Phase | Account/action | Server-only configuration | Cost basis |
|---|---|---|---|
| 1 | Existing Supabase project; configure private R2 bucket and verify CORS/Workers constraints before uploads. | Presigned R2 flow; 50 MB material and 2 GB video limits, operator-configurable. | R2 rates as above; verify current rates before account setup. |
| 2 | Create Bunny account/library and begin its 14-day no-card trial only at Phase 2. | Bunny direct-upload credentials and playback secrets are server-only. | Bunny rates as above; verify current rates before account setup. |
| 3a | Configure a Paymob TEST account; complete merchant verification before live use; select email API provider after pricing check. | Paymob/email credentials are server-only. | Paymob and email provider fees/onboarding require written verification. |
| 3b | Enable refund and payout processing only after review gates. | Operator-configurable monthly payout minimum and schedule; refund/fee terms follow verified account contract. | Refund and payout costs/settlement remain subject to confirmed terms. |
| 4 | Review real storage, delivery, and callback-reconciliation costs before public rollout. | Existing server-only provider settings. | Variable-use billing; no fixed monthly total without pilot volume. |

Sources: [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/), [Bunny Stream pricing](https://bunny.net/pricing/stream/), [Bunny CDN pricing](https://bunny.net/pricing/). Do not treat these vendor rates as a Manjam quote.

## Security and Trust Design

1. **Operator**: Project owner performs one-time service-role SQL insert into a private capability table. No profile role, client write, UI/API grant, or self-promotion. `/operator` and every action check server-side. Operator can manage teacher approval/intake, first course, refund decisions, monthly payouts, plans/configuration, per-plan video-hour caps, and upload sizes. An operator cannot review or adjudicate their own application/course/refund/payout, including when also a teacher, buyer, or payee.
2. **Teacher**: Phase 1 development uses a placeholder terms-version string and records version/timestamp plus operator approval before publishing. Legal terms text gates live launch only. The operator performing review must not be the item subject, including their own teacher application or course.
3. **Authorization**: RLS on every new table; privileged operations use narrow grants and pinned `search_path`. Never trust client owner/learner/status/price/payment outcome. Course status is constrained to draft, in_review, published, unpublished, taken_down; unpublished removes catalog/search and blocks new buyers while active learners keep access and existing learners may renew; only takedown stops existing access. Takedown metadata and soft deletion are recorded. Hard deletion is prohibited after enrollment or free-course counting applies; a soft-deleted free course continues counting. For valid TDD red tests, create tables with RLS enabled and no policies, then show intended allow tests fail for authorization before adding policies. Missing-relation failures are invalid.
4. **Course questions**: Separate `course_questions` and `course_answers`; MCQ only. Do not alter existing exam question/answer schemas or migration 0024 cap trigger. Course owner authors; server checks active enrollment, hides correct choice, evaluates server-side. Tests cover RLS and retry behavior.
5. **Expiry and access**: A partial unique index on `(course_id, learner_user_id)` where status is active prevents duplicate active enrollments; scheduled renewal rows are excluded until activated. The expiry job or an access-time check first expires elapsed rows, then activates scheduled rows when `starts_at <= now()`; every access check compares server time. Renewal inserts a new immutable row and begins at the prior end when early. Access duration uses calendar months. Learners have no grace period. Teacher-plan early renewals start at the current `ends_at` and a per-teacher no-overlap constraint applies; the 3-day grace applies only to teacher plan periods. Revoke access within 60 seconds. An already-started exam attempt may finish after course expiry.
6. **Paymob**: TEST account first. For a course purchase, server stores the beneficiary learner. Under 15, only the linked guardian may be buyer; ages 15–17 allow the learner or linked guardian; otherwise the learner must be buyer. The verified webhook enrolls the beneficiary, not necessarily the buyer. Under-15 login uses a unique guardian-controlled plus-address alias and activates only after the guardian clicks its verification link. If unverified, show localized AR/EN inbox guidance and suggest a plus-address-supporting provider such as Gmail; do not detect provider support. Under-15 watermark uses guardian primary account email resolved through guardian link. Username-based child login is future work only if guardians report problems. Server creates order/intention and redirects to checkout. Authentic Paymob webhook is the only paid state source; process idempotently and reconcile missed/out-of-order events. Browser return never grants access. Keep credentials server-only and types behind a narrow adapter. Live gated on merchant verification.
7. **Ledger**: Integer piasters, half-up fee/commission, teacher share as remainder. Every event balances to zero; no sale batch is compared to captured price. `payment_clearing` is the platform cash/settlement control asset: a debit means money owed to or held for the platform. `platform_cash` records received funds. Account dimensions also include platform revenue, teacher payable, gateway fee expense, platform funding, and platform expense. Journal types include sale, fee settlement, gateway payout received, refund, refund-fee allocation, payout, platform top-up, and `teacher_debit_write_off`. The 500 EGP sale, gateway settlement, payout receipt, in-window refund, non-returned fee allocation, top-up, and write-off examples in `research.md`, `data-model.md`, and the contract each balance independently. Teacher payable due is the negative of the signed sum of teacher-payable entries; a debit carries forward against future earnings. If a teacher leaves or becomes inactive with no future earnings, an operator-triggered configured write-off transfers the debit to platform expense; the platform never requests repayment. SC-005 derives the displayed balance from payable entries; SC-015 checks maturity and balanced refund journals.
8. **Age and privacy**: Apply age rules to all new registrations using private date of birth; server/RLS-only access and never expose DOB. Under-15 registration uses a unique guardian-controlled plus-address alias, guardian link, and consent; activate only after the guardian clicks the verification link sent to that alias. If unverified, show localized AR/EN inbox guidance and suggest a provider that supports plus-addressing, such as Gmail; do not detect provider support. Watermark with guardian primary account email resolved through the guardian link. Ages 15–17 may consent and pay themselves or through a guardian. Username-based child login is future work only if guardians report problems. Consent/audit evidence stores only who, terms version, and timestamp and is kept while the account exists; legal review sets final retention. No secrets or signed URLs in client/audit metadata.
9. **Uploads, plans, and covers**: At video upload-session creation, deny if ready, non-deleted teacher video hours already meet Plan cap or the operator-configured number (default 3) of that teacher's videos are uploading/processing. Serialize the per-teacher cap check when trusted provider processing confirms duration. Only ready, non-deleted videos count, including unpublished courses and the free-priced course. An over-cap asset is `rejected_over_limit`, produces a localized owner message, prevents lesson publish readiness, and is deleted from Bunny immediately; reconciliation retries failed deletion. Course materials use presigned R2 upload and videos use Bunny direct upload. Enforce operator-configurable 50 MB and 2 GB defaults respectively; Phase 1 verifies CORS and Workers limits. Enforce operator-configurable 20/100/500 total video-hour caps by Free/Pro/Ultra; the single free-priced course's maximum 5 hours counts toward the cap. At publish, generate a sanitized public cover derivative while originals and drafts remain private. Markdown links and images are disallowed.
10. **Refunds and payouts**: In the 14-day refund window, the operator decides and may deny for heavy use or repeated requests; no usage-based eligibility rule applies in Phase 3b. After Phase 4 progress logging, a usage-based rule may be researched. Payouts are monthly, operator-configurable, require sales older than 14 days, and have an operator-configurable 200 EGP minimum. Keep fee schedule/split and legal/tax gates open.
11. **Email delivery (Principle V)**: In Phase 1, teacher approval/rejection is visible in product status. Email versions of those notices start in Phase 3a; Phase 3a uses a persisted outbox with an idempotency key, status, bounded retries, localized AR/EN templates, and a narrow HTTP API provider adapter. Use it for plan reminders (7 and 1 days), teacher approval/rejection, and refund decisions. Provider and pricing verification remain open; no provider is chosen here.

## Constitution Check

- **I** PASS: server controls identity, checkout confirmation, authorization, and expiry.
- **II** PASS: MCQ keys remain server-only before submission.
- **III** PASS: course enrollment does not grant exam access.
- **IV** PASS: transactions, uniqueness, idempotency, webhook reconciliation and append-only ledger preserve consistency.
- **V** PASS by design: Phase 3a's outbox persists notification identity, recipient, event, status and timestamp; uses idempotent send decisions and bounded retries; scheduled reminders are deduplicated. Email provider and pricing remain open and block production email delivery.
- **VI** PASS: operator-configurable per-plan total video-hour caps and actual provider/gateway/email costs are tracked. Validate concurrency target before promising it.
- **VII** PASS: scope uses five delivery slices, MCQ-only, one Paymob adapter, manual renewal/payout, no generic framework. Essay grading and automatic billing are future work.
- **VIII** REQUIRED: logic/security tests precede implementation. RLS tests use existing schema with no policies or fixtures, not missing relations. UI gets visual review per repository policy.
- **IX** REQUIRED: Arabic/English, RTL/LTR, light/dark and shared providers.
- **X** PASS: course practice is MCQ-only; no essay grading. Existing exam grading remains unchanged.
- **XI** PASS: maintainability/design review below.
- **XII** PASS: no fixed roles; operator is a server-checked private capability table, owner-provisioned once by SQL.
- **XIII** REQUIRED: private storage, RLS, short-lived signed access after server-side checks.

## Maintainability and Design Review (Principle XI)

- **Responsibilities/SOLID**: Keep age/consent, authoring, enrollment/payment, ledger, notification outbox, question practice, media, and operator administration in focused operations. Routes handle presentation; server/database operations own authorization. Guardian/learner status stays relational. Plan and limits configuration is explicit data rather than a generalized quota service.
- **Dependency direction**: UI/server routes call validated services. Services depend on database and narrow provider adapters. Paymob/Bunny SDK types do not define domain rules. Database enforces ownership, operator capability, enrollment state, and ledger transactions.
- **Patterns and simpler alternatives**: Narrow Paymob, Bunny, R2, and HTTP email adapters isolate provider-specific operations required by test/live payment, direct media upload, and notification delivery. A small outbox is justified by Constitution V's persisted status, idempotency, and bounded-retry requirements; direct email sends from UI requests would not provide those guarantees. A separate course MCQ schema is justified because exam tables require `exam_id` and have attempt-coupled answers/cap trigger. A private operator capability table is required by policy; profile role is disallowed. Append-only ledger and transactional writes meet audit/idempotency needs; mutable balance alone does not. Avoid generic provider plugins, repositories, and quota frameworks.
- **Design draft**: Exact table columns/indexes and state machine transitions in `data-model.md` are Draft - needs review. User-facing requirements remain in `spec.md` without implementation prescriptions.

## Project Structure (planned)

```text
src/app/operator/                         # separate server-authorized console
src/app/dashboard/teaching/courses/       # owner authoring
src/app/dashboard/learning/courses/       # enrolled course/lesson journey
src/app/courses/                          # Phase 4 public catalog/search
src/lib/services/course-*                 # focused course/enrollment/ledger services
src/lib/services/payment-provider/         # narrow Paymob adapter
src/lib/services/video-provider/           # Bunny adapter
supabase/migrations/                       # additive course schema
supabase/tests/008-courses/                # RLS and transaction coverage
```

Paths are planning targets; reconcile with current conventions before implementation.

## Open Questions and Phase Blockers

Resolved decisions are recorded in `spec.md`. Remaining legal, Paymob, tax, payout-provider and email-provider questions and their blockers are listed there; this plan does not resolve them.
