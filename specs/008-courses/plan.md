# Implementation Plan: Courses, Enrollment, and Teacher Plans

**Branch**: `008-courses` | **Date**: 2026-11-30 | **Spec**: [spec.md](./spec.md) | **Research**: [research.md](./research.md)

## Summary

Deliver the first release in four independently deployable slices: age/guardian registration, approved teacher authoring, private materials, and the free-course cap; owner-only video upload/playback; website-based manual payment, enrollment, learner playback, refunds, manual payouts, course/lesson question practice, and learner navigation; then public catalog/search and progress. The minimal authenticated course detail/purchase view and lesson navigation ship in Phase 3; catalog/search remain Phase 4. Course questions extend the existing question module with course-enrollment checks and its answer-secrecy rules; no parallel question system is planned. Course-exam linking stays future scope. Free/Pro/Ultra commission defaults are configurable at 20%/10%/5% and snapshotted per approved sale; plan prices remain open. Free-priced courses are capped at one per teacher and 5 video hours, with the hours cap operator-configurable. Plans limit video hours, not storage size. A single configurable per-file upload-size ceiling also applies to pilot files and is independent of plan limits.

The repository is a single Next.js/Supabase application. Add course records and server-checked operations alongside existing feature services and migrations. Use relationship-based ownership/enrollment authorization, with a separate server-controlled platform-operator capability. Use private Cloudflare R2 objects for materials and receipts and Bunny Stream for video, behind provider boundaries so provider identifiers do not become course-domain identity.

## Input and Repository Findings

- The requested 008 input files were absent from the checkout when planning began. They are now preserved in `spec.md` and `research.md` from the text supplied in the task/reply, without resolving the Open Questions.
- Migrations currently end at `0024_integrity_constraints.sql`. Migration `0001` defines legacy fixed roles and core exam/group data; `0017` cuts authorization to unified identity and relationships; `0021` drops `admin_id`; `0022` removes fixed roles; `0024` adds current integrity constraints. 007's model explicitly excludes courses. There are no production course, lesson, enrollment, payment, or plan tables and no course storage policies.
- Feature 006 established only public-home display behavior and a server-only local preview fixture. Its policy requires live public records to win and fixtures never to appear as production data. Feature 008 requires removing sample courses from public home/search when real published courses arrive. Existing copy includes disabled “Soon” course actions; update only the affected course entry points when their real destinations exist.
- Existing registration collects full name, email, and password; `signUp` sends those plus language/theme metadata, while the profile trigger stores only name and preferences. There is no age, guardian relationship, or consent evidence, and no under-15 account or under-18 publisher check.
- The existing question module is exam-scoped: `questions.exam_id` is required; `question-service.ts` CRUD functions take an exam ID; RLS authorizes exam owners. The student-safe `ExamQuestion` type omits `correct_choice` and `reference_answers`; the trusted exam-question function requires an authenticated learner's active, session-matched attempt and returns no keys, while answer validation/grading stays server-side. No course-enrollment question access path exists. Extend this module and its safe projection/submission path for course/lesson scope and active-enrollment checks; do not create a second question store or editor.
- No production course payment/refund/payout implementation exists. The first release needs website instructions, receipt submission, operator review, refunds, payouts, and append-only ledger entries. Keep manual-payment behavior behind a narrow boundary so a future gateway does not change enrollment or ledger rules.
- Existing Supabase patterns include private-schema helpers, `SECURITY DEFINER` operations with pinned empty `search_path`, explicit grants, relationship checks, and SQL security tests. Course authorization must follow the post-007 owner/membership model, not the obsolete role checks in migrations 0001–0003.
- Constitution XII allows a platform-level operator capability only when separate and server-controlled; it forbids treating it as an account role. Constitution XIII requires private media, short-lived access after a server-side enrollment/ownership check, and deny-by-default RLS.

