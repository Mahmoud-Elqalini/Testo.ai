# Implementation Plan: Courses, Enrollment, and Teacher Plans

**Branch**: `008-courses` | **Spec**: [spec.md](./spec.md) | **Research**: [research.md](./research.md)

## Summary

Implement five delivery slices with one shared authorization model: Phase 1 registration for all new accounts with private date-of-birth enforcement, consent, terms and teacher approval, private operator capability/`/operator`, plans/configuration, authoring and materials; Phase 2 protected video and watermark; Phase 3a Paymob course/plan checkout, webhook and reconciliation, enrollment/expiry, email outbox/reminders, and authenticated lesson journey; Phase 3b refunds, payouts and MCQ practice; Phase 4 public catalog/search and progress. These phase outcomes match `spec.md`, `tasks.md`, and `contracts/courses-pilot.md`.

Teacher plans are fixed in the first release: Free 0 EGP/month, max 3 paid courses, 20%, and 20 total video hours; Pro 500 EGP/month, max 15 paid courses, 10%, and 100 total video hours; Ultra 1000 EGP/month, max 50 paid courses, 5%, and 500 total video hours. Caps are operator-configurable. The single free-priced course is limited to 5 hours and counts toward the teacher's total plan hours. Plan entity/configuration is Phase 1; one-time monthly purchase is Phase 3a, renewal is manual, and expiry returns the teacher to Free after a 3-day grace period.

## Repository and Research Findings

- Current branch is `008-courses` at baseline `40ace64`; migrations end at 0024. The checkout has no production course/payment/enrollment tables and no pre-existing accounts require backfill.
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
| 1. Eligibility, operator, plans, authoring, materials | DOB-based age/consent; teacher terms/approval/intake; operator capability; per-plan course/hour caps; authoring; presigned material uploads; private originals/drafts and sanitized cover derivative | Registration/consent and privacy tests; RLS; plan caps; CORS/Workers limits; upload-size and cover exposure checks | Legal terms/consent retention; operator provisioning; Phase 1 CORS and Workers limit verification |
| 2. Video and watermark | Bunny direct upload, protected playback, watermark; 5-hour free-course cap contributes to total plan-hour cap | Provider tests; HLS/token expiry; overlay and fullscreen Android/iOS; revocation within 60 seconds | Bunny trial; overlay behavior and actual provider support |
| 3a. Checkout, enrollment, email | TEST-first course and teacher-plan checkout; webhook/reconciliation; enrollment/expiry; calendar-month access; three-day grace; outbox and reminders; authenticated lesson journey | No access from browser return; authentic/idempotent callbacks; outbox idempotency/retry bounds; 60-second revocation | Paymob test account; verified merchant for live; email provider/pricing; legal and tax gates |
| 3b. Refunds, payouts, MCQ | Operator refund decisions; monthly operator-configurable payouts (200 EGP minimum, sales older than 14 days); course MCQ | Refund decision/audit and ledger invariants; payout maturity/minimum; MCQ privacy and authorization | Confirmed Paymob refund/fee terms and legal/finance approval |
| 4. Catalog, search, progress | Public real published catalog/search; learner progress/resume | Only public fields; no fixture leak; progress privacy/authorization | Public-field policy and phases 1–3 contracts |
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
2. **Teacher**: Require recorded terms version/timestamp and operator approval before publishing. The operator performing review must not be the item subject, including their own teacher application or course.
3. **Authorization**: RLS on every new table; privileged operations use narrow grants and pinned `search_path`. Never trust client owner/learner/status/price/payment outcome. For valid TDD red tests, create tables with RLS enabled and no policies, then show intended allow tests fail for authorization before adding policies. Missing-relation failures are invalid.
4. **Course questions**: Separate `course_questions` and `course_answers`; MCQ only. Do not alter existing exam question/answer schemas or migration 0024 cap trigger. Course owner authors; server checks active enrollment, hides correct choice, evaluates server-side. Tests cover RLS and retry behavior.
5. **Expiry and access**: Scheduled job changes state to expired; every access check also compares server time. Unique current-enrollment rule excludes expired rows. Access duration uses calendar months. New immutable renewal row starts at prior end for early renewal, otherwise at confirmed payment. Revoke access within 60 seconds. An already-started exam attempt may finish after course expiry.
6. **Paymob**: TEST account first. Server creates order/intention and redirects to checkout. Authentic Paymob webhook is the only paid state source; process idempotently and reconcile missed/out-of-order events. Browser return never grants access. Keep credentials server-only and types behind a narrow adapter. Live gated on merchant verification.
7. **Ledger**: Integer piasters, half-up fee/commission, teacher share as remainder. Every journal event balances to zero across account entries; no sale batch is compared to captured price. Each entry has an account dimension: payment clearing, platform revenue, teacher payable, or gateway fee expense. A sale journal debits payment clearing for the captured price, credits teacher payable for the teacher share, and credits platform revenue for the commission plus the fee amount; a separate fee-settlement event debits gateway fee expense and credits payment clearing for the actual gateway fee. Net platform revenue then equals the commission. Teacher payable due is the negative of the signed sum of that teacher's payable-account entries. The withdrawable amount includes only sale credits whose 14-day refund window has closed, less linked refund/fee adjustments and payouts; immature sale credits are excluded. SC-005 is checked by deriving the displayed balance from payable-account entries and reconciling each journal to zero; SC-015 is checked by enforcing the 14-day eligibility timestamp and balanced sale/refund events. Refund and fee-allocation examples are specified consistently in `research.md`, `data-model.md`, and the contract. Refund request is a distinct record; an operator distinct from the item subject adjudicates. Teacher payouts are manually recorded monthly in Phase 3b, only for sales older than 14 days, with a configurable 200 EGP minimum and schedule.
8. **Age and privacy**: Apply age rules to all new registrations using private date of birth; server/RLS-only access and never expose DOB. Under-15 registration uses a guardian-controlled email, guardian link, and consent; the child signs in with that email. Ages 15–17 may consent and pay themselves or through a guardian. Consent/audit evidence stores only who, terms version, and timestamp and is kept while the account exists; legal review sets final retention. No secrets or signed URLs in client/audit metadata.
9. **Uploads, plans, and covers**: Course materials use presigned R2 upload and videos use Bunny direct upload. Enforce operator-configurable 50 MB and 2 GB defaults respectively; Phase 1 verifies CORS and Workers limits. Enforce operator-configurable 20/100/500 total video-hour caps by Free/Pro/Ultra; the single free-priced course's maximum 5 hours counts toward the cap. At publish, generate a sanitized public cover derivative while originals and drafts remain private. Markdown links and images are disallowed.
10. **Refunds and payouts**: In the 14-day refund window, the operator decides and may deny for heavy use or repeated requests; no usage-based eligibility rule applies in Phase 3b. After Phase 4 progress logging, a usage-based rule may be researched. Payouts are monthly, operator-configurable, require sales older than 14 days, and have an operator-configurable 200 EGP minimum. Keep fee schedule/split and legal/tax gates open.
11. **Email delivery (Principle V)**: Phase 3a uses a persisted outbox with an idempotency key, status, bounded retries, localized AR/EN templates, and a narrow HTTP API provider adapter. Use it for plan reminders (7 and 1 days), teacher approval/rejection, and refund decisions. Provider and pricing verification remain open; no provider is chosen here.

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
