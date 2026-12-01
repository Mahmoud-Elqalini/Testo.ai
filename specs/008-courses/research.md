# Research and Decisions (Input for Plan)

## Agreed

- Video provider: Bunny Stream. Material-storage target: Cloudflare R2, subject to the unresolved Workers upload/binding design. Keep provider details outside course-domain rules.
- Course and teacher-plan payments use Paymob. Test with a Paymob TEST account first. Live Phase 3 requires merchant verification.
- Payment sequence: platform server creates Paymob intention/order; learner redirects to Unified Checkout; Paymob sends server callback; platform verifies callback authenticity, processes idempotently, then creates enrollment. Browser return does not grant access.
- Refunds are issued through Paymob and represented in the append-only ledger. Teacher payouts are manually recorded by the operator in Phase 3.
- First release plan purchase is a one-time Paymob payment for one month; renewal is manual.
- Course/lesson practice is MCQ only. Existing exam questions/answers and migration 0024 trigger remain untouched.

## Paymob Documentation (official pages)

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
- The configurable fee rate and fixed fee are snapshotted per sale. Every journal event balances to zero across account entries; entries use positive = debit and negative = credit. The four account dimensions are payment clearing, platform revenue, teacher payable, and gateway fee expense. The sale journal balances against zero, not against the captured price.
- Refund inside the 14-day window reverses the whole sale. Paymob does not return the gateway fee in the financial model; confirm actual treatment against the merchant contract. Fee loss is allocated by plan rate: platform bears `plan_rate × fee` (half-up) and teacher bears the remainder. The teacher share reduces future payable and can create a debit balance carried forward. Refund after payout is a negative adjustment to the next payable.

Worked examples (illustration only; confirm the fee schedule in the Paymob contract): on 500 EGP, fee = 19.10 EGP, net = 480.90 EGP. Free 20%: commission 96.18, teacher 384.72. Pro 10%: commission 48.09, teacher 432.81. Ultra 5%: commission 24.05, teacher 456.85.

For a 500 EGP Free sale, the sale journal is payment clearing `+50,000`, platform revenue `-11,528` (commission plus fee), and teacher payable `-38,472` piasters (sum `0`). Fee settlement is gateway fee expense `+1,910` and payment clearing `-1,910` (sum `0`), leaving platform revenue net of expense at 9,618 piasters. The in-window refund journal reverses the sale with payment clearing `-50,000`, platform revenue `+11,528`, and teacher payable `+38,472` (sum `0`). Because the fee was already expensed and is not returned, the fee-loss allocation journal is platform revenue `+382`, teacher payable `+1,528`, and gateway fee expense `-1,910` (sum `0`); both platform and teacher fee shares are explicit, and the teacher's debit balance carries against future payable. Pro allocation is platform/teacher 191/1,719; Ultra is 96/1,814. These are integer-piaster examples, and the illustrative fee schedule remains non-contractual.

Teacher payable due is the negative of the signed sum of teacher-payable entries. Withdrawable amount includes only sale credits whose `eligible_at` is at least 14 days after sale, less linked refund/fee adjustments and payouts; immature sale credits are excluded. SC-005 checks that displayed teacher balances derive from those entries and each event journal sums to zero. SC-015 checks the maturity gate, sale reversal, fee allocation, and journal balance.

## Bunny Stream and Storage Checks

- [Bunny Stream pricing](https://bunny.net/pricing/stream/) and [security options](https://bunny.net/docs/stream/security-options) were consulted for planning only. Recheck pricing before account setup.
- Phase 2 must validate viewer overlay, random repositioning, opacity, fullscreen container, tamper-pause behavior, and HLS token expiry on Android and iOS. The overlay deters casual removal; it cannot prevent removal or recording.
- Whether Bunny can meet every per-viewer overlay/fullscreen/tamper behavior is unverified until tested. If unsupported, fallback is a platform-rendered overlay around the player with best-effort reposition/pause detection; keep the limitation explicit.
- [Cloudflare Workers bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/) and [R2 presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/) inform the upload question. The repo has Cloudflare text bindings, ASSETS and IMAGES but no R2 binding. R2 binding vs presigned direct-to-R2, CORS, request-size limits, and separate video/material limits remain unresolved; do not claim an upload path is verified.

## Open Research

- Confirm individual merchant onboarding without commercial registration/tax card, merchant verification gates, real gateway fee schedule, and support for wallets and refunds in the selected account. Unverified until Paymob confirms.
- Confirm Paymob Marketplace/Send availability for Manjam and whether it can settle teacher payouts. Not in first release; manual operator payout records are the decided path.
- Confirm whether Paymob Subscriptions support wallets or rely on tokenized cards for the desired renewal flow. Unverified; do not design recurring billing now.
- Confirm watermark controls in Bunny player/HLS on Android/iOS; fallback as described above if unsupported.
