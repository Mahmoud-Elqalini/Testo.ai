# Implementation Plan: Courses, Enrollment, and Teacher Plans

**Branch**: `008-courses` | **Date**: 2026-11-30 | **Spec**: [spec.md](./spec.md) | **Research**: [research.md](./research.md)

## Summary

Deliver the pilot in four independently deployable slices: approved teacher authoring and private materials; owner-only Bunny Stream upload and playback; manually approved payments, enrollments, learner playback/access, expiry, cancellation, and append-only money records; then a real public catalog/search and lesson progress. A minimal authenticated course detail/purchase view and enrolled learner lesson navigation ship in Phase 3 so payment and playback work end to end; public catalog/search remain Phase 4. Phases 5 (practice questions and course-linked exams) and 6 (teacher plans and payout operations) are outlined only. The pilot uses one default plan with commission configured for operations; plan tier values remain unset until the spec's open questions are answered. A single configurable per-file upload-size ceiling applies in the pilot and is not a plan tier or storage quota; its value must be set by the operator before uploads are enabled.

The repository is a single Next.js/Supabase application. Add course records and server-checked operations alongside existing feature services and migrations. Use relationship-based ownership/enrollment authorization, with a separate server-controlled platform-operator capability. Use private Cloudflare R2 objects for materials and receipts and Bunny Stream for video, behind provider boundaries so provider identifiers do not become course-domain identity.

## Input and Repository Findings

- The requested 008 input files were absent from the checkout when planning began. They are now preserved in `spec.md` and `research.md` from the text supplied in the task/reply, without resolving the Open Questions.
- Migrations currently end at `0024_integrity_constraints.sql`. Migration `0001` defines legacy fixed roles and core exam/group data; `0017` cuts authorization to unified identity and relationships; `0021` drops `admin_id`; `0022` removes fixed roles; `0024` adds current integrity constraints. 007's model explicitly excludes courses. There are no production course, lesson, enrollment, payment, or plan tables and no course storage policies.
- Feature 006 established only public-home display behavior and a server-only local preview fixture. Its policy requires live public records to win and fixtures never to appear as production data. Feature 008 requires removing sample courses from public home/search when real published courses arrive. Existing copy includes disabled “Soon” course actions; update only the affected course entry points when their real destinations exist.
- Existing Supabase patterns include private-schema helpers, `SECURITY DEFINER` operations with pinned empty `search_path`, explicit grants, relationship checks, and SQL security tests. Course authorization must follow the post-007 owner/membership model, not the obsolete role checks in migrations 0001–0003.
- Constitution XII allows a platform-level operator capability only when separate and server-controlled; it forbids treating it as an account role. Constitution XIII requires private media, short-lived access after a server-side enrollment/ownership check, and deny-by-default RLS.

## Technical Context

**Language/Version**: TypeScript 5, SQL (PostgreSQL), Node 22 tooling

**Primary Dependencies**: Next.js 16 App Router, React 19, Supabase SSR/JS, PostgreSQL, Supabase Storage/Auth; Bunny Stream; Cloudflare R2

**Storage**: Supabase PostgreSQL for domain state and ledger; private R2 bucket for course materials and receipts; Bunny Stream for video and renditions

**Testing**: SQL authorization/invariant probes, Vitest service and component suites, integration checks against local Supabase, visual regression for themed and directional screens, provider contract tests

**Target Platform**: Responsive web app; video playback on supported desktop/mobile browsers

**Project Type**: Existing single Next.js web application with Supabase database and Edge Functions

**Performance Goals**: Preserve the spec's targets: p95 video start under 3 seconds on a representative Egypt connection; 1,000 concurrent viewers is an unconfirmed target and is not a pilot acceptance gate until validated. Recheck provider and local resource limits before committing to it.

**Constraints**: English/Arabic, LTR/RTL, light/dark; only approved teachers; first-course review; no client-granted access; short-lived media access; server-time expiry; no card gateway in pilot; no resolved values for open plan/refund/payout questions

**Scale/Scope**: Pilot phases 1–4 only; no ratings, reviews, online gateway, auto-renewal, plans UI, practice questions, or course-exam linking in the pilot. The spec leaves unresolved whether the P1 US1 lesson-authoring practice-question requirement is retained or deferred; do not implement that scope until clarified.

### Phase boundaries and release contracts

