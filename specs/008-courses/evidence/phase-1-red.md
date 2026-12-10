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
