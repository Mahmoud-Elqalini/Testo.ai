# Implementation Plan: Courses, Enrollment, and Teacher Plans

**Branch**: `008-courses` | **Spec**: [spec.md](./spec.md) | **Research**: [research.md](./research.md)

## Summary

Implement four phases with one shared authorization model: Phase 1 age/guardian registration, terms and teacher approval, private operator capability/`/operator`, plans/configuration, authoring/materials/free-course cap; Phase 2 protected video and watermark; Phase 3 Paymob course/plan checkout, webhook and reconciliation, enrollment, MCQ practice, refund and payout ledger, authenticated lesson journey; Phase 4 public catalog/search and progress. These phase outcomes match `spec.md`, `tasks.md`, and `contracts/courses-pilot.md`.

Teacher plans are fixed in the first release: Free 0 EGP/month, max 3 paid courses, 20%; Pro 500 EGP/month, max 15, 10%; Ultra 1000 EGP/month, max 50, 5%. One free-priced course up to 5 hours is separate. No per-plan video-hour caps. A single platform-wide per-teacher video safety limit is configurable; its default is open. Plan entity/configuration is Phase 1; purchase is Phase 3, one-time for one month, manual renewal. Expiry returns the teacher to Free.

## Repository and Research Findings

- Current branch is `008-courses` at baseline `40ace64`; migrations end at 0024. The checkout has no production course/payment/enrollment tables and no pre-existing accounts require backfill.
- Unified identity is established; do not add profile roles. Existing exam questions require `exam_id`; exam answers are attempt-bound and migration 0024 caps by exam. Course MCQ uses separate tables and does not alter those artifacts.
- Cloudflare runtime includes text bindings, ASSETS, and IMAGES, but no R2 binding. R2 binding vs presigned direct upload, CORS, request limits, separate material/video sizes remain open.
- Paymob official docs describe intention creation, Unified Checkout, HMAC callbacks, transaction inquiry, refunds, and subscription plans. Their details and exact citations are in `research.md`. Merchant eligibility, final fees, wallet recurring support, and Marketplace/Send remain unverified/open.
- Bunny Stream is the planned video provider; the phase 2 trial must test the overlay/HLS capabilities and Android/iOS fullscreen. The overlay is a deterrent, not prevention.

## Technical Context

**Dependencies**: Next.js App Router, React, Supabase Auth/PostgreSQL, Paymob, Bunny Stream, Cloudflare Workers, and proposed R2.

**Storage**: PostgreSQL for relationships, payments, plans, configuration, course questions, and append-only ledger. Material upload architecture is open. Bunny holds video assets.

**Testing**: SQL authorization/invariant probes, Vitest service/component tests, local Supabase integration, Paymob test-account callback/reconciliation tests, provider contract tests, and bilingual responsive visual review.

**Target Platform**: Responsive web app; protected video playback on supported desktop/mobile browsers.

**Performance Goals**: Preserve p95 video start under 3 seconds on a typical Egypt connection. The 1,000-viewer target in SC-007 is unconfirmed and is not a promise until validated. Track actual Bunny delivery/storage, R2 use, and Paymob costs before changing limits.

**Constraints**: ages/consent, teacher age and approval, terms acceptance, no client grants, operator capability table, server-time expiry, private media, Paymob verified webhook only, integer-piaster money, English/Arabic and responsive/theme behavior.

## Phase Boundaries

