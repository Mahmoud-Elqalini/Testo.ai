# Contracts: Courses Pilot (Phases 1–4)

Every operation is server-authorized. IDs, roles, statuses, prices, access state, and payment outcomes supplied by a client never grant authority.

## Shared rules

- Derive the caller from the verified session. Check server time for age eligibility, payment, expiry, cancellation, and token issuance.
- Deny by default with RLS on every new table. Operator capability is in a private table and checked server-side. The owner provisions the first capability once by service-role SQL. No UI/API can grant it.
- `/operator` is a separate route. Operator manages teacher approval, first-course review, refund adjudication/recording, payouts, plan/configuration, free-course limits, and upload-size settings. Operator cannot review their own teacher application, course, refund, or payout.
- Teachers accept terms (version and timestamp) and require operator approval before publishing.
- Legal text/merchant terms and the Open Questions in `spec.md` are unresolved as listed; no operation may silently assume them.
- Money is integer piasters. Provider credentials are server-only. Paymob types stay behind a narrow adapter.

## Actor and Capability Matrix

| Operation | Visitor | Unapproved account | Approved owner | Active learner | Guardian | Platform operator |
|---|---:|---:|---:|---:|---:|---:|
| Read public published projection | Allow | Allow | Allow | Allow | Allow | Allow |
| Create/edit own draft | Deny | Deny | Own only | If also approved owner | Deny | Operator status alone grants no ownership |
| Accept teacher terms/apply | Deny | Own account | Own account | If also applicant | Deny | Cannot act for teacher |
| Review teacher/course | Deny | Deny | Deny | Deny | Deny | Allow except self-review |
| Read/edit course materials | Deny | Deny | Own course | Read/download only if active and allowed; edit denied | No implicit access | Explicit moderation only |
| Purchase paid course | Deny | Eligible signed-in account | Cannot buy own | Allow | May pay subject to age/payer policy | Operator status alone does not grant buyer access |
| Confirm payment/create enrollment | Deny | Deny | Deny | Paymob webhook only | Paymob webhook only | Cannot manually mark paid |
| Read/answer MCQ practice | Deny | Deny | Own course authoring | Active enrollment only | Deny unless also learner | No implicit answer access |
| Adjudicate/record refund | Deny | Deny | Deny for own course | Request own refund | If policy permits request | Allow except self-review |
| Record payout | Deny | Deny | Cannot self-record | Deny | Deny | Allow except own payout |
| Manage plan/configuration | Deny | Deny | Own plan purchase only | Deny | Deny | Allow |

The 15–17 payer policy remains open. Guardian payment for under-15 learners is required. Guardian presence never grants course access by itself.

## Phase 1: Eligibility, operator, plans, authoring, materials

- Deny accounts below age 4. Under 15 requires guardian-created account, consent, and payer; ages 15–17 require learner or guardian consent. Store terms version and timestamp. Publisher must be 18+ and approved.
- Keep a guardian-learner relation, consent record, and teacher terms acceptance separate from profile roles.
- Owner may author only after acceptance/approval prerequisites. First course requires operator review; later course publishing follows spec. No reviewer self-review.
- Operator route is separately authorized. Initial operator is a one-time owner-run SQL insert into a private capability table.
- Free/Pro/Ultra values are 0/500/1000 EGP monthly, 3/15/50 paid courses, and 20%/10%/5%. Free-priced course is separate. Publish enforces paid-course cap; downgrade behavior is in Open Questions.
- Free-price cap: one course, max 5 hours; duration enforcement waits for Phase 2 `duration_seconds`. Editing price to zero counts. Deleted-course counting default is stated in data-model.
- Upload size and architecture are unresolved; materials remain disabled until separate size limits and R2 upload method are configured. Cover is private by default pending policy.

## Phase 2: Video and watermark

- Only approved owner may create upload session or play a ready video. Provider callbacks/status must be authenticated and cannot assign arbitrary IDs/state.
- Learner playback is not authorized until Phase 3 enrollment exists.
- Watermark identity is returned by server and cannot be chosen by client; under-15 uses guardian email. Use random repositioning, semi-transparent overlay, fullscreen container that includes overlay, and tamper detection that pauses playback. This is a deterrent, not prevention.
- Validate Bunny/HLS support, token expiry, fullscreen on Android/iOS, and the 60-second recommended revoke target. If Bunny cannot do this, research.md records fallback and limitation.

