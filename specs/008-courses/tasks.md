# Tasks: Courses, Enrollment, and Teacher Plans

**Input**: Planning documents in `specs/008-courses/`

**Prerequisites**: `spec.md`, `research.md`, `plan.md`, `data-model.md`, `contracts/courses-pilot.md`, and `quickstart.md`

## Task format

Tasks are grouped by delivery phase. Every logic/security implementation task names one or more test-first task IDs, and must wait until those tests run and fail for the intended missing behavior before implementation (Constitution VIII Red-Green-Refactor). A migration is not written before its denial/invariant tests exist. A task that adds tests is its own test evidence; research/planning tasks must record their validation artifact. Each phase is independently testable and deployable behind its own available route/release gate; a later phase is not needed to validate an earlier one. `[P]` means separate files and no dependency on incomplete work. Paths are planned targets and must be checked against repository conventions before implementation.

## Phase 1: Eligibility, operator, plans, authoring, private materials

**Goal**: All new registrations follow age and account decisions in `spec.md`; teachers apply through a form, record a placeholder terms version, and require approval; teacher approval/rejection is visible in product; primary and backup operators are provisioned; per-plan caps/configuration exist; owners can author courses and private materials.

**Independent test/deploy checkpoint**: Local Supabase security probes demonstrate deny-by-default RLS and owner/operator allow paths; private DOB, all-registration age checks, consent/payer, and publisher-age checks pass; unapproved teacher cannot create; owner draft/lesson/material, cover privacy, and plan configuration work. Phase 1 tests use only owner/non-owner authorization and do not need enrollment rows or statuses. No public listing is introduced. Live learner use remains gated on legal approval.

**Blocked on**: Primary and backup operator SQL provisioning and tested login/action; verify R2 CORS and Workers limits before upload activation. Phase 1 development uses a placeholder terms-version string; approved legal terms (OQ32) and course privacy/content policy gate live launch only. Custom SMTP provider selection and Auth confirmation delivery (OQ27) must be configured and tested before any live signup. There are no existing accounts to backfill.

### Tests first (run and observe failure before implementation)

- [x] T001 [P] Add SQL denial/allow matrix for new approval, operator-capability, course, lesson, asset, and audit tables in `supabase/tests/008-courses/phase-1-rls.sql`; cover anon, unapproved, unrelated account, owner, and non-operator operator attempts, including operator cross-applicant read, self-approval denial, unapproved course insert denial, and operator-without-ownership denial.
- [x] T002 [P] Add service contract tests for approval-required create, owner-only draft/lesson edit, same-owner group link, owner self-link invariants, first-course review state, subsequent-course behavior, constrained course status transitions, soft deletion, hard-delete denial after any enrollment/counting condition, and soft-deleted free-course counting in `tests/unit/services/course-authoring.test.ts`. Active-enrollment deletion is Phase 3a (T063).
- [x] T003 [P] Add unsafe Markdown payload tests for block/inline rendering, with links and images rejected, in `tests/unit/lib/course-markdown.test.ts`.
- [x] T059 [P] Add failing signup/authorization tests for private DOB and under-4 denial across all new registrations; under-15 account/login/verifier behavior per `spec.md` G2, including guardian age 18+ for account creation/linking, consent, and payment; learner-or-guardian consent/payer ages 15–17; guardian watermark identity; publisher age 18+ and approval; teacher terms version/timestamp; private operator capability; teacher application intake; and operator self-review denial.
- [x] T077 [P] Add tests-first coverage for the under-15 account/login/activation and watermark contract in `spec.md` G2, including unsupported-alias-provider handling and verification.
- [x] T090 [P] Add tests-first coverage that an independent backup operator can authenticate and act before pilot; teacher approval/first-course review and refund each use one eligible operator; payout/write-off require distinct maker and checker, neither the payee/affected teacher; and a second operator exists before first payout.
- [x] T091 [P] Add an Auth email-delivery integration check for confirmation-link delivery, SPF/DKIM/DMARC readiness, failure monitoring, and configured low signup rate limit; fail the live-signup gate if custom SMTP is absent or unverified.
- [ ] T106 Track legal approval/versioning of final teacher terms as a live-launch gate (OQ32); the placeholder permits development and does not satisfy live onboarding.
- [ ] T004 [P] Add R2 upload/read grant tests for owner allow, non-owner deny, presigned direct upload, 50 MB configurable default, and `download_allowed` enforcement in `tests/unit/services/course-material-storage.test.ts`. Verify CORS and Workers request-size limits in Phase 1. Do not query enrollment state in Phase 1.
  - [x] RED tests added for owner/non-owner, presigned R2 upload, 50 MB limit, and `download_allowed`.
  - [ ] Verify a real R2 CORS preflight from the deployed site origin and record the allowed PUT headers/method. Confirm direct file bytes go to R2; only JSON metadata requests reach the Worker, and record the configured Worker request-body limit before completing T004.
