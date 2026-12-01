# Contracts: Courses Pilot (Phases 1–4)

Every operation is server-authorized. IDs, roles, statuses, prices, access state, and payment outcomes supplied by a client never grant authority.

## Shared rules

- Derive the caller from the verified session. Check server time for age eligibility, payment, expiry, cancellation, and token issuance.
- Deny by default with RLS on every new table. Operator capability is in a private table and checked server-side. The owner provisions the first capability once by service-role SQL. No UI/API can grant it.
- `/operator` is a separate route. Operator manages teacher approval, first-course review, refund adjudication/recording, payouts, plan/configuration, free-course limits, and upload-size settings. An operator cannot review or adjudicate their own application, course, refund, or payout, including when also acting as a teacher, buyer, or payee.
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

All new registrations are age-checked from private date of birth (server/RLS only; never exposed). Ages 15–17 may have learner or guardian consent and payment. Under 15, the guardian creates the account with a guardian-controlled email the child uses to sign in; record guardian link and consent. Guardian-profile switching is future work. Guardian presence never grants course access by itself.

## Phase 1: Eligibility, operator, plans, authoring, materials

- Deny accounts below age 4. Under 15 requires guardian-created account, consent, and payer; ages 15–17 require learner or guardian consent. Store terms version and timestamp. Publisher must be 18+ and approved.
- Keep a guardian-learner relation, consent record, and teacher terms acceptance separate from profile roles.
- Owner may author only after acceptance/approval prerequisites. First course requires operator review; later course publishing follows spec. No reviewer self-review.
- Operator route is separately authorized. Initial operator is a one-time owner-run SQL insert into a private capability table.
- Free/Pro/Ultra values are 0/500/1000 EGP monthly, 3/15/50 paid courses, and 20%/10%/5%. Free-priced course is separate. Publish enforces paid-course cap; on expiry/downgrade existing courses remain published but new publication is blocked.
- Per-plan total video-hour caps are Free 20, Pro 100, Ultra 500 hours, stored in operator configuration; the single free-priced course (maximum 5 hours) counts toward the cap. Editing price to zero counts. Deleted-course counting default is stated in data-model.
- Materials use presigned direct-to-R2 uploads (default max 50 MB); videos use Bunny direct upload (default max 2 GB). Both limits are operator-configurable. Verify CORS and Workers limits in Phase 1. Keep originals/drafts private; generate a sanitized public cover derivative at publication. Markdown supports no links or images.

## Phase 2: Video and watermark

- Only approved owner may create upload session or play a ready video. Provider callbacks/status must be authenticated and cannot assign arbitrary IDs/state.
- Learner playback is not authorized until Phase 3a enrollment exists.
- Watermark identity is returned by server and cannot be chosen by client; under-15 uses guardian email. Use random repositioning, semi-transparent overlay, fullscreen container that includes overlay, and tamper detection that pauses playback. This is a deterrent, not prevention.
- Validate Bunny/HLS support, token expiry, fullscreen on Android/iOS, and the 60-second revocation bound. If Bunny cannot do this, research.md records fallback and limitation.

## Shared ledger rules (sale in Phase 3a; refunds and payouts in Phase 3b)

### Refunds, payout, and ledger