No approved decision conflicts with the constitution. The age/guardian rules require a guardian relationship and consent evidence, not a fixed account role, to preserve Principle XII. Course-question delivery must preserve Principles II and X. Signup and question behavior described above is absent in existing code, so these are implementation gaps rather than existing behavior to rely on. Legal review remains a release gate for the age and refund rules.

## Technical Context

**Language/Version**: TypeScript 5, SQL (PostgreSQL), Node 22 tooling

**Primary Dependencies**: Next.js 16 App Router, React 19, Supabase SSR/JS, PostgreSQL, Supabase Storage/Auth; Bunny Stream; Cloudflare R2

**Storage**: Supabase PostgreSQL for domain state and ledger; private R2 bucket for course materials and receipts; Bunny Stream for video and renditions

**Testing**: SQL authorization/invariant probes, Vitest service and component suites, integration checks against local Supabase, visual regression for themed and directional screens, provider contract tests

**Target Platform**: Responsive web app; video playback on supported desktop/mobile browsers

**Project Type**: Existing single Next.js web application with Supabase database and Edge Functions

**Performance Goals**: Preserve the spec's targets: p95 video start under 3 seconds on a representative Egypt connection; 1,000 concurrent viewers is an unconfirmed target and is not a pilot acceptance gate until validated. Recheck provider and local resource limits before committing to it.

**Constraints**: English/Arabic, LTR/RTL, light/dark; learner minimum age 4 with the specified guardian-consent model; publishers at least 18 and approved; first-course review; no client-granted access; short-lived media access; server-time expiry; website manual payment; legal review before real learner/payment launch; plan prices and payout schedule/minimum remain open

**Scale/Scope**: First release phases 1–4 include course/lesson questions, manual refunds/payout records, and free-course caps. Exclude automatic gateway settlement, auto-renewal, ratings, reviews, and course-exam linking. Plan prices and subscription purchasing remain open.

### Phase boundaries and release contracts

| Phase | Deployable outcome | Independent release check | Blocked on |
|---|---|---|---|
| 1. Eligibility, approval, authoring, materials | Age/guardian-aware signup; learners under 4 denied; publishers at least 18 and approved; private authoring/materials; one free-priced course per teacher with configurable 5-hour cap | Tests cover age/consent paths, guardian watermark identity, publisher age/approval, and owner-only authoring/materials. Learner material access remains denied until Phase 3 enrollment exists. | Legal review of age/consent rules and evidence/retention; approval intake and first operator provisioning; R2 bucket; configured per-file upload size; pre-pilot terms/privacy/content policy. |
| 2. Video | Owner-only upload/processing and protected playback, watermark, no video download; enforce per-file size | Owner playback succeeds; non-owner/anonymous and unfinished video deny; signed-token/HLS expiry and provider trial evidence pass. Learner-state tests wait until Phase 3 enrollment schema. | Phase 1 owner/approval contracts and upload limit; Bunny trial and validation of watermark, segment expiry, network, and bounded revoke time. |
| 3. Manual website payment, learner access, questions, refunds, payouts | Instructions, receipt upload, operator decision, enrollment/expiry/cancellation, learner detail/purchase/navigation/playback, enrolled course/lesson questions, policy-based refund and manual payout entries, append-only ledger | Pending grants no access; approval snapshots price/duration/commission and creates one enrollment; active enrollment grants media/question access; pending/expired/cancelled/unauthorized requests deny; question keys stay server-side until submission; refunds follow policy after legal signoff; refunds and payouts append ledger entries. Request-to-lesson/question journey works without catalog/search. | Phases 1–2; payment receiving account/instructions and transfer-reference format; legal/finance review; commission configuration; age/consent gates. Gateway remains disabled in first release. |
| 4. Public catalog, search, progress | Real published courses replace synthetic public listings; public detail/search and lesson progress | Public projection exposes published fields only; no production fixture; progress persists; bilingual/theme/direction/responsive review passes. | Phases 1–3 and approved public disclosure/content policy. |
| 5. Course-linked exams (future) | Authorized links from course/lesson to existing exams | Future spec/tests preserve existing exam access and attempt rules. | Define linkage; do not weaken exam session, timing, or grading protections. |
| 6. Teacher plan subscriptions (future) | Plan prices and paid subscription management; first-release commission snapshots and manual payouts already exist | Future spec and test-first contracts. | Plan prices and Free/Pro/Ultra video-hours/viewing limits; tier assignment; payout schedule/minimum; legal/tax and downgrade semantics. |