- [ ] T109 [P] Add a scheduler contract test that stale material cleanup is invoked periodically and records retryable outcomes without exposing R2 object keys.
- [x] T005 Create test tables with RLS enabled and no policies (or use fixtures), run allow tests including T059 and T077 and confirm authorization failures; record intended red evidence. A missing-relation failure is invalid. Do not begin Phase 1 implementation until red evidence is recorded. Evidence: [Phase 1 RED run](evidence/phase-1-red.md).

### Implementation after red evidence

- [x] T006 Add private DOB, guardian link/consent, teacher-terms, course lifecycle/takedown/soft-delete, approval/operator/lesson/asset/audit, plan, payment-configuration, and limits configuration schema with RLS/restrictive grants after T001/T002/T004/T059/T077/T090/T091 intended failures. Do not add account roles. Store `video_hour_cap_hours` on Plan; store configurable pilot defaults from `spec.md` G24 in Configuration, including retry limits, upload attempt/concurrency/TTL, payout and reserve caps, payment/upload/payout kill switches, upload sizes, and `teacher_debit_write_off_trigger`. Applied locally and passed `supabase db lint --local`; T007 still adds reviewed authorization operations and policies.
- [ ] T007 Add narrowly-scoped ownership/age/approval/operator database operations, pinned `search_path`, safe grants, same-owner group validation, publisher age and placeholder-terms-version checks, auditable transitions, and operator-only plan/gateway-fee/upload-size/payout configuration after T001/T002/T059/T067 intended failures.
- [ ] T008 Implement the separately authorized `/operator` route and teacher application form/review, first-course review, in-product approval/rejection status, plan/configuration, payout configuration, free-course/hour limits, and upload-size management after T001/T059/T067/T090 intended failures. Legal terms text gates live launch only; localize in both languages.
- [ ] T009 Implement owner course/lesson draft authoring, constrained lifecycle transitions, soft deletion, safe Markdown validation/rendering, ordering, and publication readiness checks using existing dashboard/theme/i18n conventions after T002/T003/T070 intended failures.
- [ ] T060 Implement age/consent-aware registration per `spec.md` G2, then retain placeholder teacher terms version, publisher-age/approval checks, and primary/backup operator provisioning after T059/T077/T090 intended failures are observed. Keep relationships/capabilities out of profile role.
- [ ] T092 Provision the tested backup operator and configure/test custom SMTP before enabling live signup after T090/T091 intended failures are observed; keep live signup disabled on delivery failure.
- [ ] T010 Implement presigned direct-to-R2 material upload, server-generated keys, approved-owner checks, R2 object verification, owner/operator access, inline-only URLs when downloads are disabled, and retry-safe deletion after tests; signed URLs expire within five minutes. Service/unit coverage exists in `tests/unit/services/course-material-storage.test.ts` and `tests/unit/lib/r2-storage.test.ts`, but the real authenticated database access path remains unverified until T007.
  - [ ] Integration test the owner/operator upload and read paths against local Supabase using a real authenticated user after T007; do not use a service-role client in the routes.
- [ ] T110 Schedule periodic invocation of `cleanupStaleMaterialUploads` using the approved server-side job mechanism after T109's intended failure and T007's restricted database access path are in place; do not add a public cleanup route.
- [ ] T011 Add integration coverage and evidence for R2 retries, CORS/Workers size limits, concurrent asset updates/deletes, missing R2 objects, and failed/interrupted uploads. New unit cases cover signing failure, absent object, oversized-object cleanup, deletion retry, and concurrent repeat-delete in `tests/unit/services/course-material-storage.test.ts`; run them before marking complete. Still capture live CORS/Worker-limit evidence and verify behavior against the Phase 1 schema/runtime before closing this task.
- [ ] T012 Review screen states and visual regression in English/LTR, Arabic/RTL, light/dark, desktop/mobile; verify Manjam design tokens, focus, keyboard, and no dead controls.
- [ ] T013 Re-run phase-1 security tests and confirm unauthorized cases deny; inspect RLS, grants, and server-only secrets; record deploy evidence. Real learner signup remains gated on legal review of age/consent evidence.
- [x] T070 [P] Add failing publish tests proving a sanitized public cover derivative is generated, the original and draft remain private, and unpublish/takedown removes the derivative from public projection.
- [ ] T071 Implement sanitized public cover derivative generation on publish and private-original/draft lifecycle after T070's intended failures are observed.