| Phase | Deployable outcome | Check | Blockers |
|---|---|---|---|
| 1. Eligibility, operator, plans, authoring, materials | Age/guardian records; teacher terms/approval; owner-provisioned operator capability and `/operator`; plan/configuration; authoring; free-course count; private materials | Registration/consent, self-review denies, RLS allow/deny, plan values and owner flows pass | Age policy/terms/legal; operator provisioning; R2 architecture and configured sizes; cover and Markdown policies |
| 2. Video and watermark | Owner upload/playback, readiness, server-returned deterrent overlay, free-course duration cap | Provider tests; HLS/token expiry; overlay and fullscreen Android/iOS; revoke bound measured | Bunny trial; video upload method/size; overlay support; acceptable revocation bound |
| 3. Paymob payments, access, MCQ, refunds, payouts | TEST-first course and teacher-plan checkout; live only after merchant verification; webhook/reconciliation; enrollment/expiry; course MCQ; refund and manual payout ledger; authenticated purchase and lesson navigation | No access from browser return; authentic/idempotent callbacks; no duplicate enrollment/postings; authorization and ledger tests | Paymob test account; verified merchant for live; legal/finance; fee schedule/split; refund eligibility source; plan config; email delivery decision/pipeline for reminder delivery |
| 4. Catalog, search, progress | Public real published catalog/search; learner progress/resume | Only public fields; no fixture leak; progress privacy/authorization | Public-field policy and phases 1–3 contracts |
| 5. Course-linked exams (future only) | Future approved course/exam link | Existing exam permissions, timing, session, answer-key and grading rules remain intact | New approved spec and authorization design |

Automatic recurring plan billing is future work outside these phases.

## Operational Accounts, Configuration, and Cost

Pricing checked 2026-12-01 on official vendor pages; recheck before account purchase. Costs exclude tax, currency conversion, and actual volume.

| Phase | Account/action | Server-only configuration | Cost basis |
|---|---|---|---|
| 1 | Existing Supabase project; select and configure a private R2 bucket before material uploads. | R2 binding or presigned upload approach and separate material/video sizes remain open. | R2 Standard includes monthly 10 GB-month, 1 million Class A, and 10 million Class B operations; overage $0.015/GB-month, $4.50/million Class A, $0.36/million Class B; egress free. |
| 2 | Create Bunny account/library and begin its 14-day no-card trial only at Phase 2. | Bunny library/API/token secrets are server-only; public playback hostname only if needed. | Bunny Stream lists encoding/player/security features included, storage from $0.01/GB, CDN from $0.005/GB volume or $0.06/GB standard Middle East/Africa, and $1 monthly minimum. Actual use depends on stored and delivered GB. |
| 3 | Configure a Paymob TEST account; complete merchant verification before any live account/payment use. | Paymob API and HMAC secrets server-only. | Merchant pricing, settlement timing, and onboarding eligibility are unverified until confirmed in account contract. |
| 4 | Review real storage, delivery, and callback-reconciliation costs before public rollout. | Existing server-only provider settings. | Variable-use billing; no fixed monthly total without pilot volume. |