Every phase is additive and must be safe to deploy with that phase's user-facing entry points disabled until its migration, denial tests, provider setup, and operational checklist pass. Later phases must not be prerequisites for earlier phase behavior. Feature flags or route gating should reuse an established repository mechanism if one exists; do not add a generic flag framework just for this feature.

## Security and Trust Design

1. **Platform operator capability**: Represent operator authority separately from user identity and course ownership (for example, a private capability relation keyed to the authenticated profile). It is server-managed only: no profile role, client-writable grant, self-service promotion, or client-provided operator ID. Every operator action checks `auth.uid()` against the current server-controlled capability at the operation boundary and is audited. Bootstrap/provisioning of the first operator is unresolved and blocks operator-dependent pilot release.
2. **Teacher approval**: Store approval state and reviewer/reason/timestamps as server-controlled state. Course creation, submission, first-course review, publication, and subsequent direct publishing must be checked server-side against approval and course history. Client display state is informational only. The exact request-to-approval intake and review interface is not defined by the spec and is a Phase 1 clarification.
3. **Deny-by-default data access**: Enable RLS on every new table. Start with no policies; add explicit narrowly-scoped owner, active-enrollment, or operator access. Private internal tables and sensitive columns are not exposed through broad table reads. Test anonymous, unrelated, non-owner, pending, expired, cancelled, and revoked callers, plus authorized owner/learner/operator cases. Never trust caller-supplied `owner_id`, learner ID, status, price, end time, approval, or payment result.
4. **Private media, questions, and short-lived access**: Materials, covers if not intentionally public, and receipts use private storage. Phase 1 grants material access only to owners; Phase 3 adds learner grants after enrollment schema and tests exist. Phase 2 video is owner-only; Phase 3 adds active learners. For course/lesson questions, first check ownership or active enrollment server-side, then return only the safe question projection; never include correct choices or reference answers before submitted answers are evaluated on the server. Extend the existing question module, answer function, and secrecy tests; do not add parallel question storage or CRUD. Enforce one operator-configured maximum file size, independent of plans. Keep provider URLs/keys private; video has no download path. Under-15 playback uses guardian email in the visible watermark.
5. **Server-time expiry**: Database/server time is the only authority for payment approval, enrollment start/end, access checks, and token issuance. Finite enrollment is active only when `starts_at <= now()` and `ends_at > now()` and status permits access; unlimited is represented explicitly. Current offer changes cannot mutate enrollment price/duration snapshots. Playback tokens remain short-lived so expiry/cancellation revokes later segment access within the validated bound; the exact bound needs evidence.
6. **Manual website payments and append-only ledger**: The learner sees website instructions and uploads a transfer reference/receipt; only an operator-checked server operation approves/rejects. Keep this manual path behind a small payment boundary so future gateway events can feed the same approval/enrollment/ledger rules; no gateway settlement ships in the first release. Approval atomically records the payment and enrollment and snapshots the effective configurable commission (Free 20%, Pro 10%, Ultra 5%), rate/amount, teacher share, source, and configuration. Ledger rows cannot be updated/deleted; refunds and payouts are operator-recorded compensating entries. Receipt reads are limited to the submitter and operator. Duplicate references are normalized, flagged, and cannot be approved twice.
7. **Refunds and payout records**: Refund eligibility is the spec's 14-day/<20%-watched/no-download condition, plus course removal or owner cancellation without learner violation. Legal review must approve this rule before live payment/refund processing. The operator records an approved refund and teacher payout as append-only ledger entries in the first release. Payout schedule and minimum remain open; manual recording must not imply a schedule or threshold.
8. **Age and privacy**: Enforce the approved minimum age and consent rules on trusted account/course operations; publisher age must be at least 18 as well as approved. Record guardian consent/account relationship without representing guardian or learner as fixed product roles. Guardian email on under-15 video watermarks is required by product decision but must pass legal/privacy review before launch. Do not log receipt contents or provider signing secrets; secret keys remain server-only.

