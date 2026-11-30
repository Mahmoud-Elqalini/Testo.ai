# Contracts: Courses Pilot (Phases 1–4)

This document defines externally observable server-operation contracts for implementation planning. Exact RPC names, HTTP routes, and payload types may follow repository conventions, but behavior and authorization outcomes below are required. Every operation is authenticated and server-authorized; clients cannot supply the identity or state that grants access.

## Shared rules

- Derive the actor from the verified session (`auth.uid()`); ignore/reject client-supplied actor, owner, learner, operator, or relationship IDs used as authority.
- Use database/server time for all approval, payment, expiry, cancellation, and token checks.
- RLS starts deny-by-default on every new table. Private tables have no broad Data API access. Privileged database functions pin an empty `search_path`, schema-qualify objects, and expose only the narrow required execute grants.
- Mutating operations are transactional and idempotent where retries are possible. Return a stable safe error shape that does not disclose another account's course, enrollment, receipt, or payment state.
- Sensitive operations record an audit event. Never return storage object keys, receipt URLs, provider API secrets, or durable provider asset URLs to the browser.
- Every pilot file upload is subject to one operator-configured maximum byte size. Do not assume a default value; uploads stay unavailable until the value is configured. This limit applies per file and does not define a teacher plan/storage quota.
- Registration enforces learner age/consent: under-15 learners use a guardian-created account and guardian consent/payment; ages 15–17 may consent themselves or through a guardian; learners under 4 are denied. Under-15 video watermark identity is the guardian email. Publishers must be at least 18 and approved. Legal review gates real use.

## Actor and capability matrix

| Operation | Visitor | Unapproved account | Approved course owner | Active learner | Platform operator |
|---|---:|---:|---:|---:|---:|
| Read public published projection | Allow | Allow | Allow | Allow | Allow |
| Create/edit own draft | Deny | Deny | Allow | If also approved owner | Operator status alone does not imply ownership |
| Submit first course for review | Deny | Deny | Allow | As owner | Allow only with ownership/approval policy |
| Review teacher/course/payment/refund | Deny | Deny | Deny | Deny | Allow with server capability and audit |
| Read/edit private material | Deny | Deny | Own course only | Active enrolled course only | Only for explicit moderation/support task |
| Request a paid enrollment | Deny | Deny | Cannot buy own course | Allow | Not by operator status alone |
| Receive video grant | Deny | Deny | Own ready lesson | Active enrollment + ready lesson | No implicit grant |
| Read/answer course or lesson question | Deny | Deny | Own course/lesson only | Active enrollment + matching course/lesson | No implicit grant |
| Read own payment status | Deny | Own request only | Own account requests only | Own request only | Scoped operator review |

## Phase 1 operations

### Registration eligibility and publisher approval

- Deny learner registration below age 4. For ages 4–14, require guardian-created account, consent, and payment. For ages 15–17, record consent by the learner or guardian.
- Use the guardian's email as the playback watermark for learners under 15; do not infer it from another email field.
- Require publisher age of at least 18 and separate platform approval before publishing. Guardian, learner, and publisher are relationships/capabilities, not fixed account roles.
- Existing signup has no age/guardian fields or checks; add first-release signup/account behavior and failing-first authorization tests. Exact age verification and consent evidence/retention remain subject to legal review.

### Teacher approval request and decision

The spec requires denial plus a route/instruction for unapproved creators and operator-controlled approval, but does not specify how requests are initiated or how the first operator is provisioned. Do not finalize a public contract until those details are clarified. Any eventual decision must:

- bind request/review to the authenticated account and authorized operator capability;
- prevent self-approval and client modification of approval status;
- retain reviewer, time, and rejection reason in audit history;
- keep denial as the default when the capability/approval record is missing.

### Course authoring

- Create a draft using authenticated owner identity. Require approved teacher state; optional linked group must be owned by the same account.
- Read/update/delete draft only when caller owns the course; delete is denied while active learners exist.
- Submit first course for review; it remains hidden until operator decision. Later direct publication follows FR-002/US1 but requires a clarified rule for suspension/re-review.
- Enforce safe Markdown and field validation on write and render. Client sanitization alone is insufficient.
- Create/reorder lessons only under owned draft/unpublished courses. No public or learner access to drafts/in-review lessons.
- A teacher may publish at most one zero-priced course; enforce its operator-configured 5-hour video cap. This is distinct from the Free plan tier.

### Private materials

- Initiate upload only for an owned course/lesson and allowed type/size; complete/finalize operation verifies provider object state before marking ready.
- In Phase 1, issue short-lived read/download URLs only to the course owner after a fresh ownership check; deny all non-owners without enrollment-state checks. Phase 3 adds the active-enrollment learner path after its schema and denial tests exist. Owner's `download_allowed` control determines learner material download. Do not return raw bucket URLs.
- Receipt objects use a separate access check: submitting learner or platform operator only.

## Phase 2 video operations

### Upload and processing

- Create a provider upload session only for an approved owner and owned lesson. The session is short-lived and bound to that lesson and server-created provider asset.
- Provider callbacks/status reconciliation are authenticated and cannot set an arbitrary course/lesson/provider ID.
- Lesson video can become publish-ready only when provider processing reports ready. Failed/incomplete uploads remain visible as non-ready state and are not playable.