## Phase 2: Video upload and protected playback

**Goal**: Approved owners upload video directly to Bunny and actively entitled viewers play ready lessons through short-lived, protected access; total plan-hour caps include provider-confirmed video duration.

**Independent test/deploy checkpoint**: Provider contract tests plus the owner-only allow/deny/expiry matrix pass; anonymous and non-owner callers are denied without querying enrollment states. Bunny trial notes prove behavior on Android/iOS, Egypt fixed/mobile, allowed domains, email watermark, and HLS segment token expiry. Per-plan total-hour enforcement includes the free-priced course. Phase can deploy with video controls disabled until all provider checks pass.

**Blocked on**: Phase 1 owner/approval contracts and verified CORS/Workers limits; existing Bunny trial checks for overlay/fullscreen/tamper behavior, HLS expiration, deletion/retry, and the fixed 60-second revocation bound. No open question blocks upload activation.

### Tests first

- [ ] T014 [P] Add provider adapter contract tests for upload creation, processing states, ready/failed status, playback token audience/domain, and provider error mapping in `tests/unit/services/video-provider-contract.test.ts`.
- [ ] T015 [P] Add security tests proving owner playback allow and anonymous/unrelated/non-owner/unfinished-video denial in `supabase/tests/008-courses/phase-2-video-access.sql`. Do not query pending/active/expired/cancelled enrollment states; that schema arrives in Phase 3a.
- [ ] T016 [P] Add token expiry tests for manifest and segment requests, including cancellation/expiry during playback, in `tests/integration/video-access-expiry.test.ts`.
- [ ] T064 [P] Add tests for provider-confirmed `duration_seconds`, Plan `video_hour_cap_hours`, and the one free-priced course maximum of 5 hours counting toward the total; count only ready, non-deleted videos, including unpublished courses and courses with a free price.
- [ ] T079 [P] Add tests-first coverage for cap enforcement exactly at provider processing completion, `rejected_over_limit` state, localized owner message, and lesson publish-readiness denial.
- [ ] T103 [P] Add tests-first coverage for server-returned watermark identity, randomized position, semi-transparency, fullscreen inclusion, tamper pause, guardian-resolved identity, and stated provider limitations.
- [ ] T104 [P] Add tests-first coverage for localized video processing/failed/retry UI states, RTL/LTR, light/dark, keyboard accessibility, and disabled publish readiness until media is ready.
- [ ] T086 [P] Add tests-first coverage denying a new Bunny upload session when ready, non-deleted teacher video hours already meet the Plan cap.
- [ ] T087 [P] Add tests-first coverage for the operator-configurable maximum of 3 uploading/processing videos per teacher; deny another session at the configured limit.
- [ ] T088 [P] Add tests-first coverage that `rejected_over_limit` immediately requests Bunny asset deletion through the adapter and that reconciliation retries a failed provider deletion until it succeeds.
- [ ] T089 [P] Add concurrent provider-completion tests proving the per-teacher serialized cap check prevents two videos from both passing when together they exceed the Plan cap.
- [ ] T093 [P] Test serialized upload-session admission when ready video seconds reach the Plan cap, concurrency counting, six-hour session expiry cleanup, daily attempt limits, and locking across simultaneous sessions.
- [ ] T094 [P] Test Bunny callback authentication/fallback to authenticated API lookup, duplicate `EventId` handling, and prevention of state changes from unauthenticated payloads.
- [ ] T095 [P] Test Bunny delete queue creation/retry for rejection, owner deletion, replacement, and course deletion, plus daily orphan reconciliation.
- [ ] T017 Run tests against the absent adapter/current schema and record intended failures before writing the Bunny adapter or video access code.

### Implementation after red evidence