- Refund request is a distinct entity; the operator decides, may deny for heavy use or repeated requests, and cannot review their own item even if also teacher, buyer, or payee. The operator cannot review an item in which they are the applicant, course subject, requester/buyer, or payee. Refund window is 14 days. No usage-based eligibility rule applies in Phase 3b. A usage-based rule may be considered after Phase 4 progress logging.
- Approved refund is issued through Paymob and ledgered after verified result. Teacher payout is manually recorded monthly by an operator in Phase 3b, only for sales older than 14 days, with a configurable 200 EGP minimum and schedule. Paymob Marketplace/Send is out of scope pending research.
- Sale: `net = price - gateway_fee`; `commission = plan_rate × net`; teacher share is the remainder. Gateway fee rate is configured and snapshotted. Half-up to piaster for fee/commission; integer piasters throughout. The four ledger account dimensions are payment clearing, platform revenue, teacher payable, and gateway fee expense. Positive is debit and negative is credit. The single balancing rule is that every journal event sums to zero; the sale journal does not sum to captured price. A Free 500 EGP sale journals payment clearing `+50,000`, platform revenue `-11,528` (commission plus fee), and teacher payable `-38,472` piasters (sum `0`). Fee settlement journals gateway fee expense `+1,910` and payment clearing `-1,910` (sum `0`), leaving net platform revenue of 9,618 piasters.
- Sale earnings enter teacher payable when confirmed, but are withdrawable only after `eligible_at` (sale time + 14 days); the eligible balance includes only matured sale credits and is reduced by linked fee allocations, refunds, and payouts. Teacher payable due is the negative of the signed sum of teacher-payable entries (positive debit/negative credit). Refund reverses the whole sale: payment clearing `-50,000`, platform revenue `+11,528`, teacher payable `+38,472` piasters (sum `0`). The non-returned fee allocation is a separate zero-sum journal: platform revenue `+382`, teacher payable `+1,528`, gateway fee expense `-1,910`; both fee-share entries are explicit and the teacher's debit balance carries against future payable. Pro allocation is platform/teacher 191/1,719 and Ultra 96/1,814 piasters. These entries define accounting only; payout maturity is separate from refund eligibility.
- SC-005 is verified by checking every journal sums to zero and account balances equal their entry sums. SC-015 is verified by the 14-day withdrawability gate, sale reversal, fee allocation, and zero-sum journals. The illustrative fee schedule is 2.75% + 3 EGP plus 14% VAT on fee, not contractual. For 500 EGP, fee 19.10, net 480.90; Free commission/share 96.18/384.72; Pro 48.09/432.81; Ultra 24.05/456.85.

## Phase 3a: Paymob, enrollment, email, authenticated lessons

### Course and plan payment

1. Eligible learner selects purchase. Server creates Paymob order/intention and redirects to Paymob checkout. Plan purchase uses the same flow as a one-time monthly payment.
2. Paymob webhook authenticity is verified as official docs require. The verified event is processed idempotently, including duplicate, late, and out-of-order delivery; a reconciliation job checks gateway status.
3. Only a verified successful event creates paid enrollment. Browser return never creates access. While webhook is late, show “payment being confirmed”.
4. States: pending, paid, failed, expired, refunded. A zero-priced course auto-enrolls with no payment or ledger sale.
5. Test against Paymob TEST account. Switch to live only after all flows are confirmed and Paymob merchant verification is complete. Individual onboarding without commercial registration/tax card is unverified and open.

### Enrollment and access

- Paid course access requires successful payment and current active enrollment. Pending/failed/expired/refunded do not grant access.
- Scheduled job flips expired state; every access check also compares server time. Unique current-enrollment constraint covers only non-expired rows. Renewal creates a new immutable row; access duration uses calendar months. Grace period is 3 days. Early renewal begins at prior end, after expiry at confirmation. A started exam attempt may finish after course expiry.
- Owner deletion is blocked while active enrollments exist. Operator takedown is separate and stops access, including unlimited access; refund is separately reviewed. Teacher suspension blocks new sales/publication but does not stop existing learners unless course is taken down.

## Phase 3b: Refunds, payouts, MCQ practice

- Refund requests are within 14 days. The operator decides and may deny for heavy use or repeated requests; Phase 3b has no usage-based eligibility rule. A usage-based rule may be considered after Phase 4 progress logging.
- Payouts are manual and monthly, only for sales older than 14 days, with operator-configurable minimum 200 EGP and schedule.
- MCQ practice in separate course-question and course-answer tables: exam `questions`, exam `answers`, and migration 0024 remain unchanged. Only owners author. Active enrollment is checked for reads/answers; hide the correct choice until submission, evaluate server-side, and make retries idempotent. Essay/short-answer remains future work.
- Draft the course-specific privacy/content policy before live launch; it does not block development.

## Phase 4: Public catalog and progress

- Public catalog/search return real published courses only and no private fields. Progress/resume begins here; progress never grants exam access.

## Phase 5: Course-linked exams (future only)

Requires a new approved spec and must preserve existing exam permission, timing, session, answer-key secrecy, and grading rules. Course enrollment alone never grants exam access.

## Open questions and phase mapping

Phase 1: verify upload CORS/Workers limits; teacher terms/legal review and course privacy/content policy before live. Phase 2: verify Bunny behavior. Phase 3a: Paymob individual merchant onboarding and email provider/pricing. Phase 3b: actual fee schedule and fee-split confirmation, tax/legal collection approval, and Paymob Marketplace/Send. Automatic renewal is future work; owner progress visibility remains open. Options are in `spec.md`. Future course-exam linking remains outside Phases 1–4.