## Constitution Check

- **I. Server is sole source of truth — PASS, design gate**: ownership, approval, payment, cancellation, expiry and media access are checked on trusted server/database operations. No action is authorized by a client-only flag.
- **II. Grading criteria isolation — PASS, required for first release**: course practice uses a safe projection and server-side answer evaluation. Correct choices/reference answers are not readable before submission; course enrollment is an additional access condition.
- **III. Exam defense in depth — PASS**: course enrollment cannot implicitly grant course-linked exam access. Any later exam link needs its own approved relation and must retain attempt/session/time rules.
- **IV. Data integrity and resilience — PASS, design gate**: transaction/idempotency tests cover payment approval, enrollment uniqueness, expiry, and ledger balancing. Provider processing failures remain visible states, not publishable assets.
- **V. Notification reliability — N/A for pilot**: no new notification delivery channel is specified; status is in-product.
- **VI. Cost-conscious scaling — PASS with operational gate**: meter video hours and delivered viewing per teacher/provider according to the agreed plan dimensions; track provider storage for cost operations, not as a teacher-plan tier. The 1,000-viewer target is unconfirmed; validate before capacity promises. No mandatory enterprise DRM spend is assumed.
- **VII. Simplicity — PASS with approved first-release scope**: reuse the existing question module, use website-based manual payments, and record refunds/payouts directly in the required append-only ledger. No gateway settlement, broad role system, or speculative plan subscription flow is added.
- **VIII. Strict TDD — REQUIRED**: each logic/security task in phases 1–4 starts with a test that is run and observed failing before implementation. RLS denial coverage is mandatory. UI changes require visual regression across EN/LTR, AR/RTL, light and dark.
- **IX. Bilingual/theme adaptive — REQUIRED**: all new visible copy is translated in English and Arabic; use existing preference/theme providers and Manjam semantic tokens. No per-screen preference state or hardcoded colors.
- **X. Automated grading integrity — PASS, applicable to supported essay questions**: any course/lesson essay question uses the existing server-side grading behavior and audit requirements; course access adds an active-enrollment check and does not expose grading criteria.
- **XI. Maintainability/SOLID — PASS, see review below**.
- **XII. Unified identity/no fixed roles — PASS with boundary**: learner and owner are relationship-derived. Operator is a separate server-controlled capability, never a user-facing role. Teacher approval is an authorization attribute/capability with explicit scope, not a fixed learner/teacher identity role.
- **XIII. Protected course content — REQUIRED**: private buckets and deny-by-default RLS; only short-lived access after server-side enrollment/ownership checks.

**Gate result**: No constitution conflict is identified. Planning alignment passes subject to legal review of age/consent and refunds, remaining open commercial/operational questions, and Principle VIII proof-before-implementation gates. No constitution amendment is proposed.

## Maintainability and Design Review

