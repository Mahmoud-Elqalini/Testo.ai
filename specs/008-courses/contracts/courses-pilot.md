# Contracts: Courses Pilot (Phases 1–4)

Every operation is server-authorized. IDs, roles, statuses, prices, access state, and payment outcomes supplied by a client never grant authority.

## Shared rules

- Derive the caller from the verified session. Check server time for age eligibility, payment, expiry, cancellation, and token issuance.
- Deny by default with RLS on every new table. Operator capability is in a private table and checked server-side. The owner provisions primary and independent backup capabilities by service-role SQL and verifies both before pilot. No UI/API can grant it.
- `/operator` is a separate route. Operator manages teacher approval, first-course review, refund adjudication/recording, payouts, plan/configuration, free-course limits, and upload-size settings. Teacher approval/first-course review use one operator who is not the subject. A refund has one operator decision, and that operator cannot be requester, buyer, beneficiary, course owner/teacher, or payee. Only payout and teacher-debit write-off use two distinct operators; neither may be payee/affected teacher. A backup operator is provisioned before the first payout.
- Phase 1 development uses a placeholder teacher terms-version string; final legal text gates live launch only. Teacher approval/rejection is shown in product in Phase 1; email versions begin through the Phase 3a outbox.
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
| Adjudicate/record refund | Deny | Deny | Deny for own course | Request own refund | If policy permits request | One decision; decider is not requester/buyer/beneficiary/course owner/teacher/payee |
| Record payout | Deny | Deny | Cannot self-record | Deny | Deny | Two distinct operators; neither is payee |
| Manage plan/configuration | Deny | Deny | Own plan purchase only | Deny | Deny | Allow |

All new registrations are age-checked from private date of birth (server/RLS only; never exposed). Age, consent, authentication and payer decisions follow `spec.md` G2/FR-025. Record guardian link and consent; guardian presence never grants course access by itself.

Configuration pilot defaults follow `spec.md` G24: 2-day refund review buffer; retry limits of 3; 20 video upload sessions per teacher/day; 3 concurrent video uploads/processing; 6-hour session TTL matching Bunny `AuthorizationExpire`; daily payout cap 2,000,000 piasters; teacher-debit reserve cap 200,000 piasters; monthly payout schedule/minimum 200 EGP; 50 MB material and 2 GB video size. Payments are OFF until live gates pass, uploads ON, payouts OFF until first two-operator-approved payout. Money is integer piasters.

## Phase 1: Eligibility, operator, plans, authoring, materials

- Deny accounts below age 4. Under 15 requires a guardian aged 18+ to create/link the account, consent, and pay; ages 15–17 allow learner or linked guardian consent/payment. Store terms version and timestamp. Publisher must be 18+ and approved.
- Live signup is disabled until Supabase Auth confirmation email delivery is tested using custom SMTP; this is independent of the Phase 3a product-email outbox.
- Keep a guardian-learner relation, consent record, and teacher terms acceptance separate from profile roles.
- Owner may author only after acceptance/approval prerequisites. First course requires operator review; later course publishing follows spec. No reviewer self-review.
- Operator route is separately authorized. The owner provisions a primary and backup operator in the private capability table; both are tested before pilot.
- Free/Pro/Ultra values are 0/500/1000 EGP monthly, 3/15/50 paid courses, 20%/10%/5%, and 20/100/500 total video hours. Video-hour caps live on Plan in `video_hour_cap_hours`; they are not duplicated in Configuration. The free-priced course (maximum 5 hours) counts toward the cap. Publish enforces the paid-course cap; on expiry/downgrade existing courses remain published but new publication is blocked.
- Materials use presigned direct-to-R2 uploads (default max 50 MB); videos use Bunny direct upload (default max 2 GB). Both limits are operator-configurable. Verify CORS and Workers limits in Phase 1. Keep originals/drafts private; generate a sanitized public cover derivative at publication. Markdown supports no links or images.
- Course status is constrained to draft, in_review, published, unpublished, and taken_down. Unpublished removes catalog/search visibility and blocks new purchases, but active learners keep access through enrollment end and prior learners may renew; only operator takedown immediately blocks existing access, including finite and unlimited enrollments. Refunds are reviewed separately. Store takedown time, operator, reason, and `deleted_at`. Use soft deletion; hard delete is prohibited after any enrollment or while free-course counting applies. A soft-deleted free-priced course remains counted.

