# Phase 1 RED Evidence

- Date: 2026-12-10
- Test-fix commit: `c5a88f2` (`test: strengthen 008 phase 1 Supabase mocks`)
- Scope: tests and test-only mocks; implementation stubs under `src/lib/courses/policy/` and `src/lib/services/` remain unchanged and throw `Error('not implemented')`.

## Commands and results

| Exact command | Result |
|---|---|
| `npx vitest run --configLoader native --environment=node tests/unit/services/course-authoring.test.ts tests/unit/services/course-eligibility.test.ts tests/unit/services/course-material-storage.test.ts tests/unit/services/course-cover-publish.test.ts tests/unit/services/under-15-account.test.ts tests/unit/lib/course-markdown.test.ts` | 6 files failed as expected; **42 failed, 2 passed, 44 total**. The 42 failures are explicit `Error: not implemented` from the feature stubs. The 2 passing cases are guard tests, not RED evidence: the operator-capability write scan and the provider-alias-support scan. No TypeError, import/syntax error, or mock error was reported. |
| `npm run typecheck:tests` | Passed (exit 0). |
| `npx eslint tests/unit/services/008-mock-supabase.ts tests/unit/services/course-authoring.test.ts tests/unit/services/course-eligibility.test.ts tests/unit/services/course-material-storage.test.ts tests/unit/services/course-cover-publish.test.ts tests/unit/services/under-15-account.test.ts` | Passed (exit 0; no diagnostics). |
| `npm run test:security:008:phase-1` | Passed (exit 0). Test fixture confirmed present, RLS enabled, zero policies, transaction rolled back. **16 cases: 11 passed, 5 expected-red allow paths.** |
| `git diff --check` | Passed (exit 0). |

## Failing tests by file

Each listed Vitest failure terminated at the relevant policy/service stub with `Error: not implemented`. The intended database-query and payload assertions remain after those calls so a future implementation must satisfy them.

### `tests/unit/services/course-authoring.test.ts` — 11 failed

- loads approval for the session user before creating a draft
- rejects course creation when the session user has no approved teacher row
- loads course ownership from the database before publishing
- loads owner and draft rows before updating a course or lesson
- denies an update when the database course owner differs from the session user
- requires same-owner group links and does not treat membership as enrollment
- denies owner self-purchase and invalid status transitions
- permits the second course only when the first was approved
- derives deletion restrictions from enrollment and soft-deleted free-course rows
- counts its own soft-deleted free-priced course
- loads course state before deleting

### `tests/unit/services/course-eligibility.test.ts` — 14 failed, 1 guard passed

- denies under-4 learner registration
- denies under-4 teacher registration
- denies under-4 guardian registration
- never projects private date of birth
- loads the authenticated profile before returning a public projection
- requires an 18+ guardian for under-15 create_account
- requires an 18+ guardian for under-15 link_account
- requires an 18+ guardian for under-15 consent
- requires an 18+ guardian for under-15 pay
- allows an age 15–17 learner or linked adult to consent and pay
- requires approved adult publisher facts loaded by the operation
- rejects publishing when the session user has no approved teacher row
- records placeholder terms and routes application to operator review
- denies operator self-review based on capability and subject facts

The passing guard is `fails if application code can write operator capabilities`; it is explicitly not red evidence.

### `tests/unit/services/course-material-storage.test.ts` — 4 failed

- loads ownership from the course row before requesting a presigned R2 upload
- denies upload when the course row belongs to another session user
- enforces the 50 MB default through policy facts
- loads enrollment and download permission rows from the database

### `tests/unit/services/course-cover-publish.test.ts` — 4 failed

- exposes a sanitized derivative only for published courses
- loads cover rows and generates the derivative at publication
- rejects publication when the course is not owned by the session user
- removes public projection on unpublish and takedown

### `tests/unit/services/under-15-account.test.ts` — 6 failed, 1 guard passed

- accepts a unique guardian plus-address at the guardian email domain
- requires alias shape, same domain, and Auth uniqueness
- activates only after the guardian verification row; unverified accounts get localized guidance
- loads guardian identity by the guardian session id and writes relationship and consent rows
- rejects account creation if the guardian session has no profile row
- authenticates by the alias and resolves watermark to guardian primary email

The passing guard is `does not attempt provider-support detection`; it is explicitly not red evidence.

### `tests/unit/lib/course-markdown.test.ts` — 3 failed

- renders allowed formatting and rejects links and images
- supports description blocks but keeps titles inline-only
- does not execute raw HTML or script payloads

## SQL authorization cases

Expected-red allow paths (all five): applicant reads own approval; owner reads own course draft; owner reads own lesson; owner reads own private asset metadata; operator reads another applicant approval. The other **11 denial and service-role cases passed**. Fixture preflight verified RLS was enabled with zero policies, and the harness rolled back its transaction. No missing-relation failure occurred.