| Phase | Deployable outcome | Independent release check | Blocked on |
|---|---|---|---|
| 1. Approval, authoring, materials | Operator-controlled teacher approval; private course/lesson drafts; safe Markdown; private material upload/download controls; first-course review workflow; owner-only material access | Run the focused phase-1 security, authorization, validation, storage, and bilingual visual suites. Confirm an unapproved teacher cannot create; owner can manage own draft/materials; unrelated users cannot see them; material URLs are private and short-lived. No learner material access is tested or released before enrollment exists. | Decide teacher approval request/intake path and bootstrap/provisioning of the first operator; select/purchase R2 account; set the configurable per-file upload-size limit; settle required pre-pilot terms, privacy, and content ownership policies before real teacher content/learner use. |
| 2. Video | Upload/processing status and owner-only protected playback for ready lesson videos, with viewer watermark and no video download action | Provider contract and Phase 2 authorization checks prove owner playback; anonymous/unrelated callers and unfinished videos are denied; signed/token access expires; HLS segments fail after expiry; Egypt/mobile performance trial recorded. Learner playback checks wait for Phase 3 enrollment schema and tests. | Phase 1 owner/approval contracts and configured per-file upload-size ceiling; start Bunny trial only at phase start; verify watermark capability and short-lived token expiry covers HLS segments; approve the cost/region/network choice based on trial evidence. |
| 3. Manual payment and access | Payment requests/receipts, operator decision, enrollment/code grants, time-bounded access, owner cancellation/refund review, learner course detail/purchase entry and lesson navigation, audit trail and append-only ledger | Test pending grants no access; approval grants once with submission price/duration and commission snapshots; duplicate reference cannot be approved twice; active enrollment grants learner material/video access while pending/expired/cancelled states deny; expiry uses database/server time; cancellation denies immediately and opens review; ledger balances reconcile. Complete the authenticated purchase-to-lesson journey without public catalog/search. | Phases 1–2; wallet/InstaPay account and actual fees; configure but do not hard-code the effective commission; define learner-facing refund terms and payout treatment; resolve minors, legal/tax status, and pilot policies. |
| 4. Catalog, search, progress | Real published courses replace synthetic public listings; public detail/search and lesson progress available | Public/API response contains only published fields; no preview fixture in production; direct private URLs still deny unauthorized access; learners resume progress; visual review across English/Arabic, light/dark, desktop/mobile. | Phases 1–3 deployed; public course disclosure/content review policy; resolve age/consent and legal/terms gates before public paid enrollment. No new fixed vendor account beyond R2/Bunny. |
| 5. Practice and course exams (outline) | Lesson/course MCQ practice and authorized links to existing exams | Future spec and test-first contracts required; prove answer-key secrecy and course enrollment access cannot bypass existing exam policy. | Define scoring/attempt behavior; update 001 exam access design without weakening its invariants; approve expanded scope and migration plan. |
| 6. Plans, usage limits, payouts (outline) | Free/Pro/Ultra configuration, usage accounting, teacher earnings and recorded payouts | Future spec and test-first contracts required; reconcile usage and ledger totals. | Open Question 1 plan values/commission; Question 3 payout schedule/minimum; refund rules and legal/tax model; operator configuration and downgrade semantics. |

Every phase is additive and must be safe to deploy with that phase's user-facing entry points disabled until its migration, denial tests, provider setup, and operational checklist pass. Later phases must not be prerequisites for earlier phase behavior. Feature flags or route gating should reuse an established repository mechanism if one exists; do not add a generic flag framework just for this feature.

## Security and Trust Design

