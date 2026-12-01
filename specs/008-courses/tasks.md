# Tasks: Courses, Enrollment, and Teacher Plans

**Input**: Planning documents in `specs/008-courses/`

**Prerequisites**: `spec.md`, `research.md`, `plan.md`, `data-model.md`, `contracts/courses-pilot.md`, and `quickstart.md`

## Task format

Tasks are grouped by delivery phase. Every logic/security implementation follows Constitution VIII strict Red-Green-Refactor: author the test first, run it, confirm it fails for the intended missing behavior, then implement the minimum change and refactor with tests green. A migration is not written before its denial/invariant tests exist. Each phase is independently testable and deployable behind its own available route/release gate; a later phase is not needed to validate an earlier one. `[P]` means separate files and no dependency on incomplete work. Paths are planned targets and must be checked against repository conventions before implementation.

## Phase 1: Eligibility, operator, plans, authoring, private materials

**Goal**: Age-eligible learners can register with consent; approved teachers accept terms; operator is provisioned and uses `/operator`; plans/configuration exist; owners can author courses and private materials.

**Independent test/deploy checkpoint**: Local Supabase security probes demonstrate deny-by-default RLS and owner/operator allow paths; age/consent and publisher-age checks pass; unapproved teacher cannot create; owner draft/lesson/material and free-course limit work. Phase 1 tests use only owner/non-owner authorization and do not need enrollment rows or statuses. No public listing is introduced. Gate release on operator provisioning, approval intake, and legal signoff.

**Blocked on**: First operator SQL provisioning; teacher request/intake and legal terms; R2 upload architecture and separate material/video limits; cover and Markdown policy; privacy/content policy before real use. There are no existing accounts to backfill.

### Tests first (run and observe failure before implementation)

- [ ] T001 [P] Add SQL denial/allow matrix for new approval, operator-capability, course, lesson, asset, and audit tables in `supabase/tests/008-courses/phase-1-rls.sql`; cover anon, unapproved, unrelated account, owner, and non-operator operator attempts.
- [ ] T002 [P] Add service contract tests for approval-required create, owner-only draft/lesson edit, same-owner group link, owner self-link invariants, first-course review state, and subsequent-course behavior in `tests/unit/services/course-authoring.test.ts`. Active-enrollment deletion is Phase 3 (T063).
- [ ] T003 [P] Add unsafe Markdown payload tests for block/inline rendering in `tests/unit/lib/course-markdown.test.ts`.
- [ ] T059 [P] Add failing signup/authorization tests for under-4 denial; guardian-created/consented learners under 15; learner-or-guardian consent ages 15–17; guardian watermark identity; publisher age 18+ and approval; teacher terms version/timestamp; private operator capability; and denial when an operator would review their own teacher application or course.
- [ ] T004 [P] Add R2 upload/read grant tests for owner allow, non-owner deny, configured per-file size enforcement (including unset configuration), and `download_allowed` enforcement in `tests/unit/services/course-material-storage.test.ts`. Do not query enrollment state in Phase 1.
- [ ] T005 Create test tables with RLS enabled and no policies (or use fixtures), run allow tests including T059 and confirm authorization failures; record intended red evidence. A missing-relation failure is invalid. Do not begin Phase 1 implementation until red evidence is recorded.

### Implementation after red evidence

- [ ] T006 Add age/guardian link/consent, teacher-terms, course/approval/operator/lesson/asset/audit, plan, payment-configuration, and limit-configuration schema with RLS/restrictive grants. Do not add account roles. Add free-course count configuration here; enforce its 5-hour duration in Phase 2 after `duration_seconds` exists.
- [ ] T007 Add narrowly-scoped ownership/age/approval/operator database operations, pinned `search_path`, safe grants, same-owner group validation, publisher age/terms checks, auditable transitions, and operator-only plan/commission/gateway-fee/upload/free-course/safety-limit configuration.
- [ ] T008 Implement the separately authorized `/operator` route and teacher request/review, first-course review, refund/payout review-recording, plan/configuration, free-course-limit, and upload-size management only after operational/legal questions are resolved; localized in both languages.
- [ ] T009 Implement owner course/lesson draft authoring, safe Markdown validation/rendering, ordering, and publication readiness checks using existing dashboard/theme/i18n conventions.
- [ ] T060 Implement age/consent-aware registration, guardian relationship/watermark identity, teacher terms acceptance, publisher-age/approval checks, and one-time operator provisioning boundary after T059 fails first. Keep relationships/capabilities out of profile role.
- [ ] T010 Implement configured private material upload finalization and owner-only short-lived read/download grants; unrelated and learner access remains denied until Phase 3 enrollment checks exist.
- [ ] T011 Add matching integration coverage for retries, concurrent reorder/update, missing R2 object, and failed/interrupted upload state.
- [ ] T012 Review screen states and visual regression in English/LTR, Arabic/RTL, light/dark, desktop/mobile; verify Manjam design tokens, focus, keyboard, and no dead controls.
- [ ] T013 Re-run phase-1 security tests and confirm unauthorized cases deny; inspect RLS, grants, and server-only secrets; record deploy evidence. Real learner signup remains gated on legal review of age/consent evidence.