## Remaining verification

- T004 remains open: R2 CORS and Workers request-size limits have not been verified.
- No Phase 1 feature implementation, real migration, or policy was added by this evidence change.

## T090/T091 — 2026-12-10

Test and stub commit: `481b98a` (`test: add 008 operator and email RED coverage`). No feature implementation, real migration, or RLS policy was added. Operator approval policy/service and email-delivery service files contain only `not implemented` stubs. The RLS fixture is test-only, has RLS enabled with zero policies, and its transaction rolls back.

### Commands and results

- `npx vitest run --configLoader native --environment=node tests/unit/services/course-authoring.test.ts tests/unit/services/course-eligibility.test.ts tests/unit/services/course-material-storage.test.ts tests/unit/services/course-cover-publish.test.ts tests/unit/services/under-15-account.test.ts tests/unit/lib/course-markdown.test.ts tests/unit/lib/operator-approval-policy.test.ts tests/unit/services/operator-service.test.ts tests/security/008-courses/auth-email-delivery.test.ts` — Vitest ran the eight files under its configured projects; **62 failed, 3 passed**. The security-path email file is excluded by the repository Vitest project configuration and was run separately below.
- `npx vitest run --configLoader native --config vitest.email-temp.config.mts` — **5 failed, 2 passed** in `tests/security/008-courses/auth-email-delivery.test.ts`. The temporary one-file Vitest config was removed after the run.
- `npm run typecheck:tests` — passed, exit code 0.
- `npx eslint tests/unit/lib/operator-approval-policy.test.ts tests/unit/services/operator-service.test.ts tests/security/008-courses/auth-email-delivery.test.ts src/lib/courses/policy/operator-approval.ts src/lib/services/operator-service.ts src/lib/services/auth-email-delivery-service.ts` — passed, exit code 0; 18 unused-parameter warnings in the throw-only stubs.
- `npm run test:security:008:phase-1` — passed, exit code 0; **26 cases: 20 passing denial/service-role cases and 6 expected-red allow paths**. Fixture preflight confirmed eight RLS-enabled tables with zero policies, and the test transaction rolled back.
- `git diff --check` — passed, exit code 0.

Across the nine Vitest files, **67 failed and 5 passed (72 total)**. All 62 failures from the eight configured unit files are explicit `Error: not implemented` failures. The 5 email-delivery failures are: two expected configuration failures because `[auth.email.smtp]` is commented out and `enable_confirmations` is `false` in `supabase/config.toml`, plus three explicit `Error: not implemented` failures for domain readiness, delivery-failure monitoring, and the live-signup gate. The five passing guard tests (one each in course eligibility, under-15 account, operator service; two in email delivery) are configuration/source guards and are not red evidence.

### Failing tests by file

- `tests/unit/services/course-authoring.test.ts` — 11; `Error: not implemented` in course authoring service/policy stubs.
- `tests/unit/services/course-eligibility.test.ts` — 14; `Error: not implemented` in eligibility policy/service stubs. One passing source guard is not red evidence.
- `tests/unit/services/course-material-storage.test.ts` — 4; `Error: not implemented` in material-storage policy/service stubs.
- `tests/unit/services/course-cover-publish.test.ts` — 4; `Error: not implemented` in cover policy/service stubs.
- `tests/unit/services/under-15-account.test.ts` — 6; `Error: not implemented` in alias/activation policy/service stubs. One passing provider-support guard is not red evidence.
- `tests/unit/lib/course-markdown.test.ts` — 3; `Error: not implemented` in the Markdown policy stub.
- `tests/unit/lib/operator-approval-policy.test.ts` — 15; `Error: not implemented` in operator policy stubs.
- `tests/unit/services/operator-service.test.ts` — 5; `Error: not implemented` in operator service stubs. Its passing operator-capability source scan is a guard, not red evidence.
- `tests/security/008-courses/auth-email-delivery.test.ts` — 5: SMTP config assertion fails because `[auth.email.smtp]` is commented out; confirmation assertion fails because `enable_confirmations=false`; the three remaining failures are `Error: not implemented` in the email-readiness, monitoring, and live-signup stubs. The two passing config guards are not red evidence.

The six expected-red SQL authorization allow paths were applicant approval read, owner draft read, owner lesson read, owner private asset metadata read, operator review of another applicant, and backup-operator review-queue read. All failed because the fixture intentionally has no RLS policies. The other 20 denial and service-role cases passed. No TypeError, missing relation, syntax/import error, or mock error occurred.

## Review fixes — 2026-12-10

Tests/config commit: `ebb303f` (`test: close 008 operator review gaps`). The run below covered all nine Phase 1 test files across the main Vitest projects and the dedicated email script. **79 failed and 5 passed (84 total)**. The eight unit files reported 74 failed and 3 passed; the email file reported 5 failed and 2 passed. Passing checks are guards, not red evidence.

