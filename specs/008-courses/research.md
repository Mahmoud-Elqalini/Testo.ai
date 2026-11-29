# Research and decisions (input for plan.md)

Prices supplied in the original research were checked 2026-11-29 and rechecked against official pricing pages 2026-11-30; recheck before purchase.

## Agreed

- Video: Bunny Stream. Materials: Cloudflare R2. Keep the provider replaceable (FR-021).
- Payments: manual (wallets, InstaPay) first. Card payments need a gateway.
- Start the Bunny 14-day trial only when phase 2 begins.

## Bunny Stream

- 14-day trial, no card; $1 monthly minimum: [Bunny Stream pricing](https://bunny.net/pricing/stream/).
- MediaCage Basic (included) blocks ordinary downloading; token authentication, allowed domains, block direct file access: [Bunny Stream security options](https://bunny.net/docs/stream/security-options).
- Enterprise DRM: $99/month per library plus about $0.005 per license: [Bunny DRM](https://bunny.net/docs/stream/drm).
- Delivery in Middle East and Africa: $0.06/GB standard network, $0.005/GB volume network; storage $0.01/GB: [Bunny pricing](https://bunny.net/pricing/stream/).

## To test in the trial

Speed from Egypt (fixed and mobile) and abroad, standard vs volume network, Android and iOS playback, watermark with viewer identity (confirm how it can be done), token expiry on HLS segments.

## Alternatives

- [Cloudflare Stream](https://developers.cloudflare.com/stream/pricing/): $5 per 1,000 minutes stored, $1 per 1,000 delivered.
- [Cloudflare R2](https://developers.cloudflare.com/r2/pricing/): 10 GB free, then $0.015/GB-month, no egress fee.

## Plan must address

- Constitution VI: video is a real variable cost; track usage per teacher against plan limits.
- Constitution VIII: failing tests first for access, expiry, and ledger rules.
- Constitution XII and XIII: no roles; deny-by-default access; short-lived signed URLs.
- Existing exams grant access through groups; course-based exam access needs its own authorization design.