## Phase 2: Video upload and protected playback

**Goal**: Approved owners upload video and actively entitled viewers play ready lessons through short-lived, protected access.

**Independent test/deploy checkpoint**: Provider contract tests plus the owner-only allow/deny/expiry matrix pass; anonymous and non-owner callers are denied without querying enrollment states. Bunny trial notes prove behavior on Android/iOS, Egypt fixed/mobile, allowed domains, email watermark, and HLS segment token expiry. Phase can deploy with video controls disabled until all provider checks pass.

**Blocked on**: Phase 1 owner/approval contracts; start Bunny trial only now; confirm overlay/fullscreen/tamper behavior and HLS expiration; resolve video upload architecture/size; measure a revocation bound.

### Tests first

- [ ] T014 [P] Add provider adapter contract tests for upload creation, processing states, ready/failed status, playback token audience/domain, and provider error mapping in `tests/unit/services/video-provider-contract.test.ts`.
- [ ] T015 [P] Add security tests proving owner playback allow and anonymous/unrelated/non-owner/unfinished-video denial in `supabase/tests/008-courses/phase-2-video-access.sql`. Do not query pending/active/expired/cancelled enrollment states; that schema arrives in Phase 3.
- [ ] T016 [P] Add token expiry tests for manifest and segment requests, including cancellation/expiry during playback, in `tests/integration/video-access-expiry.test.ts`.
- [ ] T064 [P] Add tests for `duration_seconds` and the one free-priced course maximum of 5 hours in Phase 2; enforcement and test wait until provider-confirmed duration exists.
- [ ] T017 Run tests against the absent adapter/current schema and record intended failures before writing the Bunny adapter or video access code.

### Implementation after red evidence

- [ ] T018 Add provider-neutral video asset state and Bunny mapping without storing provider IDs as public identifiers; enforce the separately configured video-size ceiling and protect owner upload credentials.
- [ ] T019 Implement Bunny Stream upload/processing adapter and reconcile provider callbacks/status without trusting client-supplied provider state.
- [ ] T020 Implement the Phase 2 server-checked short-lived owner-only playback grant; cover manifests and HLS segments; no video download endpoint. Learner playback is deferred to Phase 3 after enrollment schema and denial tests.
- [ ] T021 Render the server-returned per-viewer identity overlay (learner email, guardian email under 15), with random repositioning, semi-transparency, fullscreen container inclusion, and tamper pause. Record provider limitations; it is a deterrent, not prevention.
- [ ] T022 Add player processing/failed/retry states, localized EN/AR and theme/direction support; do not mark a course publish-ready until video is ready.
- [ ] T023 Run provider trial from Egypt fixed/mobile and abroad; record start latency, segment expiry behavior, watermark, allowed domains, Android/iOS playback, and estimated monthly storage/delivery. Reassess SC-007 1,000-viewer target without claiming it passed unless measured.
- [ ] T024 Review visual regression and keyboard/player accessibility in both languages, directions, themes, and desktop/mobile sizes.
- [ ] T025 Re-run phase-2 denial/expiry suite and publish only after provider security evidence is recorded.

## Phase 3: Paymob payment, enrollment, questions, refunds, payouts

**Goal**: An eligible learner checks out with Paymob; a verified webhook grants one enrollment. A teacher can purchase a one-time monthly plan. The learner opens authenticated course detail, navigates lessons, plays protected content, and uses MCQ practice. Operators adjudicate refunds and record payouts. Catalog/search/progress remain Phase 4.

**Independent test/deploy checkpoint**: Payment state handling, idempotent webhook processing, expiry/cancellation, enrolled media/material/question access, refund adjudication, payout/refund ledger entries, and reconciliation pass. Pending, expired, cancelled, unrelated, and anonymous access is denied; question keys remain hidden until submission. A learner completes checkout-to-lesson-and-question without public catalog/search. Enable live Paymob only after verification and legal/finance review.

**Blocked on**: Phases 1–2; Paymob TEST account then merchant verification for live; legal/finance and refund fee schedule; contract-confirmed gateway fees; terms/privacy/content ownership; plan payment configuration; OQ27 email delivery decision/pipeline for reminders. Automatic recurring billing and Marketplace/Send remain out of scope.

### Tests first

