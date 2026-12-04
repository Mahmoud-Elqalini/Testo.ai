# Quickstart: Courses Pilot Planning and Operations

This is a planning checklist, not an implementation script. Live payments remain disabled until legal, finance, Paymob verification, and open policy gates are resolved.

## Before Phase 1

1. Confirm branch `008-courses`; inspect and preserve unrelated working-tree changes.
2. Review `spec.md`, `plan.md`, `research.md`, `data-model.md`, `tasks.md`, and [courses-pilot.md](./contracts/courses-pilot.md).
3. Apply age, consent, authentication, payer and verification decisions from `spec.md` G2/FR-025. Phase 1 uses a placeholder teacher terms version; final legal text gates live launch only. Configure and test custom SMTP delivery for Supabase Auth confirmation before enabling live signup; this is separate from the Phase 3a transactional outbox.
4. The project owner provisions a primary and independent backup operator using service-role SQL to insert their user IDs in the private capability table. Verify each can authenticate and perform a permitted action, no UI/API grants operator capability, and the second operator is available before the first payout. Teacher/course review and refunds use one eligible operator; payouts/write-offs use two distinct operators, neither the payee/affected teacher.
5. Set plan rows: Free 0 EGP/month, 3 paid courses, 20%; Pro 500 EGP/month, 15, 10%; Ultra 1000 EGP/month, 50, 5%. All new teachers default to Free. The one free-priced course (max 5 hours) counts toward configured total video-hour caps: Free 20h, Pro 100h, Ultra 500h.
6. Teacher records the placeholder terms version/timestamp and the operator approves the teacher before publication. Final legal terms text and post-account consent retention gate live launch; do not use real learner data before required legal review.
7. Configure pilot defaults from `spec.md` G24: 2-day refund review buffer; retry limits 3; 20 video upload sessions per teacher/day; 3 concurrent video uploads/processing; 6-hour TTL matching Bunny `AuthorizationExpire`; daily payout cap 2,000,000 piasters; teacher-debit reserve cap 200,000 piasters; monthly payout schedule/minimum 200 EGP; material/video limits 50 MB/2 GB. Payments OFF until live gates pass, uploads ON, and payouts OFF until first two-operator-approved payout.

## Phase 1: Eligibility, operator, plans, authoring, materials

- Verify under-4 denial; under-15 guardian age 18+ for account creation/linking, consent, and payment; learner or guardian consent/payment at 15–17; publishers at least 18 and approved.
- Check minimal consent evidence (who, terms version, timestamp), placeholder teacher terms version/timestamp, guardian-learner link, private DOB and watermark behavior against `spec.md` G2/FR-025. Confirm Auth confirmation emails deliver through configured custom SMTP before live signup.
- Check operator capability and `/operator` actions: teacher approval/first-course review use one operator with no subject self-review; refunds use one decider outside requester/buyer/beneficiary/course owner/teacher/payee; only payout/write-off use two-person approval.
- Check course authoring, request-form teacher intake reviewed in `/operator`, Phase 1 in-product teacher approval/rejection status, first-course review, constrained course status/soft-delete and free-course counting, Markdown without links/images, owner-only materials, plan/configuration records, paid-course limits, and Plan-stored video-hour caps.
- Verify materials upload by presigned direct-to-R2 and videos by Bunny direct upload; default operator-configurable limits are 50 MB/material and 2 GB/video. Verify CORS and Workers limits in Phase 1. At publication generate a sanitized public cover derivative; originals and drafts remain private.
- For test-first SQL security, create tables with RLS enabled and no policies; authorized allow-tests must fail because the policy is absent. A missing relation failure is not valid red evidence.

## Phase 2: Video and watermark

- Start a Bunny trial only when Phase 2 starts. Validate ready/failed processing, protected HLS access, tokens on manifests and segments, and Android/iOS playback/fullscreen.
- Verify server-returned identity overlay, random repositioning, semi-transparency, fullscreen container and tamper-pause behavior. For under-15, identity is guardian email. This deters casual removal; it cannot prevent removal or recording.
- Validate the 5-hour free-priced course cap using provider-confirmed `duration_seconds`; it counts toward the total plan-hour cap.
- Confirm session admission is denied when ready, non-deleted teacher video seconds reach the Plan cap. Verify upload sessions count only toward concurrency, expire after six hours (Bunny `AuthorizationExpire`), and cleanup releases expired sessions; max concurrency default is 3 and daily attempt limit is 20 sessions per teacher.
- When provider processing completes with confirmed duration, verify only ready/non-deleted videos count, including unpublished courses and the free-priced course. Verify an over-cap asset is `rejected_over_limit`, shows a localized owner message, and prevents lesson publish readiness.
- Verify per-teacher serialization when multiple videos finish concurrently. Verify an over-cap rejection immediately requests Bunny deletion and reconciliation retries failed deletion until it succeeds.
- Verify access revocation completes within 60 seconds. Record any Bunny limitation and fallback in `research.md`.