## Phase 2: Video and watermark

- Only approved owner may create upload session or play a ready video. Provider callbacks/status must be authenticated and cannot assign arbitrary IDs/state.
- Learner playback is not authorized until Phase 3a enrollment exists.
- Watermark identity is returned by server and cannot be chosen by client; under-15 uses guardian email. Use random repositioning, semi-transparent overlay, fullscreen container that includes overlay, and tamper detection that pauses playback. This is a deterrent, not prevention.
- Validate Bunny/HLS support, token expiry, fullscreen on Android/iOS, and the 60-second revocation bound. If Bunny cannot do this, research.md records fallback and limitation.
- Deny a new Bunny upload session when ready, non-deleted teacher video seconds already reach the Plan cap. Upload sessions are only for concurrency counting and expiry (six-hour default, equal to Bunny `AuthorizationExpire`); cleanup releases expired sessions. At most 3 videos per teacher may be uploading/processing at once; the operator can configure this limit. Serialize the per-teacher cap check when processing confirms duration; count only ready, non-deleted videos, including unpublished courses and the free-priced course. Mark over-cap videos `rejected_over_limit`, show a localized owner message, keep the lesson not publish-ready, and request Bunny deletion immediately. Reconciliation retries failed deletes and finds orphans. Do not reserve duration; no OQ blocks Phase 2 activation beyond the existing Bunny trial checks.

## Shared ledger rules (sale in Phase 3a; refunds and payouts in Phase 3b)

### Refunds, payout, and ledger

- Refund request is a distinct entity; the operator decides, may deny for heavy use or repeated requests, and cannot review their own item even if also teacher, buyer, or payee. The operator cannot review an item in which they are the applicant, course subject, requester/buyer, or payee. Refund window is 14 days. No usage-based eligibility rule applies in Phase 3b. A usage-based rule may be considered after Phase 4 progress logging.
- Approved refund is issued through Paymob and ledgered after verified result. Teacher payout is manually recorded monthly by an operator in Phase 3b, only for sales older than 14 days, with a configurable 200 EGP minimum and schedule. Paymob Marketplace/Send is out of scope pending research.
- Ledger accounts include `payment_clearing`, `platform_cash`, `platform_revenue`, `teacher_payable`, `gateway_fee_expense`, `platform_funding`, `platform_expense`, `settlement_variance`, and `teacher_debit_reserve`. `payment_clearing` is the platform's cash/settlement control asset: a debit means money owed to or held for the platform by the gateway. `platform_cash` records funds received to the platform account. Positive is debit and negative is credit. Every journal event's signed entries sum to zero; no sale batch is compared to captured price.
- Record actual collected amount, actual fee, and settlement batch ID; reconcile against gateway settlement daily and post unresolved differences to the temporary `settlement_variance` account. Plan payments/refunds use `plan_purchase`/`plan_refund` journals, but recognition mapping remains gated on accountant approval.
- For a 500 EGP Free sale (50,000 piasters; illustrative fee 1,910; net 48,090; commission 9,618; teacher share 38,472), the sale journal is payment clearing `+50,000`, platform revenue `-11,528`, teacher payable `-38,472` (sum `0`). Fee settlement is gateway fee expense `+1,910`, payment clearing `-1,910` (sum `0`). Gateway payout received is platform cash `+48,090`, payment clearing `-48,090` (sum `0`).
- For an in-window refund after gateway settlement, reverse the sale against cash: platform cash `-50,000`, platform revenue `+11,528`, teacher payable `+38,472` (sum `0`). Fee-loss allocation is platform revenue `+382`, teacher payable `+1,528`, gateway fee expense `-1,910` (sum `0`). Platform cash is short 1,910 piasters; a platform top-up journal debits platform cash `+1,910` and credits platform funding `-1,910` (sum `0`). The teacher payable debit is 1,528 piasters; the platform revenue debit is 382 piasters. Since payout only includes sales older than 14 days, this teacher share was not paid out; its fee debit carries forward against future earnings. If the teacher leaves or becomes inactive with no future earnings, an operator uses the configured write-off trigger to post `teacher_debit_write_off`: teacher payable `-1,528` (credit), platform expense `+1,528` (debit), sum `0`. The platform absorbs it and never requests repayment. Pro allocation is platform/teacher 191/1,719 and Ultra 96/1,814 piasters. These integer examples balance per journal.
- For an allowed exception refund after the 38,472-piaster teacher payout was already posted (takedown, fraud, or chargeback), reverse the sale and fee allocation as above. The teacher debit is 40,000 piasters (the 38,472 paid share plus 1,528 fee allocation), carried against future earnings or written off to platform expense by two distinct operators, neither the affected teacher/payee. The platform absorbs it and never requests repayment. See the complete journal sequence in `data-model.md`.
- Sale earnings enter teacher payable when confirmed. Withdrawable value is calculated per sale only after `matured_at` and while no refund hold is open; posted refund-fee allocation and payout affect that sale once. Never subtract a sale reversal a second time when the credit is already immature or held. Teacher payable due is the credit-minus-debit balance of its journal lines. SC-005 checks this derivation and balanced journals; SC-015 checks the maturity gate, open holds, refund allocation exactly once, and zero-sum events. A payout debits teacher payable and credits platform cash for the same amount.
- SC-005 is verified by checking every journal sums to zero and account balances equal their entry sums. SC-015 is verified by the 14-day withdrawability gate, sale reversal, fee allocation, and zero-sum journals. The illustrative fee schedule is 2.75% + 3 EGP plus 14% VAT on fee, not contractual. For 500 EGP, fee 19.10, net 480.90; Free commission/share 96.18/384.72; Pro 48.09/432.81; Ultra 24.05/456.85.