- [ ] T026 [P] Create payment/enrollment tables with RLS enabled and no policies in the test fixture, then add allow-path tests for authenticated purchase ownership and active enrollment; they must fail because authorization is absent, not because a relation is missing. Test unauthorized denials after policies are added.
- [ ] T027 [P] Add tests for duplicate/concurrent Paymob orders, immutable price/duration snapshots, verified/invalid HMAC, late/duplicate/out-of-order webhook delivery, payment confirmation delay, reconciliation, and idempotent enrollment in `tests/unit/services/course-payment.test.ts`.
- [ ] T028 [P] Add tests for finite/unlimited expiry, scheduled status flip plus access-time check, new immutable renewal row semantics, operator takedown including unlimited access, suspension behavior, cancellation reason/audit, and refund-request adjudication in `tests/unit/services/course-enrollment.test.ts`.
- [ ] T029 [P] Add integer-piaster ledger tests for half-up fee/commission, net/share remainder, sign convention, proportional refund-fee allocation, negative carry-forward, operator-recorded payouts, and reconciliation; updates/deletes deny.
- [ ] T030 [P] Add Paymob webhook signature and reconciliation contract tests.
- [ ] T065 [P] Add tests for one-time monthly teacher-plan purchase, manual renewal, 7-day/1-day reminder scheduling, idempotent reminder delivery, and selected grace-period behavior.
- [ ] T031 Add end-to-end journey tests with tables/RLS enabled and no policies first; allow tests fail on authorization, then policy tests prove deny/allow. Never count “relation does not exist” as a valid red result.
- [ ] T061 [P] Add tests for separate MCQ course-question/answer tables, owner-only authoring, active enrollment, pending/expired/cancelled/other/anonymous denials, hidden correct choice, server evaluation and idempotent retry. Test setup creates tables with RLS and no policies so allow tests fail for missing access policy.
- [ ] T063 Add deletion-blocked-with-enrollment service tests and operator takedown behavior tests after enrollment tables exist. Deletion remains blocked; takedown is separate.
- [ ] T067 [P] Add Phase 3 authorization tests proving an operator cannot review or adjudicate their own teacher application, course, refund, or payout, including when the operator is also a teacher, buyer, or payee.
- [ ] T068 [P] Add failing tests for the selected email-delivery contract: idempotent 7-day/1-day plan reminders and any other emails required by approved 008 flows, delivery status, retry behavior, and safe handling of provider failure; do not assume a provider before OQ27 is resolved.

### Implementation after red evidence

- [ ] T032 Add Paymob order, enrollment, refund-request, ledger, audit, and separate course question/answer tables with deny-by-default RLS.
- [ ] T033 Implement Paymob intention/order creation, checkout redirect, verified webhook callback, status reconciliation, and narrow provider adapter; pending grants no access.
- [ ] T034 Implement idempotent webhook success processing; snapshot Free/Pro/Ultra rate and gateway fee config, record sale ledger entries, and create enrollment atomically.
- [ ] T066 Implement one-time monthly plan activation through Paymob, manual renewal, 7-day and 1-day reminder delivery through the pipeline from T069, and the approved grace period; no automatic recurring billing. Block email-dependent behavior until OQ27 is resolved.
- [ ] T036 Extend owner-only Phase 2 grants to active learners with server-time checks; include MCQ list/answer checks.
- [ ] T048 Add authenticated course detail, Paymob enrollment entry and learner course/lesson navigation after T033–T036; public catalog/search remain Phase 4.
- [ ] T037 Implement owner cancellation reason/audit, operator refund request adjudication and Paymob refund processing. Implement the eligibility rule only after the data-source Open Question is resolved.
- [ ] T038 Implement append-only integer-piaster sale/refund/payout entries and reconciliation. Operator manually records teacher payout; schedule/minimum remain open.
- [ ] T062 Implement the separate course question authoring/projection/answer service after T061 fails; do not alter exam question/answer tables or migration 0024 trigger.
- [ ] T039 Add localized learner/operator/owner checkout, decision, expiry, cancellation, and error states.
- [ ] T040 Verify theme/direction/responsive/accessibility states and audit that screens do not imply unresolved refund or payout guarantees.
- [ ] T069 Implement the scoped email-delivery pipeline after OQ27 selects this option and its provider/guarantees are approved; support reminders and other emails required by approved 008 flows, idempotent delivery attempts, and recorded outcomes without introducing an unrelated notification framework.
- [ ] T041 Re-run phase-3 security, concurrency, ledger reconciliation, and end-to-end tests; do not enable live payments until all stated blockers are resolved.

## Phase 4: Real public catalog, search, lesson progress

**Goal**: Public visitors discover only real published courses through catalog/search; active learners resume lessons with private progress. Authenticated course detail, purchase entry, and learner lesson navigation were delivered in Phase 3.

**Independent test/deploy checkpoint**: Catalog/search leak no draft/private fields, production shows no fixture record, live published data renders, and progress persists for the learner without granting exam access. Phase may deploy independently after phases 1–3 meet the needed data contracts.