- [ ] T018 Add provider-neutral video asset state and Bunny mapping without storing provider IDs as public identifiers; enforce the operator-configurable 2 GB video-size default and max concurrent processing setting, deny upload sessions when ready video seconds already reach the Plan cap, and represent over-limit rejection; protect owner upload credentials after T014/T064/T079/T086/T087/T089/T093 intended failures.
- [ ] T019 Implement Bunny direct upload/processing adapter and reconcile provider callbacks/status without trusting client-supplied provider state; serialize per-teacher cap checks on confirmed duration, count ready non-deleted videos including unpublished courses, and immediately delete rejected Bunny assets with reconciliation retries after T088/T089's intended failures are observed.
- [ ] T096 Implement session admission locking/TTL cleanup/rate limiting, callback authentication or trusted API lookup, and all-cause Bunny deletion/reconciliation after T093–T095 intended failures are observed.
- [ ] T020 Implement the Phase 2 server-checked short-lived owner-only playback grant after T015/T016 intended failures; cover manifests and HLS segments; no video download endpoint. Learner playback is deferred to Phase 3a after enrollment schema and denial tests.
- [ ] T021 Render the server-returned per-viewer identity overlay after T103 intended failures, with random repositioning, semi-transparency, fullscreen container inclusion, and tamper pause. Record provider limitations; it is a deterrent, not prevention.
- [ ] T022 Add player processing/failed/retry states, localized EN/AR and theme/direction support after T014/T079/T104 intended failures; do not mark a course publish-ready until video is ready.
- [ ] T080 Implement localized `rejected_over_limit` owner messaging and keep the lesson from becoming publish-ready after T079's intended failures.
- [ ] T023 Run provider trial from Egypt fixed/mobile and abroad; record start latency, segment expiry behavior, watermark, allowed domains, Android/iOS playback, and 60-second revocation. Reassess SC-007 1,000-viewer target without claiming it passed unless measured.
- [ ] T024 Review visual regression and keyboard/player accessibility in both languages, directions, themes, and desktop/mobile sizes.
- [ ] T025 Re-run phase-2 denial/expiry suite and publish only after provider security evidence is recorded.

## Phase 3a: Paymob checkout, enrollment, email, authenticated lesson journey

**Goal**: An eligible learner checks out with Paymob; a verified webhook grants one enrollment. A teacher can purchase a one-time monthly plan. The learner opens authenticated course detail, navigates lessons, and plays protected content. Email notices and reminders use the outbox. Refunds, payouts, and MCQ practice are Phase 3b; catalog/search/progress remain Phase 4.

**Independent test/deploy checkpoint**: Payment state handling, idempotent webhook processing, enrollment/expiry, per-plan access checks, outbox idempotency/retry bounds, and checkout-to-lesson journey pass. Pending, expired, cancelled, unrelated, and anonymous access is denied. Live Paymob and email delivery remain gated on merchant verification, legal/tax review, and provider/pricing confirmation.

**Blocked on**: Phases 1–2; Paymob TEST account; merchant verification, legal/tax approval, and actual fee schedule for live; selected email API provider and pricing (OQ27). Placeholder teacher terms allow development; approved final terms gate live launch (OQ32). Automatic recurring billing and Marketplace/Send remain out of scope.

### Tests first

