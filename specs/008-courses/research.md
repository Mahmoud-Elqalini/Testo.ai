# Research and Decisions (Input for Plan)

## Agreed

- Video provider: Bunny Stream direct uploads. Materials use presigned direct-to-R2 uploads. Phase 1 verifies CORS and Workers limits. Defaults are operator-configurable: 2 GB per video and 50 MB per material. Keep provider details outside course-domain rules.
- Course and teacher-plan payments use Paymob. Test with a Paymob TEST account first. Live Phase 3a requires merchant verification.
- Payment sequence: platform server creates Paymob intention/order; learner redirects to Unified Checkout; Paymob sends server callback; platform verifies callback authenticity, processes idempotently, then creates enrollment. Browser return does not grant access.
- Refunds are requested within 14 days; the operator may deny for heavy use or repeated requests. No progress/download-based eligibility rule is used in Phase 3b; a usage-based rule may be considered after Phase 4 progress logging. Refunds are issued through Paymob and represented in the append-only ledger. Teacher payouts are manual/monthly in Phase 3b, only for sales older than 14 days, minimum 200 EGP, with both threshold and schedule operator-configurable.
- First release plan purchase is a one-time Paymob payment for one calendar month; renewal is manual. Plan grace is three days. Expiry/downgrade leaves published courses live but blocks new publication. Total video-hour caps are operator-configured per plan: Free 20h, Pro 100h, Ultra 500h; the single free-priced course (max 5h) counts.
- Course/lesson practice is MCQ only. Existing exam questions/answers and migration 0024 trigger remain untouched.
- Phase 1 development uses placeholder teacher terms text/version and in-product approval/rejection status. Legal terms text gates live launch only; approval/rejection email versions start in the Phase 3a outbox.
- Under-15 accounts use a unique guardian-controlled login email alias, preferably a plus-address where supported. If aliases are unavailable, account creation waits for a supported unique alias. The guardian primary account email, resolved via the guardian link, is the watermark identity.
- Plan video-hour caps are stored on Plan. Enforce them when provider processing completes with confirmed duration; only ready, non-deleted videos count, including unpublished courses and the free-priced course. Over-cap videos are rejected and cannot make a lesson publish-ready.

Registration age checks apply to all new registrations and derive from private DOB stored server-side under RLS, never exposed. Under-15 guardian creates an account using a guardian-controlled email the child uses to sign in; link and consent are recorded. Ages 15–17 allow learner or guardian consent/payment. Consent proof is limited to who, terms version and timestamp, kept while the account exists; post-closure retention awaits legal review. The operator reviewing any item cannot review their own item even if also teacher, buyer or payee. At course publication, generate a sanitized public cover derivative; originals/drafts are private. Course and lesson Markdown have no links or images. Revocation bound is 60 seconds. A started exam attempt may finish after course expiry.

## Email Pipeline Decision

Phase 3a adds a small transactional outbox with unique idempotency key, delivery status, bounded retries and localized Arabic/English templates. One narrow adapter sends through an HTTP API provider. Events include 7-day and 1-day plan reminders, teacher approval/rejection and refund decisions. Provider selection and pricing verification remain open. The Constitution V reliability claim is satisfied by persisted outbox status, recipient/event/time and idempotent bounded-retry decisions; transport-level exactly-once delivery is not promised.