## Phase 3a: Paymob, enrollment, email, authenticated lessons

### Course and plan payment

1. Eligible learner or permitted payer selects purchase. For a course order, the server stores `beneficiary_learner_user_id`; under 15 the buyer must be the linked guardian aged 18+, ages 15–17 allow the learner or linked guardian aged 18+, and otherwise the learner must be buyer. The buyer/beneficiary rule is enforced as a cross-row database constraint/trigger. Teacher-plan orders have no beneficiary. Plan purchase uses the same one-time monthly Paymob flow. An early teacher-plan renewal starts exactly at the current period's `ends_at`; a per-teacher no-overlap constraint applies.
2. Paymob webhook authenticity is verified as official docs require. The verified event is processed idempotently, including duplicate, late, and out-of-order delivery; a reconciliation job checks gateway status.
3. Only a verified successful event creates enrollment for the stored beneficiary learner. Browser return never creates access. While webhook is late, show “payment being confirmed”.
4. Payment states are `pending`, `paid`, `failed`, `expired`, `partially_refunded`, or `refunded`; fulfillment states are `pending`, `fulfilled`, `paid_unfulfilled`, `refund_pending`, `refund_failed`, or `refunded`. A verified late success after order expiry remains inaccessible and goes through `paid_unfulfilled` recovery; after 3 default fulfillment retries, one eligible operator decides the refund before the automatic Paymob command is sent. A zero-priced course auto-enrolls without a payment order or ledger sale; age/eligibility checks and the enrollment non-overlap constraint still apply.
5. Test against Paymob TEST account. Switch to live only after all flows are confirmed and Paymob merchant verification is complete. Individual onboarding without commercial registration/tax card is unverified and open.

### Enrollment and access

- Paid course access requires successful payment and current active enrollment. Pending/failed/expired/refunded do not grant access.
- An unpublished course remains accessible to active learners through their enrollment end and prior learners may renew; it is absent from catalog/search and new buyers cannot purchase it. Only operator takedown immediately stops existing access.
- A half-open validity-range exclusion constraint prevents any overlap among scheduled/active rows for the same `(course_id, learner_user_id)`; concurrent conflicts fail with SQLSTATE `23P01`. The expiry job or access-time check first expires elapsed rows, then activates a scheduled row when `starts_at <= now()`; each access check compares server time. Renewal inserts a new immutable row; early renewal begins at prior end, after expiry at payment confirmation. Access duration uses calendar months. Learners have no grace period. A started exam attempt may finish after course expiry.
- Hard delete is prohibited after any enrollment or while free-course counting applies; courses are soft-deleted. A soft-deleted free-priced course remains counted. Operator takedown immediately stops access, including unlimited access; refund is reviewed separately. Teacher suspension blocks new sales/publication but does not stop existing learners unless course is taken down.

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