- [ ] T026 [P] Create payment/enrollment tables with RLS enabled and no policies in the test fixture, then add allow-path tests for authenticated purchase ownership and active enrollment; they must fail because authorization is absent, not because a relation is missing. Test unauthorized denials after policies are added.
- [ ] T027 [P] Add tests for duplicate/concurrent Paymob orders, immutable price/duration snapshots, verified/invalid HMAC, late/duplicate/out-of-order webhook delivery, payment confirmation delay, reconciliation, and idempotent enrollment in `tests/unit/services/course-payment.test.ts`.
- [ ] T097 [P] Add a concurrency test delivering one identical webhook ten times in parallel and assert exactly one fulfillment, enrollment, and financial effect; verify distinct cumulative partial-refund events are processed while replays of each event deduplicate; test expired-order payment, duplicate paid orders, mid-flight takedown, `paid_unfulfilled`, 3 default fulfillment retries, one eligible operator refund decision, and automatic refund-command idempotency.
- [ ] T098 [P] Add concurrent enrollment renewal tests for finite and unlimited access: overlapping scheduled/active periods fail with SQLSTATE `23P01`; early renewal begins at prior end, and renewal after expiry begins at payment confirmation.
- [ ] T078 [P] Add tests-first coverage for course-order beneficiary authorization (under-15 linked guardian only; ages 15–17 learner or linked guardian; otherwise learner only), rejection of unrelated payers, required/null beneficiary by order purpose, and webhook enrollment of the beneficiary rather than the buyer.
- [ ] T028 [P] Add tests for finite/unlimited expiry, atomic expiry of elapsed active rows before scheduled-renewal activation by job/access-time check when `starts_at <= now()`, no-overlap exclusion constraint for scheduled/active periods, new immutable renewal row semantics (early renewal starts at prior end; renewal after expiry starts at payment confirmation), teacher-plan early renewal starting at current `ends_at` with no-overlap enforcement, operator takedown including unlimited access, suspension behavior, and owner cancellation reason/audit with immediate access stop in `tests/unit/services/course-enrollment.test.ts`.
- [ ] T030 [P] Add Paymob webhook signature and reconciliation contract tests.
- [ ] T065 [P] Add tests for one-time monthly teacher-plan purchase, manual renewal, 7-day/1-day reminder scheduling, idempotent reminder enqueue, and the fixed 3-day grace period.
- [ ] T068 [P] Add failing tests for Email Outbox idempotency key/uniqueness, pending/sent/failed status, bounded retries, localized AR/EN templates, HTTP API adapter success/failure, and provider failure handling. Use a fake/test HTTP endpoint; do not select a production provider before OQ27 is resolved.
- [ ] T031 Add checkout-to-lesson end-to-end tests with RLS enabled and no policies first; allowed tests fail on authorization, then policies prove deny/allow. Never count “relation does not exist” as valid red evidence.
- [ ] T063 Add hard-delete-denied-after-any-enrollment tests, soft-delete behavior and soft-deleted free-course-counting tests, and operator takedown behavior tests after enrollment tables exist. Takedown is separate from deletion.
- [ ] T081 [P] Add Phase 3a tests-first coverage for sale and fee_settlement journals per payment, plus gateway_payout_received per confirmed settlement, using integer piasters and half-up fee/commission rounding; assert each journal sums to zero and duplicate payment/settlement processing is idempotent.
- [ ] T099 [P] Add tests-first coverage for plan_purchase and plan_refund journal types, settlement-batch variance/reconciliation, actual-versus-estimated fees, and daily reconciliation visibility.
- [ ] T082 [P] Add tests-first coverage for zero-price enrollment with no payment order or ledger sale, while retaining eligibility/age checks and the scheduled/active enrollment non-overlap constraint.
- [ ] T085 [P] Add Phase 3a tests-first coverage that unpublishing removes a course from catalog/search and denies new purchases, preserves access for active learners through enrollment end, allows prior-learner renewal, and only takedown stops existing access immediately.

### Implementation after red evidence

- [ ] T032 Add Paymob order (including immutable beneficiary), enrollment with scheduled/active half-open range exclusion constraint, Teacher Plan Period with a per-teacher no-overlap constraint, sale ledger, audit, Email Outbox, and localized template tables with deny-by-default RLS after T026/T028/T068/T098 intended failures; refund and course-question tables belong to Phase 3b.
- [ ] T033 Implement Paymob intention/order creation, checkout redirect, verified webhook callback, status reconciliation, and narrow provider adapter after T027/T030 intended failures; pending grants no access.
- [ ] T034 Implement idempotent webhook success processing; snapshot Plan rate and gateway fee config, record balanced sale/fee-settlement journals after T081's intended failures are observed, record gateway-payout-received journals idempotently for confirmed settlements, atomically enroll the stored beneficiary learner after T078's intended failures are observed, and schedule expiry updates while checking expiry against server time at every access.
- [ ] T107 [P] Add Phase 3a tests for enrolled-learner material URL access: require a current, non-expired enrollment; allow download only when `download_allowed`; otherwise allow inline view. Renewals can produce multiple rows, so filter by the enrollment date window and use `limit(1)`; do not use `.maybeSingle()`.
- [ ] T108 Add enrolled-learner material URL authorization after T107's intended failures and the enrollment schema/authorization work in T032/T034; filter by the enrollment date window and use `limit(1)`, never `.maybeSingle()` on enrollments. Phase 1 remains owner/operator only.
- [ ] T100 Implement durable verified webhook inbox, locked order processing, split payment/fulfillment states, beneficiary fulfillment, bounded paid-unfulfilled retries, one eligible operator refund decision, and separate automatic Paymob refund command after T027/T030/T078/T097 intended failures are observed.
- [ ] T101 Implement plan purchase/refund journals and settlement variance reconciliation after T099's intended failures are observed; keep recognition mapping behind accountant approval.
- [ ] T083 Implement eligible zero-price course enrollment without a payment order or ledger sale, preserving age/eligibility checks and enforcing scheduled/active non-overlap after T082/T098 intended failures are observed.
- [ ] T084 Implement owner cancellation with required reason, audit record, and immediate access stop after T028's intended failures are observed.
- [ ] T069 Implement the scoped persistent Email Outbox, localized AR/EN templates, idempotent enqueue/send decisions, bounded retries, delivery status/timestamps, and one narrow HTTP API email adapter after T068's intended failures are observed. Provider choice and pricing verification remain OQ27.
- [ ] T066 Implement one-time monthly plan activation through Paymob, manual renewal with early periods starting at current `ends_at` under the no-overlap constraint, 7-day and 1-day reminder enqueue through T069, and the teacher-plan-only 3-day grace period after T065/T068 intended failures; no automatic recurring billing.
- [ ] T036 Extend owner-only Phase 2 grants to active learners with server-time checks after T028/T031/T085 intended failures; an unpublished course remains accessible to active learners through enrollment end, permits prior learners to renew while denying new buyers, and only takedown immediately denies existing access.
- [ ] T048 Add authenticated course detail, Paymob enrollment entry, and learner course/lesson navigation after T033–T036; public catalog/search remain Phase 4.
- [ ] T039 Add localized learner/operator/owner checkout, payment-confirmation, expiry, and cancellation states after T027/T028/T031 intended failures.
- [ ] T041 Re-run Phase 3a security, concurrency, ledger reconciliation, outbox and checkout-to-lesson tests; do not enable live flows until stated blockers are resolved.

