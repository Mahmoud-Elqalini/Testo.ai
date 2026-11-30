# Quickstart: Courses Pilot Planning and Operations

This is a planning checklist, not an implementation or migration script. Do not accept real learner payments until the pre-pilot gates below are resolved and reviewed.

## Prerequisites and decisions

1. Confirm this checkout is on branch `008-courses` and inspect `git status`; preserve any unrelated working-tree changes.
2. Read `spec.md`, `research.md`, `plan.md`, [data-model.md](./data-model.md), and [courses-pilot.md](./contracts/courses-pilot.md).
3. Treat the approved minimum age/guardian policy and refund criteria as pending legal review before accepting real learners/payments. Keep plan prices, Free/Pro/Ultra video-hour and viewing limits, tier assignment, payout schedule/minimum, tax/legal collection status, and terms/privacy/content ownership open. Commission defaults (20%/10%/5%) are configurable and snapshotted per sale; do not invent plan prices or limits.
4. Define secure first-operator provisioning and teacher approval request/review flow. Confirm the current account identity remains role-free.
5. Set approved pilot policy for materials/receipts and consent retention, allowed upload formats, one operator-configured maximum size per uploaded file, video access expiry, guardian email watermark disclosure, transfer-reference handling, and free-priced course enrollment before final contracts. Do not invent an upload-size value; keep uploads disabled until configured.

## Accounts and setup timing

| When | Account/action | Required configuration (server-only unless marked public) | Cost to budget |
|---|---|---|---|
| Before Phase 1 shared storage testing | Existing Supabase project; create Cloudflare account and R2 Standard bucket with private access. Create scoped credentials, not an account-wide browser key. | `R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_S3_ENDPOINT`. Existing Supabase keys remain as already configured; service-role key must stay server-only. | R2 Standard first 10 GB-month and 1m Class A/10m Class B ops monthly free; then $0.015/GB-month, $4.50/million Class A, $0.36/million Class B. Egress free. |
| Only when Phase 2 starts | Create Bunny account/library and begin the 14-day no-card trial. Configure private library, token authentication, allowed domains, direct file protection. Test Egypt fixed/mobile and HLS token expiry before accepting real video traffic. | `BUNNY_STREAM_LIBRARY_ID`, `BUNNY_STREAM_API_KEY`, `BUNNY_STREAM_TOKEN_AUTH_KEY`; playback hostname can be client-visible if needed, but no signing/API key can be. | 14-day trial; then $1 monthly minimum, storage from $0.01/GB, standard MENA delivery $0.06/GB or volume network from $0.005/GB. No encoding/player/security fee listed. Optional Enterprise DRM is not included in pilot cost. |
| Before Phase 3 payment requests | Establish platform-owned wallet/InstaPay receiving accounts and operator access. Confirm accountant/legal review and published payment/refund terms. Do not connect personal teacher accounts unless explicitly approved by legal/finance policy. | Payment instructions are operator-managed server configuration/database content; no client-settled payment secret. Keep receipt access behind server checks. | Account fees/transfer fees were not provided in research and depend on selected provider/account terms; get written fee schedule before launch. |
| Before Phase 4 public catalog | Enable alerts and review real R2/Bunny usage and access logs. Verify published public projection and clean removal of 006 development fixture from production responses. | Same R2/Bunny server secrets; no new client-exposed credentials. | Usage dependent; no defensible fixed monthly estimate until uploaded GB and watch-delivery GB are measured. |

Pricing snapshots are from 2026-11-30 planning research: [Bunny Stream](https://bunny.net/pricing/stream/), [Cloudflare R2](https://developers.cloudflare.com/r2/pricing/). Recheck prices, trial conditions, taxes, currency conversion, and account eligibility before purchase. Existing Supabase/app hosting costs are not itemized here because they are already provisioned and no pricing tier/usage is specified.

## Phase release walkthrough

### Phase 1: Eligibility, approval, authoring, and materials

- Configure R2 private bucket and verify no public object path is reachable.
- Use test accounts for operator, approved owner, unapproved account, unrelated account, and learner.
- Test age eligibility: under-4 denial; guardian-created/consented account and payer for under-15; learner-or-guardian consent at 15–17; publisher at least 18 and approved. Verify under-15 watermark uses guardian email. Do not enable real use before legal signoff.
- Complete first-operator provisioning and teacher request/review policy before enabling review screens.
- Confirm owner-only draft/lesson writes, same-owner optional group link, safe Markdown, one zero-priced course per teacher and configurable 5-hour cap, upload state, owner-only short-lived object access, and receipt privacy.
- Run failing-first then green logic/RLS tests; capture EN/AR, both themes, RTL/LTR desktop/mobile visual review before deploy.

### Phase 2: Video

- Start the Bunny trial at phase start. Use non-sensitive sample videos.
- Measure start time in Egypt on fixed/mobile connections and outside Egypt; compare network tiers if available.
- Verify provider tokens expire for the master playlist and every HLS segment, direct downloads are blocked, and the guardian email watermark is supported for learners under 15.
- Confirm interrupted, processing, and failed assets cannot be published/played. Record monthly storage and delivered GB baseline.
- Verify the one configured per-file size ceiling applies to video uploads. Phase 2 playback is owner-only; learner playback remains denied until Phase 3 adds enrollment schema, tests, and authorization.

### Phase 3: Manual website payment, learner access, questions, refunds, and payouts

- Do not enable real payment approval until legal/finance, age/consent, payment accounts, commission configuration, refund policy, and terms are approved.
- Exercise pending, duplicate reference, rejection/retry, approval retry/concurrency, renewal, finite/unlimited expiry, owner cancellation, each refund condition, manual refund and payout recording with test records.
- Verify no access before approval, after expiry, or after cancellation; tokens stop within the accepted short bound.
- Exercise the authenticated course detail/request journey through approval to lesson navigation, playback, and course/lesson questions without depending on public catalog/search. Prove question keys remain hidden until answer submission and active enrollment is required for list/answer operations.
- Reconcile sale/commission/share/refund/payout postings to append-only ledger entries. Manual payout recording does not establish a schedule/minimum. Do not use test receipts as real transaction evidence.

### Phase 4: Public catalog, search, and progress

- Verify only published courses appear on public home/search; test draft/unpublished IDs and private metadata for zero disclosure.
- Verify no synthetic 006 course seed appears in production or overrides live records.
- Confirm progress is private, bounded, persists after expiry/cancellation, and does not serve as an exam permission.
- Public catalog/search are introduced here; authenticated course detail, purchase entry, and learner lesson navigation are Phase 3 capabilities.
- Review responsive UI, empty/loading/error states, Manjam token use, and English/Arabic across both themes and directions.

## Test and release evidence

- For each logic item: commit the failing test, run it and record the expected failure, then implement, rerun focused tests, and run affected suites.
- Every RLS migration has an unauthorized-denial test. Verify every new table has RLS and explicit intended grants.
- Never use the service-role key in browser code. Scan build output and source for privileged credentials.
- Keep phase evidence with migration/test commit: schema/catalog inspection, security matrix, provider trial notes, usage figures, reconciliation, and visual screenshots.
- Phase 5 course-exam links and Phase 6 plan prices/subscriptions require future approved scope; course questions, commissions, refunds, and manual payout records are first-release scope.