- [Create Intention](https://developers.paymob.com/paymob-docs/developers/intention-apis/create-intention): server creates a payment intention. Docs describe `notification_url` callbacks and `redirection_url`; the redirection is a browser journey and is not payment proof.
- [Unified Checkout / API integration path](https://developers.paymob.com/paymob-docs/integration-paths/apis): after intention creation, the customer can be shown Unified Checkout (redirect).
- [Transaction Callbacks](https://developers.paymob.com/paymob-docs/developers/webhook-callbacks-and-hmac/transaction-callbacks): transaction callback payload includes transaction and order identifiers and success/refund state; callback authentication is required.
- [HMAC](https://developers.paymob.com/paymob-docs/developers/webhook-callbacks-and-hmac/hmac): callback authenticity is verified by recomputing the HMAC with the configured secret and comparing it with the supplied value. Implement the exact current calculation from the page.
- [Transaction Inquiry and Reports](https://developers.paymob.com/paymob-docs/payments-and-features/core-features/transaction-inquiry-and-reports): inquiry APIs are for manual checks or as a fallback when callbacks are missed. Use gateway status reconciliation for late/missed events.
- [Refund API](https://developers.paymob.com/paymob-docs/developers/manage-payment-apis/refund): API refund requires transaction ID and amount; successful refunds generate callbacks against the parent transaction. Confirm full/partial behavior and actual account terms.
- [Create Subscription Plan](https://developers.paymob.com/paymob-docs/developers/subscription/create-subscription-plan): documented subscriptions use periodic deductions and a subscription plan API.
- [Create Card Token](https://developers.paymob.com/paymob-docs/developers/pay-with-saved-cards/create-card-token): documented saved-card flow creates tokenized card credentials. Automatic renewal is future work only; wallet support for this recurring/tokenized flow is **unverified** and must be confirmed before design.

The documentation establishes the described API concepts, not Manjam merchant approval, individual onboarding eligibility, final account fees, settlement timing, wallet-specific recurring support, or production availability. These remain **unverified** pending written Paymob/account confirmation. The illustrative 2.75% + 3 EGP fee and 14% VAT on the fee are examples only and must be confirmed in the Paymob contract.

## Money and Refund Calculation

- All amounts use integer piasters. Fee and commission round half-up to the nearest piaster; teacher share is the remainder so commission plus teacher share equals net.
- `net = price - gateway_fee`; `commission = plan_rate × net`; `teacher_share = net - commission`.
- The configurable fee rate and fixed fee are snapshotted per sale. Every journal event balances to zero; entries use positive = debit and negative = credit. `payment_clearing` is the platform's cash/settlement control asset: debit means money owed to or held for the platform by the gateway. `platform_cash` records received funds. Other account dimensions are platform revenue, teacher payable, gateway fee expense, and platform funding. Journal types include sale, fee settlement, gateway payout received, refund, refund fee allocation, payout, and platform top-up. A sale journal balances to zero, not to the captured price.
- Refund inside the 14-day window reverses the whole sale. Paymob does not return the gateway fee in the financial model; confirm actual treatment against the merchant contract. Fee loss is allocated by plan rate: platform bears `plan_rate × fee` (half-up) and teacher bears the remainder. The teacher share reduces future payable and can create a debit balance carried forward. Refund after payout is a negative adjustment to the next payable.

Worked examples (illustration only; confirm the fee schedule in the Paymob contract): on 500 EGP, fee = 19.10 EGP, net = 480.90 EGP. Free 20%: commission 96.18, teacher 384.72. Pro 10%: commission 48.09, teacher 432.81. Ultra 5%: commission 24.05, teacher 456.85.

For a 500 EGP Free sale (50,000 piasters; illustrative fee 1,910; net 48,090; commission 9,618; teacher share 38,472): sale journal payment clearing `+50,000`, platform revenue `-11,528`, teacher payable `-38,472` = `0`; fee settlement gateway fee expense `+1,910`, payment clearing `-1,910` = `0`; gateway payout received platform cash `+48,090`, payment clearing `-48,090` = `0`. For an in-window refund after payout, reverse against cash: platform cash `-50,000`, platform revenue `+11,528`, teacher payable `+38,472` = `0`. Fee-loss allocation is platform revenue `+382`, teacher payable `+1,528`, gateway fee expense `-1,910` = `0`. This leaves cash short by 1,910 piasters, covered by a platform top-up journal: platform cash `+1,910`, platform funding `-1,910` = `0`. Pro allocation is platform/teacher 191/1,719; Ultra is 96/1,814. All sums are integer piasters and each journal balances independently; the fee schedule remains illustrative and non-contractual.

Teacher payable due is the negative of the signed sum of teacher-payable entries. Withdrawable amount includes only sale credits whose `eligible_at` is at least 14 days after sale, less linked refund/fee adjustments and payouts; immature sale credits are excluded. SC-005 checks displayed balance derivation and zero journal sums. SC-015 checks maturity, refund allocation, and zero-sum journals.

## Bunny Stream and Storage Checks

- [Bunny Stream pricing](https://bunny.net/pricing/stream/) and [security options](https://bunny.net/docs/stream/security-options) were consulted for planning only. Recheck pricing before account setup.
- Phase 2 must validate viewer overlay, random repositioning, opacity, fullscreen container, tamper-pause behavior, and HLS token expiry on Android and iOS. The overlay deters casual removal; it cannot prevent removal or recording.
- Whether Bunny can meet every per-viewer overlay/fullscreen/tamper behavior is unverified until tested. If unsupported, fallback is a platform-rendered overlay around the player with best-effort reposition/pause detection; keep the limitation explicit.
- [Cloudflare Workers bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/) and [R2 presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/) inform the upload question. The repo has Cloudflare text bindings, ASSETS and IMAGES but no R2 binding. Presigned direct-to-R2 material uploads and Bunny direct video uploads are decided. Phase 1 must verify CORS, Workers constraints, and configured defaults; do not claim those limits are verified before then.

## Open Research

- Confirm individual merchant onboarding without commercial registration/tax card, merchant verification gates, real gateway fee schedule, and support for wallets and refunds in the selected account. Unverified until Paymob confirms.
- Confirm Paymob Marketplace/Send availability for Manjam and whether it can settle teacher payouts. Not in first release; manual operator payout records are the decided path.
- Confirm whether Paymob Subscriptions support wallets or rely on tokenized cards for the desired renewal flow. Unverified; do not design recurring billing now.
- Confirm watermark controls in Bunny player/HLS on Android/iOS; fallback as described above if unsupported.
- Before live launch, draft the course-specific privacy/content policy; it does not block development.
- Consent evidence retention after account closure requires legal review.