## Phase 3b: Refunds, payouts, and MCQ practice

**Goal**: Operators adjudicate 14-day refund requests, record eligible monthly payouts, and enrolled learners use course/lesson MCQ practice. Phase 3b applies no usage-based refund eligibility rule.

**Independent test/deploy checkpoint**: Refund decisions and Paymob results are audited; sale reversal, fee allocation, payout maturity/minimum, and MCQ authorization pass. An operator cannot review their own application, course, refund, or payout. Question keys remain hidden until submission.

**Blocked on**: Phase 3a ledger/enrollment contracts; confirmed Paymob refund/fee allocation terms (OQ8/OQ17); legal/tax approval (OQ19).

### Tests first

- [ ] T029 [P] Add Phase 3b integer-piaster tests for refund reversal, fee allocation, payout, platform-top-up, and `teacher_debit_write_off` journals; verify sign convention, platform cash deficit coverage, each journal's zero sum, debit carry-forward/deduction from future earnings, post-payout exception debt for the full 40,000-piaster paid share plus fee allocation, two-person-approved configured write-off when no future earnings remain, and no repayment request to the teacher. Also test negative carry-forward, monthly payout eligibility for sales older than 14 days, configurable 200 EGP minimum, two-operator payout approval, and reconciliation; updates/deletes deny. Phase 3a sale, fee-settlement, and gateway-settlement journal tests are T081.
- [ ] T102 [P] Test a day-13 refund request decided on day 16 while payout is attempted: open hold blocks payout, rejection releases it, approval retains hold through provider completion, and fee allocation is applied exactly once; test post-payout exception debt and two-person write-off approval.
- [ ] T061 [P] Add tests for separate MCQ course-question/answer tables, owner-only authoring, active enrollment, pending/expired/cancelled/other/anonymous denials, hidden correct choice, server evaluation and idempotent retry. Test setup creates tables with RLS and no policies so allow tests fail for missing access policy.
- [ ] T067 [P] Add authorization tests for one-operator teacher approval/first-course review with no subject self-review; one refund decision by an operator distinct from requester, buyer, beneficiary, course owner/teacher, and payee; and two-person payout/write-off maker-checker where creator and approver differ and neither is payee/affected teacher.
- [ ] T072 [P] Add failing payout policy tests for monthly processing, matured-sale-only balances, configurable 200 EGP minimum, two-person maker-checker with distinct creators/approvers neither payee, and payouts OFF until first approved payout.

### Implementation after red evidence

- [ ] T037 Implement refund adjudication/Paymob processing after T029/T102 intended failures; enforce hold lifecycle and exact-once fee allocation. The operator may deny requests within 14 days for heavy use or repeated requests; no usage-based eligibility checks apply in Phase 3b. A usage-based rule may be researched after Phase 4 progress logging.
- [ ] T038 Implement append-only integer-piaster refund reversal, fee-allocation, payout, platform-top-up, and two-person-approved `teacher_debit_write_off` journals with reconciliation after T029/T067/T072/T102 intended failures. Carry teacher debits forward against future earnings and write off to platform expense only when the configured trigger applies and no future earnings remain; never request teacher repayment. Phase 3a implements sale/fee-settlement/gateway-payout-received journals. Operator records payouts monthly; only mature, unheld sales are eligible.
- [ ] T062 Implement the separate course-question authoring/projection/answer service after T061 fails; do not alter exam question/answer tables or migration 0024 trigger.
- [ ] T073 Implement monthly per-sale payout processing against mature, unheld sales and operator-configurable schedule/minimum, defaulting to 200 EGP, with two-person maker-checker approval, after T072/T102 intended failures are observed.
- [ ] T074 Add localized refund decision, payout, and MCQ practice states after T029/T061/T072 intended failures; preserve honest outcomes and existing authorization.
- [ ] T040 Verify English/Arabic, RTL/LTR, light/dark, responsive, keyboard/accessibility states for Phase 3a/3b and audit that screens do not imply unresolved refund or payout guarantees.
- [ ] T075 Draft the course-specific privacy/content policy for legal review before live launch; this documentation task does not block development.
- [ ] T076 Re-run Phase 3b refund, payout, MCQ authorization, concurrency, and ledger reconciliation tests; do not enable live refunds until stated legal/finance blockers are resolved.
## Phase 4: Real public catalog, search, lesson progress

