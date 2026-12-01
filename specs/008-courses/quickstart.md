# Quickstart: Courses Pilot Planning and Operations

This is a planning checklist, not an implementation script. Live payments remain disabled until legal, finance, Paymob verification, and open policy gates are resolved.

## Before Phase 1

1. Confirm branch `008-courses`; inspect and preserve unrelated working-tree changes.
2. Review `spec.md`, `plan.md`, `research.md`, `data-model.md`, `tasks.md`, and [courses-pilot.md](./contracts/courses-pilot.md).
3. Resolve registration scope, payer policy for ages 15–17, age-band vs DOB, teacher legal terms, cover policy, upload architecture/sizes, Markdown links/images, and platform-wide video safety default. Do not invent values.
4. The project owner provisions the first operator once using service-role SQL to insert the user ID in the private capability table. Verify no UI/API grants operator capability. Then verify `/operator` server-side authorization and self-review denials.
5. Set plan rows: Free 0 EGP/month, 3 paid courses, 20%; Pro 500 EGP/month, 15, 10%; Ultra 1000 EGP/month, 50, 5%. All new teachers default to Free. The one free-priced course (max 5 hours) is separate.
6. Teacher accepts terms version/timestamp and operator approves teacher before publication. Do not use real learner data before legal review.

## Phase 1: Eligibility, operator, plans, authoring, materials

- Verify under-4 denial; guardian-created/consented/payer flow under 15; learner or guardian consent at 15–17; publishers at least 18 and approved.
- Check consent and teacher terms versions/timestamps, guardian-learner link, and guardian watermark identity for under-15 learner.
- Check operator capability, `/operator` actions and no self-review when the operator is also the teacher, buyer, or payee for an application/course/refund/payout.
- Check course authoring, first-course review, safe Markdown, owner-only materials, plan/configuration records, paid-course limits, and free-priced course count.
- Upload implementation is blocked until Cloudflare Workers R2 binding vs presigned direct-to-R2, CORS/request size constraints, separate material/video limits, and cover visibility are resolved.
- For test-first SQL security, create tables with RLS enabled and no policies; authorized allow-tests must fail because the policy is absent. A missing relation failure is not valid red evidence.

## Phase 2: Video and watermark

- Start a Bunny trial only when Phase 2 starts. Validate ready/failed processing, protected HLS access, tokens on manifests and segments, and Android/iOS playback/fullscreen.
- Verify server-returned identity overlay, random repositioning, semi-transparency, fullscreen container and tamper-pause behavior. For under-15, identity is guardian email. This deters casual removal; it cannot prevent removal or recording.
- Validate 5-hour free-course cap using provider-confirmed `duration_seconds` here, not Phase 1.
- Measure revocation and target 60 seconds unless trial evidence supports another value. Record any Bunny limitation and fallback in `research.md`.

## Phase 3: Paymob, learner access, MCQ, refunds, payouts

- Use Paymob TEST account only. Server creates order/intention and redirects to Unified Checkout. A verified Paymob webhook is the only source of payment confirmation; browser return gives no access.
- Verify HMAC per official Paymob docs, duplicate/late/out-of-order callback idempotency, reconciliation against gateway status, and “payment being confirmed” state.
- Test one-time monthly plan purchases through the same Paymob flow. Renewal is manual; the 7-day/1-day reminder channel and delivery pipeline are blocked on OQ27. The recommended grace period is 3 days, pending decision.
- Test enrollment state, expiry scheduled job plus access-time check, immutable renewal row, course takedown (including unlimited access), and teacher suspension behavior.
- Test MCQs using separate course tables. Verify exam questions, exam answers, and migration 0024 trigger are unchanged; authoring is owner-only; answer is server-evaluated and retries do not expose correct choice.
- Resolve refund eligibility data source before implementation. Verify distinct operator adjudication, Paymob refund and fee allocation, integer-piaster ledger, manual payout recording, negative carry-forward, and no self-review.
- Live use requires confirmed Paymob merchant verification, legal/finance approval, fee contract, and resolution of blocking Open Questions. Individual onboarding eligibility and wallet recurring support remain unverified until Paymob confirms.

## Phase 4: Public catalog and progress

- Verify only real published courses appear in catalog/search and no private metadata or synthetic fixture appears in production.
- Test progress/resume, privacy, expiry persistence, and no exam authorization side effect. Authenticated purchase and lesson navigation were delivered in Phase 3.
- Review Arabic/English, RTL/LTR, light/dark, responsive widths, keyboard/focus, loading/empty/error states, and Manjam shared tokens.

## Money examples

All values are integer piasters; fee/commission use half-up rounding and teacher share is the remainder. Illustrative only pending Paymob contract: fee 2.75% + 3 EGP plus 14% VAT on fee. For 500 EGP, fee 19.10 and net 480.90. Free commission/share: 96.18/384.72; Pro: 48.09/432.81; Ultra: 24.05/456.85. The sale and refund account entries balance to zero per journal event as detailed in `data-model.md` and `research.md`; Free refund fee allocation is 3.82/15.28 (platform/teacher), Pro 1.91/17.19, and Ultra 0.96/18.14.

## Test and release evidence

- For each logic item, record red failure for intended missing behavior, then implementation and green result. RLS red tests use existing tables with RLS but no policies or valid fixtures.
- Confirm all tables have RLS and intended grants; operator self-review is denied; Paymob callbacks are authentic and idempotent.
- Keep Paymob keys server-only. The course checkout uses Paymob's verified callback flow.
- Future course-exam linking and automatic recurring plan billing require new approved scope. Essay/short-answer practice remains future work.