### Playback grant

Input: lesson/video asset identifier. No caller-supplied learner, owner, expiry, or active status.

In Phase 2, allow only the authenticated course owner with an available ready lesson; deny all non-owners without enrollment-state checks because enrollment schema is not available yet. Phase 3 tests and extends the allow path to an actively enrolled learner after adding enrollment schema, with current server time inside finite enrollment bounds. Return a provider capability with short expiry, scoped asset/domain, and required watermark identity. Never return a video download capability. Validate token expiry against HLS manifests and segments.

## Phase 3 payment and enrollment operations

### Create payment request

- Require authenticated learner and published course; deny owner self-purchase.
- Capture exact current price, currency, and duration snapshot; concurrent duplicate submissions yield at most one pending request. The website displays instructions and accepts transfer reference plus receipt.
- Return payment instructions from server-controlled configuration and a pending status. A pending request never grants media/material/question/exam access. Keep manual instruction/receipt/review behavior behind a small payment boundary so a future gateway can use the same enrollment/ledger operations; no gateway settlement is enabled in the first release.
- Receipt submission stores a private object and transfer reference. A reused normalized reference is flagged; it cannot be approved twice.

### Operator review

- Approve/reject requires current operator capability, a pending request, and an audit reason where rejection occurs.
- Approval is atomic/idempotent: verifies no conflicting duplicate approval, writes immutable price/commission/share snapshots and ledger entries, creates one enrollment whose start is approval server time, and records the decision.
- Rejection grants no access, records the reason, and allows a new request according to the product flow.
- Use configurable plan commission defaults Free 20%, Pro 10%, Ultra 5%; snapshot the effective rate and seller plan tier per approved sale. Tier assignment/upgrade behavior remains open while plan prices are undecided. Do not enable real financial approval until rates, legal, and collection gates are approved.

### Access, expiry, cancellation, refund

- Every protected request checks status and `starts_at <= server_now < ends_at`; unlimited access uses explicit null end under approved rules. Never rely only on a background expiry job.
- Phase 3 extends active-enrollment checks to question list and answer submission. Only after that check may the server return a safe question projection without `correct_choice` or `reference_answers`. Validate/evaluate answers server-side and return feedback only after submission. Do not bypass the existing exam attempt/session security or create a second question system.
- Phase 3 adds active-enrollment checks to protected material/video grants and supplies the authenticated course detail/purchase view and learner lesson navigation. A learner can request a course, receive no access while pending, and navigate/play after approval. Public catalog/search are not prerequisites and remain Phase 4.
- Renewal starts at existing finite end when renewal occurs before expiry; snapshots remain immutable.
- Course owner cancellation requires a reason, audits the action, and denies future grants immediately while preserving progress/history. Course removal and owner cancellation without learner violation are refund-eligible.
- A refund is also eligible if requested within 14 days with less than 20% watched and no course materials downloaded. Legal review must approve the policy before real payment/refund processing. The operator records each approved refund as an append-only ledger entry; no automatic refund is performed.

### Append-only ledger

- Application callers have no UPDATE/DELETE privilege. Approved operations append typed, traceable, immutable entries; corrections are compensating entries.
- Phase 3 reconciliation compares sale, commission, teacher-share payable, learner refund, and teacher payout entries and identifies missing/duplicate source records. It cannot rewrite history. The operator records learner refunds and teacher payouts as append-only entries in the first release. Payout schedule and minimum remain open; recording does not imply either.
- Exact debit/credit sign convention and treatment of fees/taxes require accountant review before money processing.

### Course and lesson questions

- Reuse the existing question module and MCQ/essay question format. Extend question scope to a course or its lesson; do not add a second question table/editor/service.
- Before listing or accepting an answer, verify the question's course/lesson relationship and require authenticated course ownership or an active learner enrollment checked against server time.
- Return a student-safe projection without correct choice/reference answers. The answer path validates and evaluates on the server and returns feedback only after submission. Tests prove keys are unavailable before submission and inaccessible to pending, expired, cancelled, unrelated, and anonymous callers.
- Current exam questions remain exam-owner-managed and exam-attempt/session-gated; course enrollment never grants exam access.

## Phase 4 public catalog and progress

### Catalog and search

- Return only real published courses with approved public fields. Exclude synthetic 006 fixture records once real course source is active; do not show fixtures in production.
- Search returns the same public projection, with stable pagination/rate limits as repository conventions require. A private course ID yields no private metadata.
- Course detail may show current published price and duration. Do not disclose enrollment lists, payment status, private material/video identifiers, or operator review data.

### Progress

- Update progress only for the authenticated learner with active enrollment and a lesson in that course. Bound progress values to the confirmed video duration; do not accept completion solely from a client boolean.
- Learner can read own progress. Owner access must be limited to any explicitly approved teaching use; default to no broader learner progress disclosure.
- Expiry/cancellation blocks subsequent content access but preserves progress records.

## Required denial and concurrency cases

For each operation, tests cover anonymous caller, unrelated account, owner/non-owner, operator/non-operator, approved/unapproved teacher, pending/active/expired/cancelled enrollment, wrong course/lesson relationship, stale token, duplicate retry, and concurrent duplicate where applicable. Row-level security tests prove both authorized use and unauthorized denial. No migration or endpoint is considered complete with allow-only tests.
