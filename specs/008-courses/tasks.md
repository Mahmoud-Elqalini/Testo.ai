# Tasks: Courses, Enrollment, and Teacher Plans

**Input**: Planning documents in `specs/008-courses/`

**Prerequisites**: `spec.md`, `research.md`, `plan.md`, `data-model.md`, `contracts/courses-pilot.md`, and `quickstart.md`

## Task format

Tasks are grouped by delivery phase. Every logic/security implementation follows Constitution VIII strict Red-Green-Refactor: author the test first, run it, confirm it fails for the intended missing behavior, then implement the minimum change and refactor with tests green. A migration is not written before its denial/invariant tests exist. Each phase is independently testable and deployable behind its own available route/release gate; a later phase is not needed to validate an earlier one. `[P]` means separate files and no dependency on incomplete work. Paths are planned targets and must be checked against repository conventions before implementation.

## Phase 1: Teacher approval, authoring, private materials

**Goal**: An approved owner can create/review/publish a course and manage private materials; unapproved and unrelated accounts remain denied.

**Independent test/deploy checkpoint**: Local Supabase security probes demonstrate deny-by-default RLS and owner/operator allow paths; unapproved teacher cannot create; owner draft/lesson/material operations work; unrelated and learner access is denied until Phase 3 enrollment exists; no public listing is introduced. Deploy schema and authoring workflow with entry points gated until operator provisioning and approval intake are ready.

**Blocked on**: First operator provisioning procedure; teacher request/intake UX and review requirements; R2 account/bucket before shared storage test; configure one operator-set maximum size per uploaded file before enabling uploads (do not invent a value); pre-pilot Terms, privacy, and content-ownership policy before real teacher content/learner use; allowed file types and retention decision.

### Tests first (run and observe failure before implementation)

- [ ] T001 [P] Add SQL denial/allow matrix for new approval, operator-capability, course, lesson, asset, and audit tables in `supabase/tests/008-courses/phase-1-rls.sql`; cover anon, unapproved, unrelated account, owner, and non-operator operator attempts.
- [ ] T002 [P] Add service contract tests for approval-required create, owner-only draft/lesson edit, same-owner group link, owner self-link invariants, first-course review state, subsequent-course behavior, and deletion blocked with active learners in `tests/unit/services/course-authoring.test.ts`.
- [ ] T003 [P] Add unsafe Markdown payload tests for block/inline rendering in `tests/unit/lib/course-markdown.test.ts`.
- [ ] T004 [P] Add R2 upload/read grant tests for owner access, unrelated/learner denial before enrollment exists, configured per-file size enforcement (including unset configuration), and `download_allowed` enforcement in `tests/unit/services/course-material-storage.test.ts`.
- [ ] T005 Run the focused new tests and SQL probes against the pre-implementation schema; record that each fails for the intended missing table/policy/behavior. Do not begin Phase 1 implementation until red evidence is recorded.

### Implementation after red evidence

- [ ] T006 Add additive course/approval/operator/lesson/asset/audit schema and the single server-controlled pilot upload-size setting with RLS enabled and restrictive grants in the next migration under `supabase/migrations/`; keep operator capability server-controlled and out of `profiles` roles.
- [ ] T007 Add narrowly-scoped ownership/approval/operator database operations, pinned `search_path`, safe grants, same-owner group validation, auditable status transitions, and operator-only upload-size configuration.
- [ ] T008 Implement teacher request/review and first-course review interfaces only after intake/provisioning requirements are approved; localized status, denial, and rejection-reason states in `src/locales/en.json` and `src/locales/ar.json`.
- [ ] T009 Implement owner course/lesson draft authoring, safe Markdown validation/rendering, ordering, and publication readiness checks using existing dashboard/theme/i18n conventions.
- [ ] T010 Implement private R2 material upload finalization with per-file size enforcement and owner-only short-lived read/download grants; unrelated and learner access remains denied until Phase 3 enrollment checks exist. Separate receipt access check from course-material access.
- [ ] T011 Add matching integration coverage for retries, concurrent reorder/update, missing R2 object, and failed/interrupted upload state.
- [ ] T012 Review screen states and visual regression in English/LTR, Arabic/RTL, light/dark, desktop/mobile; verify Manjam design tokens, focus, keyboard, and no dead controls.
- [ ] T013 Re-run phase-1 security tests and confirm unauthorized cases deny; inspect RLS, grants, and server-only secrets; record deploy/release evidence.

## Phase 2: Video upload and protected playback

**Goal**: Approved owners upload video and actively entitled viewers play ready lessons through short-lived, protected access.

**Independent test/deploy checkpoint**: Provider contract tests plus the owner-only allow/deny/expiry matrix pass; unrelated and learner playback is denied because enrollment is not yet available. Bunny trial notes prove behavior on Android/iOS, Egypt fixed/mobile, allowed domains, email watermark, and HLS segment token expiry. Phase can deploy with video controls disabled until all provider checks pass.