**Goal**: Public visitors discover only real published courses through catalog/search; active learners resume lessons with private progress. Authenticated course detail, purchase entry, and learner lesson navigation were delivered in Phase 3a.

**Independent test/deploy checkpoint**: Catalog/search leak no draft/private fields, production shows no fixture record, live published data renders, and progress persists for the learner without granting exam access. Phase may deploy independently after Phases 1–3b meet the needed data contracts.

**Blocked on**: Phases 1–3b data/read contracts and approved public course-field policy; payment/legal gates before public purchase actions; decide whether and what progress is visible to owners; confirm 006 seed removal conditions and production source precedence.

### Tests first

- [ ] T042 [P] Add catalog/search tests for published-only projection, no private asset/payment/learner/operator columns, pagination, and localized empty/error states in `tests/unit/services/public-course-catalog.test.ts`.
- [ ] T043 [P] Add production-build/data tests proving 006 synthetic fixture never appears with live published courses or in production in `tests/unit/lib/public-course-seed-boundary.test.ts`.
- [ ] T044 [P] Add progress authorization/validation tests for active enrollment, wrong course/lesson, other learner, expired/cancelled enrollment, bounded position, and persistence after expiry in `tests/unit/services/course-progress.test.ts`.
- [ ] T105 [P] Add tests-first coverage for localized catalog/progress loading, empty, error, long-title and unavailable-media states in both languages and directions, theme modes, keyboard access, and no horizontal overflow.
- [ ] T045 Run focused tests against the current no-catalog service and record expected red results before integrating real catalog and progress.

### Implementation after red evidence

- [ ] T046 Add published-only public projection and catalog/search service over production courses after T042/T043 intended failures; keep private identifiers/metadata out of output.
- [ ] T047 Replace 006 preview fixture call in public home/search with eligible live published records after T042/T043 intended failures; remove the fixture only if 006 removal conditions are met (unset local flag, remove sole call, delete isolated fixture) and preserve a truthful empty state otherwise.
- [ ] T049 Add private lesson progress writes/reads with server-side enrollment and lesson relationship checks, server bounds, and no progress-to-exam authorization side effect after T044 intended failures.
- [ ] T050 Add bilingual localized loading, empty, error, long-title, and unavailable-media states after T042/T044/T105 intended failures. Reuse Manjam logo, semantic colors, theme/language providers, and responsive dashboard rules.
- [ ] T051 Run visual regression for English/LTR and Arabic/RTL, light/dark, wide/tablet/narrow widths; check keyboard focus, saved preference flows, and no horizontal overflow.
- [ ] T052 Re-run phase-4 catalog privacy, seed boundary, progress, and access-denial tests; inspect actual production response fixtures before deployment.

## Phase 5: Course-linked exams (future only)

**Purpose**: Course/lesson MCQ practice ships in separate course tables. Linking a course to an existing exam is future scope and requires a new approved spec/plan/tasks before coding.

- [ ] T053 Define course-to-exam links and existing exam attempt compatibility in a future spec; identify any required updates to the 001 exam security contract.
- [ ] T054 Before implementation, write failing tests proving course enrollment cannot bypass exam permission, timing, session, answer-key secrecy, or grading protections.
- [ ] T055 Preserve the decision that an already-started exam attempt may finish after course expiry; course-exam linkage remains future scope.

## Future Research: Automatic Plan Renewal (not in a delivery phase)

**Purpose**: Automatic recurring billing is future research only. Current plans, prices, paid-course and video-hour limits, commissions, one-month purchase, manual renewal, reminders, and teacher-plan-only grace period belong to Phases 1 and 3a.

- [ ] T056 Research Paymob recurring payment methods and wallet/token compatibility only after manual renewal ships; do not design or implement a subscription state machine now.
- [ ] T057 If recurring billing is later approved, add a new spec and failing tests before implementation.
- [ ] T058 Remain blocked until wallet/card support, legal consent, cancellation, and merchant terms are verified.