1. **Platform operator capability**: Represent operator authority separately from user identity and course ownership (for example, a private capability relation keyed to the authenticated profile). It is server-managed only: no profile role, client-writable grant, self-service promotion, or client-provided operator ID. Every operator action checks `auth.uid()` against the current server-controlled capability at the operation boundary and is audited. Bootstrap/provisioning of the first operator is unresolved and blocks operator-dependent pilot release.
2. **Teacher approval**: Store approval state and reviewer/reason/timestamps as server-controlled state. Course creation, submission, first-course review, publication, and subsequent direct publishing must be checked server-side against approval and course history. Client display state is informational only. The exact request-to-approval intake and review interface is not defined by the spec and is a Phase 1 clarification.
3. **Deny-by-default data access**: Enable RLS on every new table. Start with no policies; add explicit narrowly-scoped owner, active-enrollment, or operator access. Private internal tables and sensitive columns are not exposed through broad table reads. Test anonymous, unrelated, non-owner, pending, expired, cancelled, and revoked callers, plus authorized owner/learner/operator cases. Never trust caller-supplied `owner_id`, learner ID, status, price, end time, approval, or payment result.
4. **Private media and short-lived access**: Materials, covers if not intentionally public, and receipts use private storage. Phase 1 grants material access only to the owner; Phase 3 adds learner grants after enrollment tests and schema exist. Bunny Stream uses private-library/token/domain controls; Phase 2 playback is owner-only, and Phase 3 adds actively enrolled learners after enrollment is available. Tokens are short lived and access to manifests and segments is validated. Enforce one operator-configured maximum size per uploaded file in the pilot; it is independent of teacher plans and storage quotas, and uploads stay disabled until a value is configured. Provider URLs/keys do not become public course fields. Video has no download path. A visible viewer-email watermark is required by spec; do not claim that it prevents screen recording or guarantees identity if provider behavior does not prove it.
5. **Server-time expiry**: Database/server time is the only authority for payment approval, enrollment start/end, code expiry, access checks, and token issuance. Finite enrollment is active only when `starts_at <= now()` and `ends_at > now()` and status permits access; unlimited is represented explicitly. A change of current course price/duration cannot mutate existing enrollment snapshots. Playback tokens remain short-lived so expiry/cancellation revokes subsequent segment access within the validated bound; the exact bound needs acceptance evidence.
6. **Payments and append-only ledger**: A submitted receipt creates only a pending request. Only an operator-checked server operation approves/rejects; approval is idempotent and atomically records an enrollment and immutable sale/commission entries. Persist the exact EGP amount, effective commission rate/amount, teacher share, source, and configuration snapshot used at approval. Ledger rows cannot be updated/deleted by app users or ordinary application operations; adjustments, refunds, and payouts are compensating entries referencing prior entries. Receipt reads are limited to submitter and operator. Payment references are normalized/unique enough to prevent duplicate approval, with collisions flagged and audited. No card provider or client-settled payment is in scope.
7. **Cancellation and refund review**: Owner cancellation requires a reason, is an audited status transition, and blocks new access immediately; a paid cancellation opens a refund review. Do not automatically issue or calculate refunds until Open Question 2 is decided. Refund eligibility/time/window and payout minimum/schedule stay configurable. Do not let an undefined refund rule silently authorize or deny a refund.
8. **Safe content and privacy**: Render Markdown through a safe allowlist/sanitizer; titles permit inline formatting only. Email watermark exposure is a user-visible PII choice requiring the unresolved minor/privacy/legal decisions before pilot. Do not log receipt contents or provider signing secrets. Secret keys remain server-only and absent from bundles.

## Constitution Check

- **I. Server is sole source of truth — PASS, design gate**: ownership, approval, payment, cancellation, expiry and media access are checked on trusted server/database operations. No action is authorized by a client-only flag.
- **II. Grading criteria isolation — PASS**: practice/exam work is deferred. Phase 5 must reuse exam-safe projections and cannot expose answers or rubrics.
- **III. Exam defense in depth — PASS, phase 5 gate**: course enrollment cannot implicitly grant exam access in phases 1–4. Course-exam authorization needs a separate approved relation and must retain attempt/session/time rules.
- **IV. Data integrity and resilience — PASS, design gate**: transaction/idempotency tests cover payment approval, enrollment uniqueness, expiry, and ledger balancing. Provider processing failures remain visible states, not publishable assets.
- **V. Notification reliability — N/A for pilot**: no new notification delivery channel is specified; status is in-product.
- **VI. Cost-conscious scaling — PASS with operational gate**: meter video hours and delivered viewing per teacher/provider according to the agreed plan dimensions; track provider storage for cost operations, not as a teacher-plan tier. The 1,000-viewer target is unconfirmed; validate before capacity promises. No mandatory enterprise DRM spend is assumed.
- **VII. Simplicity — PASS**: no payment gateway, broad role system, or plan framework beyond concrete plan records/configuration. Plans and payout UI are phase 6 only.
- **VIII. Strict TDD — REQUIRED**: each logic/security task in phases 1–4 starts with a test that is run and observed failing before implementation. RLS denial coverage is mandatory. UI changes require visual regression across EN/LTR, AR/RTL, light and dark.
- **IX. Bilingual/theme adaptive — REQUIRED**: all new visible copy is translated in English and Arabic; use existing preference/theme providers and Manjam semantic tokens. No per-screen preference state or hardcoded colors.
- **X. Automated grading integrity — N/A for phases 1–4**: practice questions and course exam links are phase 5, requiring a separate re-check before work.
- **XI. Maintainability/SOLID — PASS, see review below**.
- **XII. Unified identity/no fixed roles — PASS with boundary**: learner and owner are relationship-derived. Operator is a separate server-controlled capability, never a user-facing role. Teacher approval is an authorization attribute/capability with explicit scope, not a fixed learner/teacher identity role.
- **XIII. Protected course content — REQUIRED**: private buckets and deny-by-default RLS; only short-lived access after server-side enrollment/ownership checks.

**Gate result**: Planning alignment passes subject to the listed pre-pilot decisions and the Principle VIII proof-before-implementation gates. No constitution amendment is proposed.

## Maintainability and Design Review