### Exact commands and results

- `npx vitest run --configLoader native --environment=node --maxWorkers=1 --fileParallelism=false --pool=forks tests/unit/services/course-authoring.test.ts tests/unit/services/course-eligibility.test.ts tests/unit/services/course-material-storage.test.ts tests/unit/services/course-cover-publish.test.ts tests/unit/services/under-15-account.test.ts tests/unit/lib/course-markdown.test.ts tests/unit/lib/operator-approval-policy.test.ts tests/unit/services/operator-service.test.ts tests/security/008-courses/auth-email-delivery.test.ts` — **74 failed, 3 passed** across the eight files selected by the existing mocked/live projects. The security email file is run by the dedicated script because it is outside those projects.
- `npm run test:security:008:email` — **5 failed, 2 passed**. Two failures confirm the intentionally unmet SMTP and confirmation settings in `supabase/config.toml`; three fail at email stubs with `Error: not implemented`.
- `npm run typecheck:tests` — passed, exit code 0.
- `npx eslint tests/unit/services/operator-service.test.ts tests/unit/lib/operator-approval-policy.test.ts tests/security/008-courses/auth-email-delivery.test.ts vitest.security.config.mts` — passed, exit code 0.
- `npm run test:security:008:phase-1` — passed, exit code 0; 26 SQL cases, 20 passing and 6 expected-red authorization allow paths. Fixture preflight confirmed RLS enabled, zero policies; transaction rolled back.
- `git diff --check` — passed, exit code 0.

### Failing tests by file

- `tests/unit/services/course-authoring.test.ts` — 11, `Error: not implemented`.
- `tests/unit/services/course-eligibility.test.ts` — 14, `Error: not implemented` (one passing guard).
- `tests/unit/services/course-material-storage.test.ts` — 4, `Error: not implemented`.
- `tests/unit/services/course-cover-publish.test.ts` — 4, `Error: not implemented`.
- `tests/unit/services/under-15-account.test.ts` — 6, `Error: not implemented` (one passing guard).
- `tests/unit/lib/course-markdown.test.ts` — 3, `Error: not implemented`.
- `tests/unit/lib/operator-approval-policy.test.ts` — 20, `Error: not implemented`, including all five non-operator cases.
- `tests/unit/services/operator-service.test.ts` — 12. The six new payout/write-off cases receive `Error: not implemented` where the expected stable code is asserted; each no-update assertion passed. Other service failures are `Error: not implemented`; the source scan passed as a guard.
- `tests/security/008-courses/auth-email-delivery.test.ts` — 5: SMTP is commented out, confirmation is `false`, and three email boundary stubs throw `Error: not implemented` (two passing config guards).

The stable-code mismatch in the six new service cases displays the received `Error: not implemented`; no TypeError, worker timeout, missing relation, syntax/import error, or mock error occurred in the recorded run. No source implementation, real migration, RLS policy, or `supabase/config.toml` edit was made.

## Review fixes 2 — 2026-12-10

Tests commit: `afa8d3b` (`test: correct 008 maker-checker cases`). The creator fixtures now set session user equal to `created_by`; payee/affected-teacher fixtures also grant that session user operator capability so the maker-checker rule is the only applicable rejection. Added independent-operator positive cases for both approval services.

- Nine Phase 1 files across the two Vitest invocations: **81 failed, 5 passed (86 total)**. Main unit-project run: **76 failed, 3 passed** across eight files; `operator-service.test.ts`: **14 failed, 1 guard passed**. Email script: **5 failed, 2 passed**. All new/changed service failures show `Error: not implemented` or the soft assertion `expected Error: not implemented to match object`; no TypeError or harness error.
- `npx vitest run --configLoader native --environment=node --maxWorkers=1 --fileParallelism=false --pool=forks tests/unit/services/course-authoring.test.ts tests/unit/services/course-eligibility.test.ts tests/unit/services/course-material-storage.test.ts tests/unit/services/course-cover-publish.test.ts tests/unit/services/under-15-account.test.ts tests/unit/lib/course-markdown.test.ts tests/unit/lib/operator-approval-policy.test.ts tests/unit/services/operator-service.test.ts tests/security/008-courses/auth-email-delivery.test.ts` — 76 failed, 3 passed.
- `npm run test:security:008:email` — 5 failed, 2 passed.
- `npm run typecheck:tests` — passed, exit code 0.
- `npx eslint tests/unit/services/operator-service.test.ts tests/unit/lib/operator-approval-policy.test.ts tests/security/008-courses/auth-email-delivery.test.ts vitest.security.config.mts` — passed, exit code 0.
- `git diff --check` — passed, exit code 0.
