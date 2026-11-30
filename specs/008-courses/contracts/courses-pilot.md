# Contracts: Courses Pilot (Phases 1–4)

This document defines externally observable server-operation contracts for implementation planning. Exact RPC names, HTTP routes, and payload types may follow repository conventions, but behavior and authorization outcomes below are required. Every operation is authenticated and server-authorized; clients cannot supply the identity or state that grants access.

## Shared rules

- Derive the actor from the verified session (`auth.uid()`); ignore/reject client-supplied actor, owner, learner, operator, or relationship IDs used as authority.
- Use database/server time for all approval, payment, expiry, cancellation, and token checks.
- RLS starts deny-by-default on every new table. Private tables have no broad Data API access. Privileged database functions pin an empty `search_path`, schema-qualify objects, and expose only the narrow required execute grants.
- Mutating operations are transactional and idempotent where retries are possible. Return a stable safe error shape that does not disclose another account's course, enrollment, receipt, or payment state.
- Sensitive operations record an audit event. Never return storage object keys, receipt URLs, provider API secrets, or durable provider asset URLs to the browser.
- Every pilot file upload is subject to one operator-configured maximum byte size. Do not assume a default value; uploads stay unavailable until the value is configured. This limit applies per file and does not define a teacher plan/storage quota.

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
| Read own payment status | Deny | Own request only | Own account requests only | Own request only | Scoped operator review |

## Phase 1 operations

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

### Private materials

- Initiate upload only for an owned course/lesson and allowed type/size; complete/finalize operation verifies provider object state before marking ready.
- In Phase 1, issue short-lived read/download URLs only to the course owner after a fresh ownership check; deny learners because enrollment is not yet available. Phase 3 adds the active-enrollment learner path after its schema and denial tests exist. Owner's `download_allowed` control determines learner material download. Do not return raw bucket URLs.
- Receipt objects use a separate access check: submitting learner or platform operator only.

## Phase 2 video operations

### Upload and processing

- Create a provider upload session only for an approved owner and owned lesson. The session is short-lived and bound to that lesson and server-created provider asset.
- Provider callbacks/status reconciliation are authenticated and cannot set an arbitrary course/lesson/provider ID.
- Lesson video can become publish-ready only when provider processing reports ready. Failed/incomplete uploads remain visible as non-ready state and are not playable.

### Playback grant

Input: lesson/video asset identifier. No caller-supplied learner, owner, expiry, or active status.

In Phase 2, allow only the authenticated course owner with an available ready lesson; deny learners because enrollment is not yet available. Phase 3 extends the allow path to an actively enrolled learner after enrollment schema and tests are in place, with current server time inside finite enrollment bounds. Return a provider playback capability with a short expiry, narrowly scoped asset/domain, and watermark identity required by the spec. Pending/expired/cancelled enrollment, unready video, unpublished/private course access by unrelated callers, or anonymous requests are denied. Never return a video download capability. Validate token expiry against HLS manifest and segments in provider testing.

## Phase 3 payment and enrollment operations

### Create payment request

- Require authenticated learner and published course; deny owner self-purchase.
- Capture exact current price, currency, and duration snapshot; concurrent duplicate submissions yield at most one pending request.
- Return payment instructions from server-controlled configuration and a pending status. A pending request never grants media/material/exam access.
- Receipt submission stores a private object and transfer reference. A reused normalized reference is flagged; it cannot be approved twice.

### Operator review

- Approve/reject requires current operator capability, a pending request, and an audit reason where rejection occurs.
- Approval is atomic/idempotent: verifies no conflicting duplicate approval, writes immutable price/commission/share snapshots and ledger entries, creates one enrollment whose start is approval server time, and records the decision.
- Rejection grants no access, records the reason, and allows a new request according to the product flow.
- Commission source/value must be configurable and snapshotted; no literal or plan value is selected by this plan. Do not enable pilot financial approval until settings and legal gates are approved.

### Enrollment code

- Issue/revoke code only for a course owned by the caller; redeem with authenticated identity only; code is opaque, stored as a digest, scoped to one course, and redemption is conflict-safe.
- A code grant produces a recorded enrollment source without a payment/sale entry. Expiry, reuse count, and lifetime are unresolved contract details.

### Access, expiry, cancellation, refund

- Every protected request checks status and `starts_at <= server_now < ends_at`; unlimited access uses explicit null end under approved rules. Never rely only on a background expiry job.
- Phase 3 adds active-enrollment checks to protected material/video grants and supplies the authenticated course detail/purchase view and learner lesson navigation. A learner can request a course, receive no access while pending, and navigate/play after approval. Public catalog/search are not prerequisites and remain Phase 4.
- Renewal starts at existing finite end when renewal occurs before expiry; snapshots remain immutable.
- Course owner cancellation requires a reason, audits the action, and denies future grants immediately while preserving progress/history. A paid cancellation opens a refund-review item.
- No refund amount or automatic refund action is authorized until refund rules are approved. Refund/payout corrections are new ledger entries referencing prior entries.

### Append-only ledger

- Application callers have no UPDATE/DELETE privilege. Approved operations append typed, traceable, immutable entries; corrections are compensating entries.
- Phase 3 reconciliation compares approved sale, commission, and teacher-share payable entries and identifies missing/duplicate source records. It cannot rewrite history. Refund/payout reconciliation is enabled only after those operations are approved and implemented in their relevant phase.
- Exact debit/credit sign convention and treatment of fees/taxes require accountant review before money processing.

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