- **Responsibilities and boundaries**: Keep course, lesson, enrollment, payment request, ledger, approval, the upload-size setting, and progress rules in focused service/domain operations and database constraints. Routes/components handle presentation and call those operations; they do not implement authorization. The upload-size setting is one operator-controlled value, not a plan/quota framework. A narrow media-provider boundary translates stable course video asset IDs to Bunny operations. A separate material-storage boundary issues scoped R2 access. Operator workflows call the same checked operations as any other caller, with server capability checks. SQL owns atomic invariants where multiple records must change together.
- **SOLID review**: SRP is served by separating catalog/authoring, enrollment/payment, immutable ledger, and provider adapters where actual responsibilities differ. OCP is applied only to the concrete replaceable video provider required by FR-021; avoid a general plugin system. LSP matters for the video adapter contract: any future provider must preserve upload state, readiness, token expiry, privacy, and no-download semantics. ISP favors small upload/status/playback contracts rather than one all-purpose provider interface. DIP keeps course and enrollment rules independent from Bunny/R2 clients; adapters are infrastructure leaves. UI remains dependent on existing shared translation/theme/navigation boundaries.
- **Dependency direction**: UI/server actions call validated services; services use authenticated Supabase/database operations and provider adapters; database operations enforce ownership, operator capability, enrollment state, and transaction boundaries. Provider SDKs never call UI or define domain authorization. The browser receives only display metadata and short-lived playback/material grants.
- **Patterns and alternatives**: Use a provider adapter only for video because provider replaceability is explicit in FR-021 and Bunny IDs/security behavior must not leak into durable course rows. The simpler direct Bunny calls in domain services would make provider migration cross-cutting, so they are insufficient. Do not use a generic repository, event bus, CQRS, or generalized payment strategy for the single manual payment provider. Use an append-only ledger because FR-013 requires auditable corrections and balance reconstruction; mutable balance columns alone are the simpler alternative but cannot explain/refute historical corrections. Use transactional database operations for approval/enrollment/ledger idempotency because a partial grant is unsafe; separate client calls are insufficient. For materials, direct service calls behind a small storage boundary are sufficient; no multi-provider abstraction is required by this feature.
- **Scope and complexity**: Build only phase 1–4 pilot paths. Keep phases 5–6 as future boundaries, avoid speculative exam-link or plan logic, and do not select unresolved values. Preserve all existing exam/group routes and relationships. Add no new account role or parallel language/theme mechanism.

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
| 5 (outline) | No new account specified. | Reuse existing database and authorization credentials. | No new recurring provider cost is specified; any practice/exam compute or storage usage needs measurement in its future spec. |
| 6 (outline) | No new account specified; operator plan-management and payout operations are required. | Server-only plan/commission and payout configuration; exact variable names should be set only after approved design. | No new vendor fee specified. Plan values, payout schedule, minimum, refund accounting, and commission remain open. |

`R2_*` and `BUNNY_*` names above are planning examples; reconcile against the repository's env validation and deployment secret manager during implementation. The existing application already has Supabase configuration; do not duplicate its keys. Monthly cost remains unbounded by design until plan limits and allowances are decided.

## Open Questions and Phase Blockers

Do not resolve these in implementation without an approved spec update:

1. **Plans, limits, commission, and prices**: Leave Free/Pro/Ultra video-hours allowance, viewing limit, commission, and prices unset/configurable; the pilot's one default plan and manually applied commission are operational configuration, not constants. Storage size is not a plan dimension. Blocks final configuration and Phase 6.
2. **Refund rules**: Time window and watched-content limit are not decided. Blocks learner-facing refund terms and actual refund determinations; Phase 3 may create a review record only.
3. **Payout schedule/minimum**: Not decided. Blocks scheduled/threshold payouts in Phase 6; a pilot's manual payout recording must not imply a schedule or minimum.
4. **Under-18 learners and consent**: Not decided. Blocks accepting learners if the legal/policy outcome requires safeguards; must be answered before real learner pilot.
5. **Tax/legal status of platform collection**: Accountant review required; blocks accepting money and pilot launch.
6. **Terms, privacy, content ownership**: Required before pilot. Blocks public enrollment/pilot launch, and must explain receipt retention, email watermark, teacher content rights, cancellation/refund status, and provider processing.

Additional spec gaps to clarify without silently choosing behavior: (a) how teachers request and receive initial approval; (b) how the first platform operator is securely provisioned; (c) how the “first course reviewed, later courses publish directly” rule interacts with any future re-review/suspension; (d) exact short expiry bound for active HLS playback and how email watermark is rendered by Bunny; (e) free-course enrollment approval path; (f) whether unlimited access is affected by course takedown; (g) what “attempt may finish after course expiry” means for existing exam rules; (h) exact access-duration units/calendar arithmetic; (i) required operator audit retention and receipt retention/deletion; (j) accepted manual transfer reference format and collision handling; (k) no course delivery privacy/legal review is specified for viewer email in video watermark; and (l) whether lesson practice questions remain in P1 US1 despite their exclusion from the pilot phases or are deferred.