## Phase 3a: Paymob checkout, enrollment, reminders, authenticated lessons

- Use Paymob TEST account only. Server creates order/intention and redirects to Unified Checkout. A verified Paymob webhook is the only source of payment confirmation; browser return gives no access.
- For course orders, verify the stored beneficiary is the learner and buyer rules are age-specific: under 15 only the linked guardian aged 18+; ages 15–17 the learner or linked guardian aged 18+; otherwise the learner. The verified webhook enrolls the beneficiary. Teacher-plan orders have no beneficiary.
- Verify HMAC per official Paymob docs, duplicate/late/out-of-order callback idempotency, reconciliation against gateway status, and “payment being confirmed” state.
- Test expired-order payment, a second concurrently paid order, and mid-flight course takedown: each paid-but-unfulfilled order stays inaccessible, retries fulfillment 3 times by default, then requires one eligible operator refund decision before the Paymob command; verify/retry its result, and escalate terminal failure.
- Test one-time monthly plan purchases through the same Paymob flow. Renewal is manual; early renewals start at current `ends_at` without period overlap. The 3-day grace period applies only to teacher plan periods. 7-day/1-day reminders use the Phase 3a email outbox. Test localized AR/EN messages, idempotency, bounded retries, approval/rejection and refund-decision emails via the narrow HTTP API adapter. Provider choice/pricing remains open.
- Test enrollment state, calendar-month expiry with no learner grace period, scheduled-renewal activation via job and access-time check, immutable renewal row, immediate course takedown for finite and unlimited access, owner cancellation with reason/audit/immediate access stop, and teacher suspension behavior. A started exam attempt may finish after expiry. Test the 3-day grace only for teacher plan periods. Existing courses stay published after plan expiry/downgrade; new publishing is blocked.
- Verify unpublished courses disappear from catalog/search and reject new purchases, while active learners retain access until enrollment end and existing learners can renew; only operator takedown stops existing access immediately.
- Live use requires confirmed Paymob merchant verification, legal/finance approval, fee contract, and resolution of blocking Open Questions. Individual onboarding eligibility and wallet recurring support remain unverified until Paymob confirms.

## Phase 3b: Refunds, payouts, MCQ practice

- Verify 14-day refund requests with operator decisions, including denial for heavy use/repeated requests. No usage-based eligibility rule applies in Phase 3b; one may be considered after Phase 4 progress logging.
- Verify Paymob refund and fee allocation, balanced integer-piaster ledger, and manual monthly payouts only for sales older than 14 days, with configurable 200 EGP minimum and schedule, teacher debit carry-forward against future earnings, post-payout exception debt equal to the full paid teacher share plus fee allocation (40,000 piasters in the example), two-person-approved write-off if no future earnings, no repayment request to teachers, one eligible refund decider, and two-person payout/write-off approval.
- Verify separate MCQ course tables, owner-only authoring, active-enrollment access, server evaluation, and idempotent retries.
- Draft course-specific privacy/content policy before live launch; this does not block development.

## Phase 4: Public catalog and progress

- Verify only real published courses appear in catalog/search and no private metadata or synthetic fixture appears in production.
- Test progress/resume, privacy, expiry persistence, and no exam authorization side effect. Authenticated purchase and lesson navigation were delivered in Phase 3a.
- Review Arabic/English, RTL/LTR, light/dark, responsive widths, keyboard/focus, loading/empty/error states, and Manjam shared tokens.

## Money examples

All values are integer piasters; fee/commission use half-up rounding and teacher share is the remainder. Illustrative only pending Paymob contract: fee 2.75% + 3 EGP plus 14% VAT on fee. For 500 EGP, fee 19.10 and net 480.90. Free commission/share: 96.18/384.72; Pro: 48.09/432.81; Ultra: 24.05/456.85. The sale and refund account entries balance to zero per journal event as detailed in `data-model.md` and `research.md`; Free refund fee allocation is 3.82/15.28 (platform/teacher), Pro 1.91/17.19, and Ultra 0.96/18.14.

## Test and release evidence

- For each logic item, record red failure for intended missing behavior, then implementation and green result. RLS red tests use existing tables with RLS but no policies or valid fixtures.
- Confirm all tables have RLS and intended grants; operator self-review is denied; Paymob callbacks are authentic and idempotent.
- Keep Paymob keys server-only. The course checkout uses Paymob's verified callback flow.
- Future course-exam linking and automatic recurring plan billing require new approved scope. Essay/short-answer practice remains future work.