**Blocked on**: Phase 1 owner/approval contracts and configured per-file upload-size ceiling; start Bunny trial only now; confirm provider supports required email watermark and expiration on segments; select/validate streaming network from trial and usage evidence; specify acceptable bounded revoke/expiry delay.

### Tests first

- [ ] T014 [P] Add provider adapter contract tests for upload creation, processing states, ready/failed status, playback token audience/domain, and provider error mapping in `tests/unit/services/video-provider-contract.test.ts`.
- [ ] T015 [P] Add security tests proving owner playback allow and anon/unrelated/learner/pending/expired/cancelled/owner-self-purchase/unfinished-video callers deny before enrollment schema exists in `supabase/tests/008-courses/phase-2-video-access.sql`.
- [ ] T016 [P] Add token expiry tests for manifest and segment requests, including cancellation/expiry during playback, in `tests/integration/video-access-expiry.test.ts`.
- [ ] T017 Run tests against the absent adapter/current schema and record intended failures before writing the Bunny adapter or video access code.

### Implementation after red evidence

- [ ] T018 Add provider-neutral video asset state and Bunny mapping without storing provider IDs as public course identifiers; enforce the configured per-file upload-size ceiling and protect owner upload credentials.
- [ ] T019 Implement Bunny Stream upload/processing adapter and reconcile provider callbacks/status without trusting client-supplied provider state.
- [ ] T020 Implement the Phase 2 server-checked short-lived owner-only playback grant; cover manifests and HLS segments; no video download endpoint. Learner playback is deferred to Phase 3 after enrollment schema and denial tests.
- [ ] T021 Render viewer email watermark as required, subject to confirmed provider capability and privacy disclosure; keep identity and signing keys out of playback URL/query where supported.
- [ ] T022 Add player processing/failed/retry states, localized EN/AR and theme/direction support; do not mark a course publish-ready until video is ready.
- [ ] T023 Run provider trial from Egypt fixed/mobile and abroad; record start latency, segment expiry behavior, watermark, allowed domains, Android/iOS playback, and estimated monthly storage/delivery. Reassess SC-007 1,000-viewer target without claiming it passed unless measured.
- [ ] T024 Review visual regression and keyboard/player accessibility in both languages, directions, themes, and desktop/mobile sizes.
- [ ] T025 Re-run phase-2 denial/expiry suite and publish only after provider security evidence is recorded.

## Phase 3: Manual payment, enrollment, expiry, cancellation, ledger

**Goal**: A learner requests paid access with a private receipt; only an operator decision grants a fixed enrollment and immutable auditable money entries. The learner can then open authenticated course detail, navigate lessons, and play protected content end to end. This phase does not add public catalog or search.

**Independent test/deploy checkpoint**: Payment state machine, idempotent approval, expiry/cancellation, code grant, and ledger reconciliation pass with no access before approval or after expiry/cancel. Owner and active learner media/material access works; pending, expired, cancelled, unrelated, and anonymous cases are denied. A learner can complete the authenticated request-to-lesson journey with no public catalog/search dependency. Deploy accepting real transfers only after all legal and financial blockers clear.

**Blocked on**: Phases 1–2; wallet/InstaPay account and actual fees; configurable commission source/value and one-default-plan operational configuration; Open Question 2 refund rules; Question 3 payout schedule/minimum (or an explicit approved manual pilot handling); Question 4 minors/consent; Question 5 accountant/legal collection status; Question 6 terms/privacy/content ownership; transfer reference format and free-course grant path.

### Tests first

- [ ] T026 [P] Add RLS and RPC tests for payment request/receipt visibility, operator approval, non-operator denial, owner self-purchase denial, and media/material access: owner and active enrollment allow; pending, expired, cancelled, unrelated, and anonymous callers deny in `supabase/tests/008-courses/phase-3-payment-security.sql`.
- [ ] T027 [P] Add tests for duplicate/concurrent requests, reused transfer references, rejection and retry, immutable submission price/duration, and idempotent approval in `tests/unit/services/course-payment.test.ts`.
- [ ] T028 [P] Add tests for finite/unlimited expiry against server time, renewal period chaining, owner cancellation reason/audit/refund review, and immediate new-token denial in `tests/unit/services/course-enrollment.test.ts`.
- [ ] T029 [P] Add append-only ledger tests: UPDATE/DELETE denied, approval creates exactly the sale/commission/share entries once, refund review does not post an unapproved refund, and reconciliation matches enabled entries in `tests/unit/services/course-ledger.test.ts`.
- [ ] T030 [P] Add private receipt object tests for submitting learner/operator access and unrelated/owner/other learner denial in `tests/unit/services/payment-receipt-storage.test.ts`.
- [ ] T031 Add authenticated journey coverage for request → pending denial → operator approval → course detail/lesson navigation/playback, then run focused tests and SQL probes before payment/enrollment schema or operations exist; record intended red output and ensure no test passes accidentally against an unrelated mock.