## Cross-phase sequencing and quality gates

- T001–T005, T059, T070, and T077 → T006–T013, T060, and T071; T014–T017, T064, and T086–T089 → T018–T025, with T079 → T018/T019/T080; T026–T031, T063, T065, T068, T078, T081, T082, and T085 → T032–T034, T036, T041, T048, T066, T069, T083, and T084; T029, T061, T067, and T072 → T037, T038, T062, T073, T074, and T076; T042–T045 → T046–T047 and T049–T052. T075 must be complete before live launch, not before development. T090/T091 red evidence: `evidence/phase-1-red.md`.
- Phase 1–2 tests use owner/non-owner checks only and do not depend on enrollment state. T032 first adds enrollment and outbox schema in Phase 3a. T026/T061 use test schema with RLS enabled and no policies; allowed-case tests must fail due to missing policy, then prove policy behavior. T063 deletion tests run after enrollment exists. T068 precedes T069, which precedes T066 reminder scheduling. T048 depends on payment/enrollment and protected grants, before Phase 4 catalog/search.
- Never implement payment confirmation or mutable balance before its failing tests. Never write an RLS migration before the corresponding denial probe exists and has failed against the absent policy/behavior.
- New `tests/unit` files that use `vi.mock`, `vi.doMock`, `vi.resetModules`, or replace module exports must be added to `mockedTests` in `vitest.config.mts` in the same implementation change. Preserve the 37-file inventory rule stated in AGENTS.md when relevant.
- Themed/directional UI requires visual regression snapshots in EN/LTR, AR/RTL, light, and dark before merge. Do not hardcode colors or add page-specific preference state.
- Complete Constitution XI maintainability review during each phase review and ensure implementation does not add a repository, abstraction, or architecture beyond the decisions justified in `plan.md`.
- Phase 5 tasks are a future planning checkpoint only. Do not implement them as pilot prerequisites or speculate on schema.

## FR-to-task traceability

| Requirement | Task IDs |
|---|---|
| FR-001 | T008, T059, T060, T092 |
| FR-002 | T002, T008 |
| FR-003 | T002, T006, T009, T063, T085 |
| FR-004 | T003, T009 |
| FR-005 | T002, T007 |
| FR-006 | T026, T036, T048 |
| FR-007 | T027, T032, T034, T082, T083, T098 |
| FR-008 | T028, T034, T036 |
| FR-009 | T015, T016, T020, T036 |
| FR-010 | T021, T023, T077, T103 |
| FR-011 | T027, T030, T033, T034, T097, T100 |
| FR-012 | T027, T033, T034, T097, T100 |
| FR-013 | T029, T034, T038, T081, T099, T101, T102 |
| FR-014 | T034, T038 |
| FR-015 | T028, T037, T074, T084 |
| FR-016 | T064, T079, T080, T086, T087, T088, T089, T093, T094, T095, T096, T104 |
| FR-017 | T034, T081, T099, T101 |
| FR-018 | T008, T012, T069 |
| FR-019 | T042, T043, T046, T047, T105 |
| FR-020 | T012, T024, T040, T051, T104, T105 |
| FR-021 | T014, T018, T019 |
| FR-022 | T004, T010, T011, T018, T019, T107, T108, T109, T110 |
| FR-023 | T006, T007, T029, T034 |
| FR-024 | T002, T064, T079, T080 |
| FR-025 | T059, T060, T077 |
| FR-026 | T061, T062 |
| FR-027 | T067, T072, T073, T090, T092, T102 |
| FR-028 | T001, T006, T007, T060, T090, T092 |
| FR-029 | T007, T008, T060 |
| FR-030 | T065, T066, T068, T069 |
| FR-031 | T029, T034, T038 |
| FR-032 | T072, T073 |

## Added-task phase and traceability updates

T090–T091 are Phase 1 tests; T092 implements them; T106 is the Phase 1 legal release gate. T093–T095 and T103–T104 are Phase 2 tests; T096 implements T093–T095, T021 implements T103, and T022 implements T104. T097–T099 are Phase 3a tests; T100–T101 implement them. T102 is a Phase 3b test implemented by T037, T038, and T073. T098 is implemented by T032/T034's enrollment constraints and activation behavior. T107 tests learner material access and T108 implements it after enrollment exists. T109 tests stale-material cleanup scheduling and T110 implements it. T105 is a Phase 4 test implemented by T050. These tests must show intended red results before their linked implementations.