**Blocked on**: Phases 1–3 data/read contracts and approved public course-field policy; payment/legal gates before public purchase actions; decide whether and what progress is visible to owners; confirm 006 seed removal conditions and production source precedence.

### Tests first

- [ ] T042 [P] Add catalog/search tests for published-only projection, no private asset/payment/learner/operator columns, pagination, and localized empty/error states in `tests/unit/services/public-course-catalog.test.ts`.
- [ ] T043 [P] Add production-build/data tests proving 006 synthetic fixture never appears with live published courses or in production in `tests/unit/lib/public-course-seed-boundary.test.ts`.
- [ ] T044 [P] Add progress authorization/validation tests for active enrollment, wrong course/lesson, other learner, expired/cancelled enrollment, bounded position, and persistence after expiry in `tests/unit/services/course-progress.test.ts`.
- [ ] T045 Run focused tests against the current no-catalog service and record expected red results before integrating real catalog and progress.

### Implementation after red evidence

- [ ] T046 Add published-only public projection and catalog/search service over production courses; keep private identifiers/metadata out of output.
- [ ] T047 Replace 006 preview fixture call in public home/search with eligible live published records; remove the fixture only if 006 removal conditions are met (unset local flag, remove sole call, delete isolated fixture) and preserve a truthful empty state otherwise.
- [ ] T049 Add private lesson progress writes/reads with server-side enrollment and lesson relationship checks, server bounds, and no progress-to-exam authorization side effect.
- [ ] T050 Add bilingual localized loading, empty, error, long-title, and unavailable-media states. Reuse Manjam logo, semantic colors, theme/language providers, and responsive dashboard rules.
- [ ] T051 Run visual regression for English/LTR and Arabic/RTL, light/dark, wide/tablet/narrow widths; check keyboard focus, saved preference flows, and no horizontal overflow.
- [ ] T052 Re-run phase-4 catalog privacy, seed boundary, progress, and access-denial tests; inspect actual production response fixtures before deployment.

## Phase 5: Course-linked exams (future only)

**Purpose**: Course/lesson MCQ practice ships in separate course tables. Linking a course to an existing exam is future scope and requires a new approved spec/plan/tasks before coding.

- [ ] T053 Define course-to-exam links and existing exam attempt compatibility in a future spec; identify any required updates to the 001 exam security contract.
- [ ] T054 Before implementation, write failing tests proving course enrollment cannot bypass exam permission, timing, session, answer-key secrecy, or grading protections.
- [ ] T055 Block on exam authorization design and the open assumption about an already-started exam after course expiry/cancellation.

## Future Research: Automatic Plan Renewal (not in a delivery phase)

**Purpose**: Automatic recurring billing is future research only. Current plans, prices, paid-course limits, commissions, one-month purchase, manual renewal, reminders, and grace period belong to Phases 1 and 3.

- [ ] T056 Research Paymob recurring payment methods and wallet/token compatibility only after manual renewal ships; do not design or implement a subscription state machine now.
- [ ] T057 If recurring billing is later approved, add a new spec and failing tests before implementation.
- [ ] T058 Remain blocked until wallet/card support, legal consent, cancellation, and merchant terms are verified.

## Cross-phase sequencing and quality gates

- T001–T005 and T059 → T006–T013 and T060; T014–T017 and T064 → T018–T025; T026–T031, T061, T065, T067, and T068 → T032–T034, T036–T041, T048, T062, T063, T066, and T069; T042–T045 → T046–T047 and T049–T052.
- Phase 1–2 tests use owner/non-owner checks only and do not depend on enrollment state. T032 first adds enrollment schema in Phase 3. T026/T061 use test schema with RLS enabled and no policies; allowed-case tests must fail due to missing policy, then prove policy behavior. T063 deletion tests run after enrollment exists. T048 depends on payment/enrollment and protected grants, before Phase 4 catalog/search.
- Never run payment approval or mutable balance implementation before Phase 3 failing tests. Never write a new RLS migration before the corresponding denial probe exists and has failed against the absent policy/behavior.
- New `tests/unit` files that use `vi.mock`, `vi.doMock`, `vi.resetModules`, or replace module exports must be added to `mockedTests` in `vitest.config.mts` in the same implementation change. Preserve the 37-file inventory rule stated in AGENTS.md when relevant.
- Themed/directional UI requires visual regression snapshots in EN/LTR, AR/RTL, light, and dark before merge. Do not hardcode colors or add page-specific preference state.
- Complete Constitution XI maintainability review during each phase review and ensure implementation does not add a repository, abstraction, or architecture beyond the decisions justified in `plan.md`.
- Phase 5 tasks are a future planning checkpoint only. Do not implement them as pilot prerequisites or speculate on schema.