### Implementation after red evidence

- [ ] T032 Add payment request, enrollment, enrollment-code, refund-review, ledger, and audit schema with deny-by-default RLS; enforce append-only ledger ACL and required uniqueness/integrity constraints.
- [ ] T033 Implement learner request flow with course price/duration snapshot, private receipt storage, normalized transfer reference uniqueness/flagging, and no pending access grant.
- [ ] T034 Implement operator-only idempotent approve/reject operation with server time, current configurable commission snapshot, immutable sale/commission/share entries, and enrollment creation in one transaction.
- [ ] T035 Implement course-owner enrollment code issue/redeem with digest-only storage and audited code grant; do not add unspecified expiry/reuse behavior until approved.
- [ ] T036 Extend Phase 2 owner-only material/video grants with active-enrollment learner checks on every protected grant; use server time, preserve history on expiry/cancel, and maintain progress records. Keep pending, expired, cancelled, unrelated, and anonymous access denied.
- [ ] T037 Implement owner cancellation with required reason and immediate denial; open operator refund review without calculating/issuing an undefined refund.
- [ ] T038 Implement append-only sale/commission/teacher-share payable posting and reconciliation. Do not enable refund posting before Open Question 2 is decided; defer payout posting/workflow to Phase 6 and its approved schedule/minimum.
- [ ] T039 Add localized learner/operator/owner request, decision, expiry, cancellation, duplicate-reference, and error states.
- [ ] T048 Add authenticated course detail and enrollment/purchase entry actions plus enrolled learner course/lesson navigation using existing destinations and shared shell. Do not add public catalog/search here; those remain Phase 4.
- [ ] T040 Verify theme/direction/responsive/accessibility states and audit that screens do not imply unresolved refund or payout guarantees.
- [ ] T041 Re-run phase-3 security, concurrency, ledger reconciliation, and end-to-end tests; do not enable real payments until all stated blockers are resolved.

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

## Phase 5: Practice questions and course-linked exams (outline only)

**Purpose**: Future P2 scope; not part of the pilot implementation plan. Requires a new approved spec/plan/tasks before coding.

- [ ] T053 Define practice-answer feedback, attempts/retries, answer-key secrecy, exam-link relation and existing exam attempt compatibility in a future spec; identify any required updates to the 001 exam security contract.
- [ ] T054 Before implementation, write failing tests proving correct answers are not readable before answer submission, practice feedback behavior, active-enrollment gating, and all existing exam timing/session/grading protections remain intact.
- [ ] T055 Block on scoring semantics, exam authorization design, and explicit confirmation of the open assumption about an already-started exam after course expiry/cancellation.

## Phase 6: Teacher plans, limits, earnings, payouts (outline only)

**Purpose**: Future P2 scope; do not select plan prices, limits, commission rates, refund values, or payout policy here.

- [ ] T056 Define configurable Free/Pro/Ultra plan records, effective dates, video-hours/viewing usage metrics and commission, plan payment request/activation, downgrade behavior, earnings projection, and payout recording in a future approved spec. Storage size is not a plan dimension.
- [ ] T057 Before implementation, write failing tests for quota enforcement, no deletion on downgrade, commission snapshots, ledger-derived balances, refund entries, and payout reconciliation.
- [ ] T058 Block on Open Questions 1–3, legal/tax decision, and accepted provider usage metering/cost model.

## Cross-phase sequencing and quality gates

- T001–T005 → T006–T013; T014–T017 → T018–T025; T026–T031 → T032–T041 and T048; T042–T045 → T046–T047 and T049–T052. T048 is a Phase 3 implementation task and depends on the Phase 3 payment/enrollment operations and protected-grant checks.
- Phase 2 depends on Phase 1's course/lesson/asset IDs and owner-only storage authorization. Its media grants deny learners until Phase 3 introduces enrollment schema, passing learner allow/deny tests, and learner authorization. Phase 3 depends on course publication and protected-media gates. Phase 4 depends on production course/payment records. Each phase deploys only after its own tests, migration security review, and operational blockers pass.
- Never run payment approval or mutable balance implementation before Phase 3 failing tests. Never write a new RLS migration before the corresponding denial probe exists and has failed against the absent policy/behavior.
- New `tests/unit` files that use `vi.mock`, `vi.doMock`, `vi.resetModules`, or replace module exports must be added to `mockedTests` in `vitest.config.mts` in the same implementation change. Preserve the 37-file inventory rule stated in AGENTS.md when relevant.
- Themed/directional UI requires visual regression snapshots in EN/LTR, AR/RTL, light, and dark before merge. Do not hardcode colors or add page-specific preference state.
- Complete Constitution XI maintainability review during each phase review and ensure implementation does not add a repository, abstraction, or architecture beyond the decisions justified in `plan.md`.
- Phase 5 and 6 tasks are future planning checkpoints only. Do not implement them as pilot prerequisites or speculate on their schema.