## Phase 3: Paymob, enrollment, MCQ, refund, payout

### Course and plan payment

1. Eligible learner selects purchase. Server creates Paymob order/intention and redirects to Paymob checkout. Plan purchase uses the same flow as a one-time monthly payment.
2. Paymob webhook authenticity is verified as official docs require. The verified event is processed idempotently, including duplicate, late, and out-of-order delivery; a reconciliation job checks gateway status.
3. Only a verified successful event creates paid enrollment. Browser return never creates access. While webhook is late, show “payment being confirmed”.
4. States: pending, paid, failed, expired, refunded. A zero-priced course auto-enrolls with no payment or ledger sale.
5. Test against Paymob TEST account. Switch to live only after all flows are confirmed and Paymob merchant verification is complete. Individual onboarding without commercial registration/tax card is unverified and open.

### Enrollment and access

- Paid course access requires successful payment and current active enrollment. Pending/failed/expired/refunded do not grant access.
- Scheduled job flips expired state; every access check also compares server time. Unique current-enrollment constraint covers only non-expired rows. Renewal creates a new immutable row; early renewal begins at prior end, after expiry at confirmation.
- Owner deletion is blocked while active enrollments exist. Operator takedown is separate and stops access, including unlimited access; refund is separately reviewed. Teacher suspension blocks new sales/publication but does not stop existing learners unless course is taken down.

### Course MCQ practice

- Separate course-question and course-answer tables; exam `questions`, exam `answers`, and migration 0024 trigger remain unchanged. Course owner only authors.
- Server checks active enrollment before returning learner-safe MCQ or accepting answer. Correct choice never appears before submission; evaluate server-side and return feedback after submission. Persist answer; same retry is idempotent. Essay/short-answer is future work.

### Refunds, payout, and ledger

- Refund request is a distinct entity; operator adjudicates. Teacher cannot review own application/course/refund/payout. Refund window remains 14 days. Whether eligibility uses Phase 3 progress/download logs or a simplified rule is open and blocks implementation of eligibility decisions.
- Approved refund is issued through Paymob and ledgered after verified result. Teacher payout is manually recorded by an operator in Phase 3. Paymob Marketplace/Send is out of scope pending research.
- Sale: `net = price - gateway_fee`; `commission = plan_rate × net`; teacher share is the remainder. Gateway fee rate is configured and snapshotted. Half-up to piaster for fee/commission; integer piasters throughout. Sign convention: positive platform credit, negative platform debit; balanced entries sum to zero.
- Sale earnings become payable only after the 14-day refund window closes.
- Illustrative fee only, confirm contract: 2.75% + 3 EGP plus 14% VAT on fee. For 500 EGP, fee 19.10, net 480.90. Free commission/share 96.18/384.72; Pro 48.09/432.81; Ultra 24.05/456.85.
- Inside refund window, reverse the full sale. Fee loss split: platform bears plan rate × fee, half-up; teacher bears remainder, deducted from future payable and may carry negative. After payout, refund is negative next-payable adjustment. Example on fee 19.10: Free platform/teacher 3.82/15.28; Pro 1.91/17.19; Ultra 0.96/18.14. Confirm contract split; whole-fee-to-teacher is an open alternative.

## Phase 4: Public catalog and progress

- Public catalog/search return real published courses only and no private fields. Progress/resume begins here; progress never grants exam access.

## Phase 5: Course-linked exams (future only)

Requires a new approved spec and must preserve existing exam permission, timing, session, answer-key secrecy, and grading rules. Course enrollment alone never grants exam access.

## Open questions and phase mapping

Phase 1: age-rule scope, payer for ages 15–17, age-band vs DOB, terms text, cover policy, upload architecture/sizes, Markdown link/image policy, and platform safety-limit default. Phase 2: revoke bound and Bunny behavior. Phase 3: Paymob individual merchant onboarding, Marketplace/Send, refund data source/fee allocation, renewal grace period, downgrade/expiry behavior, contractual fee schedule, and future automatic renewal/wallet support. Options and recommendations are in `spec.md`. Future course-exam linking and automatic recurring plan billing are outside Phases 1–4.