- **Responsibilities and boundaries**: Keep course/lesson, enrollment/payment, ledger, age/guardian consent, question, and progress rules in focused operations. Routes/components handle presentation, not authorization. Extend the existing question module's question scope and trusted answer path instead of adding a second question system. Represent guardian relationships without an account-role flag. Use a narrow video-provider adapter and a small manual-payment boundary; the latter is justified by the approved future gateway requirement, while the manual provider remains the only first-release implementation. Keep the upload-size setting as one operator-controlled value, not a quota framework.
- **SOLID review**: SRP separates course authoring, enrollment/payment, ledger, age/consent, question access, and media delivery where responsibilities differ. OCP supports the replaceable video provider and the explicitly requested future payment gateway; do not create a generic plugin framework. Keep provider contracts small (upload/status/playback and manual payment instruction/receipt/review). Payment adapter implementations must honor the same approval and ledger invariants. Question code remains one module with scope-specific authorization; interfaces do not duplicate exam question types or answer rules.
- **Dependency direction**: UI/server actions call validated services; services use authenticated Supabase/database operations and provider adapters; database operations enforce ownership, operator capability, enrollment state, and transaction boundaries. Provider SDKs never call UI or define domain authorization. The browser receives only display metadata and short-lived playback/material grants.
- **Patterns and alternatives**: Keep the video adapter because provider replaceability is explicit. Add only a narrow payment boundary because a future gateway is an approved requirement; direct manual-payment calls throughout enrollment/ledger would make the later integration cross-cutting. Do not add a generic payment framework or gateway SDK now. Reuse the existing question module rather than a parallel question service/table because question format, authoring, and answer secrecy already exist; extend course/lesson association and enrollment authorization. Use an append-only ledger and transactional database operations for atomic approval/refund/payout posting; mutable balances and separate client calls cannot provide the required auditability/idempotency. The one upload limit requires no general quota abstraction.
- **Scope and complexity**: Build first-release phase 1–4 paths. Course-linked exams and plan purchasing/prices stay future/open; preserve existing exam/group routes and authorization. Add no fixed account role or parallel question/language/theme mechanism. Do not treat legal review as completed.

## Project Structure

### Documentation (this feature)

```text
specs/008-courses/
├── spec.md
├── research.md
├── plan.md
├── data-model.md
├── contracts/
│   └── courses-pilot.md
├── quickstart.md
└── tasks.md
```

### Source Code (planned; paths to be reconciled with repository conventions during implementation)

```text
src/app/
├── dashboard/teaching/courses/       # owner authoring, approval status, material/video workflows
├── dashboard/learning/courses/       # enrolled learner course and progress views
└── courses/                          # public catalog, search, and course detail
src/lib/services/
├── course-service.ts                 # ownership and authoring rules
├── course-enrollment-service.ts      # requests, codes, active access, expiry
├── course-payment-service.ts         # pending receipt and operator decisions
├── course-ledger-service.ts          # append-only reads and reconciliation
├── course-material-storage.ts        # scoped private R2 grants
└── video-provider/                   # stable provider contract and Bunny adapter
src/locales/{en,ar}.json
supabase/migrations/0025_*.sql         # next migration number, confirm at implementation time
supabase/tests/008-courses/            # RLS, RPC, transaction, and catalog contracts
tests/unit/services/                   # service contract coverage
tests/visual/                          # four locale/theme combinations and responsive states
```

**Structure Decision**: Extend the existing Next.js App Router, shared providers, service conventions, Supabase migrations, and SQL security-test layout. Confirm current repository state before implementation. Do not treat path examples as permission to change existing unrelated navigation or route behavior.

## Operational Accounts, Configuration, and Cost