Sources: [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/), [Bunny Stream pricing](https://bunny.net/pricing/stream/), [Bunny CDN pricing](https://bunny.net/pricing/). Do not treat these vendor rates as a Manjam quote.

## Security and Trust Design

1. **Operator**: Project owner performs one-time service-role SQL insert into a private capability table. No profile role, client write, UI/API grant, or self-promotion. `/operator` and every action check server-side. Operator can manage teacher approval, first course, refund adjudication/recording, payout, plans/configuration, free-course limit, and upload sizes. An operator cannot review or adjudicate their own application/course/refund/payout, including when also a teacher, buyer, or payee.
2. **Teacher**: Require recorded terms version/timestamp and operator approval before publishing. The operator performing review must not be the item subject, including their own teacher application or course.
3. **Authorization**: RLS on every new table; privileged operations use narrow grants and pinned `search_path`. Never trust client owner/learner/status/price/payment outcome. For valid TDD red tests, create tables with RLS enabled and no policies, then show intended allow tests fail for authorization before adding policies. Missing-relation failures are invalid.
4. **Course questions**: Separate `course_questions` and `course_answers`; MCQ only. Do not alter existing exam question/answer schemas or migration 0024 cap trigger. Course owner authors; server checks active enrollment, hides correct choice, evaluates server-side. Tests cover RLS and retry behavior.
5. **Expiry and access**: Scheduled job changes state to expired; every access check also compares server time. Unique current-enrollment rule excludes expired rows. New immutable renewal row starts at prior end for early renewal, otherwise at confirmed payment. Recommended revocation target 60 seconds, subject to evidence.
6. **Paymob**: TEST account first. Server creates order/intention and redirects to checkout. Authentic Paymob webhook is the only paid state source; process idempotently and reconcile missed/out-of-order events. Browser return never grants access. Keep credentials server-only and types behind a narrow adapter. Live gated on merchant verification.
7. **Ledger**: Integer piasters, half-up fee/commission, teacher share as remainder. Every journal event balances to zero across account entries; no sale batch is compared to captured price. Each entry has an account dimension: payment clearing, platform revenue, teacher payable, or gateway fee expense. A sale journal debits payment clearing for the captured price, credits teacher payable for the teacher share, and credits platform revenue for the commission plus the fee amount; a separate fee-settlement event debits gateway fee expense and credits payment clearing for the actual gateway fee. Net platform revenue then equals the commission. Teacher payable due is the negative of the signed sum of that teacher's payable-account entries. The withdrawable amount includes only sale credits whose 14-day refund window has closed, less linked refund/fee adjustments and payouts; immature sale credits are excluded. SC-005 is checked by deriving the displayed balance from payable-account entries and reconciling each journal to zero; SC-015 is checked by enforcing the 14-day eligibility timestamp and balanced sale/refund events. Refund and fee-allocation examples are specified consistently in `research.md`, `data-model.md`, and the contract. Refund request is a distinct record; an operator distinct from the item subject adjudicates. Teacher payouts are manually recorded in Phase 3.
8. **Age and privacy**: Guardian-learner link and consent record include terms version/timestamp; teacher acceptance records same. Age storage choice remains open. No sensitive provider secrets or signed URLs in client/audit metadata.

## Constitution Check

- **I** PASS: server controls identity, checkout confirmation, authorization, and expiry.
- **II** PASS: MCQ keys remain server-only before submission.
- **III** PASS: course enrollment does not grant exam access.
- **IV** PASS: transactions, uniqueness, idempotency, webhook reconciliation and append-only ledger preserve consistency.
- **V** OPEN: reminder delivery is not implemented in the repository; the required channel and delivery pipeline must be resolved under the new email-delivery Open Question before reminder tasks can be completed.
- **VI** PASS: operator-wide video safety limit and actual provider/gateway cost are tracked; no per-plan video-hour quota. Validate concurrency target before promising it.
- **VII** PASS: scope uses four phases, MCQ-only, one Paymob adapter, manual renewal/payout, no generic framework. Essay grading and automatic billing are future work.
- **VIII** REQUIRED: logic/security tests precede implementation. RLS tests use existing schema with no policies or fixtures, not missing relations. UI gets visual review per repository policy.
- **IX** REQUIRED: Arabic/English, RTL/LTR, light/dark and shared providers.
- **X** PASS: course practice is MCQ-only; no essay grading. Existing exam grading remains unchanged.
- **XI** PASS: maintainability/design review below.
- **XII** PASS: no fixed roles; operator is a server-checked private capability table, owner-provisioned once by SQL.
- **XIII** REQUIRED: private storage, RLS, short-lived signed access after server-side checks.

## Maintainability and Design Review (Principle XI)

- **Responsibilities/SOLID**: Keep age/consent, authoring, enrollment/payment, ledger, question practice, media, and operator administration in focused operations. Routes handle presentation; server/database operations own authorization. Guardian/learner status stays relational. Plan and limits configuration is explicit data rather than a generalized quota service.
- **Dependency direction**: UI/server routes call validated services. Services depend on database and narrow provider adapters. Paymob/Bunny SDK types do not define domain rules. Database enforces ownership, operator capability, enrollment state, and ledger transactions.
- **Patterns and simpler alternatives**: A narrow Paymob adapter is justified by test/live environments and isolating provider callbacks. Direct provider calls in every service would scatter HMAC/status mapping. A separate course MCQ schema is justified because exam tables require `exam_id` and have attempt-coupled answers/cap trigger; altering those would couple course access to exam invariants. A private operator capability table is required by approved policy; profile role is disallowed. Append-only ledger and transactional writes meet audit/idempotency needs; mutable balance alone does not. Avoid generic payment plugins, repositories, and quota frameworks.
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

The complete numbered register with options, recommended defaults, and blocking status is in `spec.md`. This plan does not resolve those questions or introduce additional product decisions.