Costs below are USD vendor list rates checked 2026-11-30, excluding tax, currency conversion, existing Supabase/app hosting, wallet transaction costs, and usage that depends on the still-open plan limits. Recheck when opening paid accounts. Sources: [Bunny Stream pricing](https://bunny.net/pricing/stream/), [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/), [Cloudflare Stream alternative pricing](https://developers.cloudflare.com/stream/pricing/).

| Phase | Accounts and when | Server-only configuration to add when needed | Monthly cost model |
|---|---|---|---|
| 1 | Existing Supabase project; create Cloudflare account and R2 bucket before private material upload reaches shared testing. No Bunny account yet. | Existing Supabase URL/anon key; service credential remains server-only. R2: `R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_S3_ENDPOINT`. Never prefix secrets with `NEXT_PUBLIC_`. | R2 Standard: first 10 GB-month and included operation quotas are free; then $0.015/GB-month, $4.50/million Class A, $0.36/million Class B; egress is free. For receipts/materials, usage is not yet known. |
| 2 | Open Bunny account and begin its 14-day no-card trial only when Phase 2 starts. Create a private Stream library and configure allowed domains/token authentication. | `BUNNY_STREAM_LIBRARY_ID`, `BUNNY_STREAM_API_KEY`, `BUNNY_STREAM_TOKEN_AUTH_KEY`, and configured playback hostname; all server-only except non-secret public hostname where required by player. | Trial for 14 days; afterward $1 monthly minimum. Storage starts at $0.01/GB; standard MENA delivery $0.06/GB, volume network starts $0.005/GB. Encoding/player/security features shown as included. Actual total depends on video GB and playback GB. Enterprise DRM ($99/library/month plus license fees) is optional and not assumed. |
| 3 | Set up platform-owned wallet/InstaPay collection accounts and operator access before accepting transfer requests. Confirm the selected accounts can legally receive/settle learner payments. No gateway account. | Reuse R2/Bunny. Configure payment instructions as server-controlled data, not client constants. No provider payment secret. Existing Supabase service credential must never be sent to a browser. | No gateway subscription in pilot. Wallet/provider fees and settlement charges are unknown and blocked on selected account terms. Bunny/R2 usage continues. |
| 4 | No new paid account. Verify production Bunny and R2 billing/alerts before public catalog and progress release. | Existing server-only R2/Bunny keys; public catalog reads must not receive signing credentials. Add provider usage/alert configuration only after limits and thresholds are decided. | R2/Bunny remain usage-based; cost scales with material storage/requests and video storage/delivery. No reliable fixed total until pilot usage and plan limits are known. |
| 5 (future) | No new account specified. | Reuse existing exam authorization and database. | Course/lesson questions are first release; future exam links add no specified provider fee. |
| 6 (future) | No new account specified; paid teacher-plan subscription management is future scope. | First-release commission configuration and manual payout records already exist. | No new vendor fee specified. Plan prices, final usage limits, payout schedule, and minimum remain open. |

`R2_*` and `BUNNY_*` names above are planning examples; reconcile against the repository's env validation and deployment secret manager during implementation. The existing application already has Supabase configuration; do not duplicate its keys. Monthly cost remains unbounded by design until plan limits and allowances are decided.

## Open Questions and Phase Blockers

Do not resolve these in implementation without an approved spec update:

1. **Plan prices, tier assignment, and allowances**: Plan prices, Free/Pro/Ultra video-hours and viewing limits, and how a teacher's tier is assigned or changed remain open. Commission defaults are approved at 20%/10%/5%; they are not open. The one-free-course/5-configurable-hour cap is separate from teacher plan limits. Storage size is not a plan dimension.
2. **Payout schedule/minimum**: Not decided. The operator may record payouts in the first release, but recording must not imply a schedule or threshold.
3. **Age verification and consent evidence**: Age and consent rules are approved product policy, but legal review is pending. Exact verification and evidence/retention stay open and gate real learner launch.
4. **Tax/legal status of platform collection**: Accountant review required; blocks accepting money and pilot launch.
5. **Terms, privacy, content ownership**: Required before pilot. Blocks public enrollment/pilot launch and must explain receipt/consent retention, guardian email watermark, teacher content rights, cancellation/refund status, and provider processing.

Additional spec gaps to clarify without silently choosing behavior: (a) how teachers request and receive initial approval; (b) how the first platform operator is securely provisioned; (c) how the “first course reviewed, later courses publish directly” rule interacts with any future re-review/suspension; (d) exact short expiry bound and guardian email watermark behavior in Bunny; (e) whether a zero-priced course enrollment needs operator approval; (f) whether unlimited access is affected by course takedown; (g) what “attempt may finish after course expiry” means for existing exam rules; (h) exact access-duration units/calendar arithmetic; (i) operator audit retention and receipt/consent retention or deletion; and (j) accepted manual transfer reference format and collision handling.
