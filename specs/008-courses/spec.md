# Feature Specification: Courses, Enrollment, and Teacher Plans

**Feature Branch**: `008-courses`

**Created**: 2026-11-29

**Status**: Draft

**Depends on**: `001-foundation` (exams), `005-group-invitations`, `006-public-course-home`, `007-unified-identity`
**Input**: Approved publishers aged 18 or older publish video courses; learners enroll through the website; the platform uses Paymob for course and teacher-plan payments; the platform earns plan-based commission; course and lesson practice is multiple-choice only in the first release.

## Current State

- No production course, lesson, enrollment, payment, or plan data exists.
- There are no pre-existing accounts; age/guardian requirements need no backfill or migration for existing users.
- The public home and search use development-only sample courses; “Create a course” is disabled with a “Soon” label.
- Exams, groups, invitation codes, and unified accounts (one account can learn and teach) already exist.

## Product Direction

A course marketplace. At launch, only teachers approved by the platform can publish. Open self-service publishing is a later feature.

**Actors** (relationships, not fixed account roles): Visitor, Learner (enrolled in a course), Guardian (creates accounts and consents/pays for learners under 15, or may consent for learners aged 15–17; payer rule for ages 15–17 is open), Course Owner/Publisher (must be at least 18 and approved), Platform Operator (a separate server-controlled capability).

### US0: Learner account and guardian consent (P1)

1. **Given** a person younger than 4, **When** they try to create a learner account, **Then** registration is denied.
2. **Given** a learner aged 4–14, **When** an account is created, **Then** a guardian creates it, records consent, and is the payer; video playback watermarks show the guardian's email.
3. **Given** a learner aged 15–17, **When** an account is created or enrolls, **Then** consent is recorded from the learner or guardian. The payer choice remains open.
4. **Given** a person seeking to publish a course, **When** their age is below 18 or teacher approval is absent, **Then** publishing is denied.

The permitted age ranges and consent roles are approved product rules. Each guardian-learner link and consent record stores its relationship, terms version, and server timestamp. Legal review is pending before live use. See Open Questions for rule scope, payer, and data-minimization choices.

## User Scenarios & Testing

### US1: Approved teacher builds and publishes a course (P1)

**Independent Test**: Phase 1 proves approved-owner authoring and submission with materials; Phase 2 proves video upload/readiness and first-course publish readiness. The three-lesson publish journey is not complete until the Phase 2 video is ready.

1. **Given** an account not approved as a teacher, or a publisher under 18, **When** it tries to create or publish a course, **Then** it is denied and told how to request approval when eligible.
2. **Given** an approved teacher, **When** they create a course, **Then** it is saved as a private draft with title, description, cover, price, access duration, and optional linked group.
3. **Given** a draft, **When** the owner adds lessons, **Then** each lesson has a title, description, one video, optional materials, multiple-choice practice questions, and an owner-chosen order. Questions are authored by the course owner only.
4. **Given** a title or description with Markdown formatting, **When** anyone views it, **Then** formatting renders safely in Arabic and English and no script or unsafe content runs.
5. **Given** the teacher's first course, **When** they submit it, **Then** it stays hidden until the Platform Operator approves it or rejects it with a reason. Later courses publish directly.

### US2: Learner pays and gets access (P1)

**Independent Test**: In the Paymob test account, create an order, redirect to checkout, process an authenticated webhook once, and open a lesson only after verified payment. The browser return alone never grants access.

1. **Given** a published paid course, **When** an eligible signed-in learner chooses to enroll, **Then** the server creates a Paymob order and redirects the learner to Paymob checkout.
2. **Given** Paymob sends a callback, **When** its authenticity is verified and the event is processed idempotently, **Then** a successful payment creates one enrollment and immutable sale snapshots.
3. **Given** the browser returns before the webhook arrives, **When** the learner views the course, **Then** access remains denied and the status says payment is being confirmed.
4. **Given** a late, duplicate, failed, expired, refunded, or out-of-order callback, **When** it is reconciled, **Then** payment and enrollment state remain consistent and no duplicate enrollment or ledger entry is created.
5. **Given** a course has price zero, **When** an eligible learner enrolls, **Then** enrollment is automatic without a payment, and the course counts toward the teacher's one-free-course limit even if its price was edited to zero.

### US3: Access duration and cancellation (P1)

1. **Given** a course set to 6 months, **When** payment is confirmed, **Then** the learner's enrollment gets a fixed end date 6 months later.
2. **Given** the end date has passed (server time), **When** the learner opens protected content, **Then** it is denied with a renew option; any recorded progress, scores, and payment history are kept.
3. **Given** a course set to unlimited, **When** payment is confirmed, **Then** the learner's enrollment has no end date.
4. **Given** the owner changes duration or price, **When** existing learners view the course, **Then** their end date and paid amount are unchanged.
5. **Given** the owner cancels a learner, **When** they give a reason, **Then** access stops immediately and the action is audited.
6. **Given** a refund is requested, **When** the operator adjudicates it under the approved rule, **Then** any approved Paymob refund is recorded in the ledger. The refund window is 14 days; eligibility data and whether to simplify the rule remain open. Course takedown and owner cancellation without learner fault are separately reviewable.

### US4: Learner studies a course (P1)

1. **Given** an active enrollment, **When** the learner opens the course, **Then** they see the lesson list and play videos. Resume/progress is Phase 4.
2. **Given** no active enrollment, **When** someone opens a lesson, video, or file by direct link, **Then** it is denied.
3. **Given** an active enrollment, **When** a video plays, **Then** a visible watermark identifies the viewer.
4. **Given** the owner allowed downloading a material, **When** an enrolled learner downloads it, **Then** it succeeds; otherwise no download is offered.
5. Videos are never offered for download.

### US5: Course and lesson practice (P1, first release)

Course-wide or lesson practice uses multiple-choice questions only. The design uses separate course-question and course-answer tables; the exam question/answer tables, migration 0024 cap trigger, and exam attempts remain unchanged. Only the course owner authors questions. Owners and active learners may read the appropriate question content; enrollment is checked server-side before returning learner-safe questions or accepting answers. Answers are evaluated server-side and correct choices are never exposed before submission.

1. **Given** a course or lesson with MCQs, **When** an actively enrolled learner submits an answer, **Then** the answer and result persist and they receive feedback; retry behavior is idempotent for the same submission and correct choices remain hidden until submission.
2. **Given** a learner is not enrolled, pending, expired, or cancelled, **When** they request course or lesson questions or submit an answer, **Then** access is denied.
3. Essay, short-answer, and free-text questions/grading are future work outside 008. Course question authoring and answer persistence are isolated from exam tables and triggers.

Course-linked exam access remains governed by the existing exam rules and is not expanded by this question practice scope.

### US6: Teacher plans and earnings (P1 for plan entity; plan purchase in Phase 3)

1. **Given** a teacher account, **When** plans are initialized in Phase 1, **Then** it has the Free plan unless changed through the approved purchase flow.
2. Free costs 0 EGP/month, allows 3 paid courses, and uses 20% commission; Pro costs 500 EGP/month, allows 15 and uses 10%; Ultra costs 1000 EGP/month, allows 50 and uses 5%. The separate single free-priced course is limited to 5 hours and is not counted toward these paid-course limits.
3. **Given** a teacher buys a plan, **When** Paymob confirms its one-time monthly payment, **Then** the plan is active for one month. Renewal is manual, with 7-day and 1-day email reminders and a 3-day grace period as the recommended default.
4. **Given** a teacher exceeds the paid-course limit, **When** they publish, **Then** publishing is blocked. There are no per-plan video-hour caps; one platform-wide safety limit applies.
5. **Given** the paid plan expires, **When** its period ends, **Then** the teacher falls back to Free. Automatic recurring billing is not part of the first release.
6. **Given** approved course payments, **When** the teacher views earnings, **Then** they see each sale, commission, refunds, amount due, and amount already paid out.
7. **Given** the operator records a payout, **When** the teacher views earnings, **Then** the balance reflects it.
8. The operator can record teacher payouts and learner refunds in the first release; each is an append-only ledger entry. Payout timing and minimum remain open.

## Edge Cases

- Duplicate or concurrent purchase attempts for the same course: retries are idempotent and at most one current active enrollment is created.
- Price changes after an order is created: the price captured at order creation applies.
- Renewal creates a new immutable enrollment period beginning at the prior finite end date if renewed before expiry; after expiry it begins at the new payment confirmation. A scheduled job flips status, while every access check also compares expiry to server time; the active-enrollment unique index excludes expired rows.
- Cancellation or expiry during playback: further protected access stops within a measured bound (Open Question with target default).
- Cancellation or expiry during an exam attempt: the started attempt is allowed to finish (assumption, to confirm).
- An operator may take down a course without deleting it. A takedown blocks new sales and stops access for finite and unlimited learners; an operator reviews refunds. Deletion is blocked while active enrollments exist. If a free-priced course is later deleted, it continues to count toward the teacher's one-course cap. Teacher suspension blocks new publishing/sales; existing learner access remains unless an operator separately takes the course down.
- Upload interrupted or video still processing: the lesson shows its state and cannot be published as ready.
- An uploaded file exceeds the configured maximum size, or no maximum is configured: it is rejected before it can be finalized; no upload-size value is set by this spec.
- A plan expires or is downgraded below its paid-course limit: existing courses stay published; no new publishing is allowed until within the limit (recommended default; see Open Questions).
- A teacher tries to buy their own course: not allowed.
- A teacher tries to publish a second free-priced course, or a free-priced course exceeds the 5-hour cap: publication is blocked. Duration enforcement begins in Phase 2 after provider-confirmed `duration_seconds` exists.
- A user younger than 4 registers, a learner under 15 lacks guardian-created account/consent, a learner aged 15–17 lacks learner or guardian consent, or a publisher is under 18: account or publishing access is blocked as applicable.

## Requirements

### Functional Requirements

- **FR-001**: Only operator-approved publishers aged at least 18 MAY create and publish courses.
- **FR-002**: A teacher's first course MUST be reviewed before publication.
- **FR-003**: Courses MUST support draft, in review, published, and unpublished states.
- **FR-004**: Course and lesson titles and descriptions MUST support safe Markdown. Titles are limited to inline formatting.
- **FR-005**: Courses MUST be separate from groups, with an optional link to a group owned by the same teacher. Linking MUST NOT by itself grant paid access.
- **FR-006**: Access MUST come only from an active enrollment or ownership, verified by the server.
- **FR-007**: Each paid enrollment MUST store its confirmed Paymob transaction source, start, end or unlimited, price paid, and access status (active, expired, cancelled, refunded). Payment orders use pending, paid, failed, expired, and refunded states. Zero-priced courses MUST enroll without fabricating a payment or sale.
- **FR-008**: Expiry MUST take effect automatically using server time.
- **FR-009**: Protected video and files MUST be private and reachable only through short-lived access issued after the enrollment check.
- **FR-010**: Video playback MUST use a per-viewer identity overlay returned by the server, never client-selected: learner email, or guardian email for learners under 15. The deterrent uses random repositioning, semi-transparency, fullscreen on a container including the overlay, and tamper detection that pauses playback. It deters but cannot prevent removal or screen recording. Phase 2 verifies provider and Android/iOS support.
- **FR-011**: Paid purchases MUST use Paymob: server-created order, checkout redirect, authentic server webhook, idempotent processing, automatic enrollment, and reconciliation. Browser return MUST NOT grant access. Late webhooks show payment-being-confirmed status. Secrets are server-only and Paymob types stay behind a narrow adapter.
- **FR-012**: A payment's state MUST support pending, paid, failed, expired, and refunded; duplicate, late, and out-of-order callbacks MUST not create duplicate access or ledger entries.
- **FR-013**: Money records MUST be append-only and auditable: sale, commission, refund, payout. Corrections are new entries.
- **FR-014**: Funds are collected by the platform; teacher shares are paid out by the platform.
- **FR-015**: Owner cancellation MUST require a reason. Refund requests are adjudicated by an operator who is not the item subject, including when the operator is also the affected teacher, buyer, or payee. Approved refunds go through Paymob and are recorded in the ledger. The 14-day window stays fixed; detailed eligibility data/rule remains an Open Question.
- **FR-016**: Free, Pro, and Ultra MUST define monthly price, paid-course limit, and commission rate as specified in US6. Course limits are enforced at publish time. A platform-wide per-teacher video safety limit is operator-configurable; its default remains open.
- **FR-017**: The commission rate applied to a sale MUST be stored with that sale.
- **FR-018**: Learners and teachers MUST see in-product status for requests, approvals, rejections, expiry, and cancellation.
- **FR-019**: The public home and search MUST show only real published courses; sample courses MUST be removed.
- **FR-020**: All screens MUST support Arabic and English, RTL and LTR, light and dark, and mobile widths.
- **FR-021**: The video provider MUST be replaceable without losing courses, lessons, or enrollments.
- **FR-022**: Video and material uploads MUST enforce separately configured operator maximum sizes. Values and upload architecture remain open; uploads stay disabled until configured.
- **FR-023**: Sale fee rate and fixed gateway fee MUST come from operator configuration and be snapshotted per sale. Illustrative Paymob fee examples are not contractual values.
- **FR-024**: A teacher MUST have at most one free-priced course, limited to 5 total video hours, and not counted against the paid-course plan limit. Duration enforcement starts in Phase 2 after provider-confirmed `duration_seconds` exists. A course edited to zero counts toward the cap; deleted courses continue to count.
- **FR-025**: Learner registration and course publishing MUST enforce the approved age and consent rules: minimum learner age 4; guardian creates, consents, and pays for learners under 15; learner or guardian consents for ages 15–17; publishers are at least 18 and approved. Under-15 playback MUST watermark the guardian's email.
- **FR-026**: Course-wide and lesson practice MUST be multiple-choice only, use separate course-question and answer tables, require owner-only authoring and active-enrollment access, and keep answer evaluation server-side. Exam data and triggers remain untouched.
- **FR-027**: The operator MUST be able to record teacher payouts and learner refunds as append-only ledger entries in the first release. An operator MUST NOT review or adjudicate their own application, course, refund, or payout, even when that operator is also a teacher, buyer, or payee.
- **FR-028**: The operator MUST be bootstrapped by the project owner through one-time service-role SQL insertion of a user ID into a private operator-capability table. No UI/API may grant this capability. `/operator` authorization is server-checked.
- **FR-029**: Teachers MUST accept platform terms, recording terms version and timestamp, and receive operator approval before publishing.
- **FR-030**: A teacher MUST purchase a plan as a one-time monthly Paymob payment. Renewals are manual in the first release; reminders and grace-period default are as stated in US6.
- **FR-031**: A teacher's sale earnings MUST become payable only after the 14-day refund window closes.

### Key Entities

Teacher Approval, Course, Lesson, Video Asset, Material, Course Question, Course Answer, Guardian-Learner Link, Consent Record, Operator Capability, Payment Order, Enrollment, Refund Request, Ledger Entry, Payout, Plan, Teacher Plan Period, Lesson Progress, Audit Record, Configuration.

## Success Criteria

- **SC-001**: An approved teacher publishes a three-lesson course without operator help, apart from first-course review.
- **SC-002**: A learner completes checkout in under 3 minutes, measured from selecting purchase to checkout completion.
- **SC-003**: 100% of tested access attempts without an active enrollment are denied, including direct links.
- **SC-004**: 100% of enrollments stop granting access after their end date with no manual action.
- **SC-005**: Each displayed teacher balance is derived from signed teacher-payable ledger entries; every journal event's signed account entries sum to zero.
- **SC-006**: Video starts within 3 seconds for 95% of plays on a typical connection in Egypt.
- **SC-007**: The product handles 1,000 simultaneous viewers (assumed target, to confirm).
- **SC-008**: Under-4 registration is denied; under-15 accounts require guardian creation/consent; ages 15–17 have consent; publishers under 18 cannot publish. Each accepted consent stores terms version and timestamp.
- **SC-009**: Course MCQ authorization denies 100% of pending, expired, cancelled, unrelated, and anonymous reads/answers; correct choices are absent before submission and evaluation is server-side.
- **SC-010**: Every Paymob event is authenticity-checked and idempotent; duplicate/out-of-order test delivery creates at most one paid enrollment and one sale posting; browser return alone creates none.
- **SC-011**: Approved refund requests have one operator adjudication and Paymob result; ledger reversals and fee allocations balance to the piaster.
- **SC-012**: Payout records require an operator; an operator who is the payee cannot review their own payout, even when also a teacher, and each payout reconciles exactly to ledger entries.
- **SC-013**: Plan values and course limits match Free/Pro/Ultra; publish is denied above the plan's paid-course limit; every sale uses its snapshotted plan rate; expiry returns the teacher to Free.
- **SC-014**: After cancellation or expiry, 100% of tested requests for new HLS segments are denied within 60 seconds (recommended target), measured on Android and iOS.
- **SC-015**: No teacher sale is withdrawable before its 14-day refund window closes; an approved in-window refund reverses the sale and records both fee-share entries, and every journal event sums to zero to the piaster.
- **SC-016**: Plan expiry reminder emails are scheduled 7 days and 1 day before expiry; the approved grace period is applied consistently and retries do not duplicate a reminder.

## Delivery Phases

1. Age/guardian consent registration; one-time operator provisioning and `/operator`; teacher terms and approval; plans/configuration; authoring and private materials.
2. Owner video upload/protected playback and validated watermark behavior.
3. Paymob test/live-gated course and plan payments; verified webhooks/reconciliation; enrollment, expiry, refunds, payouts, MCQ practice, authenticated purchase and lesson navigation.
4. Public catalog/search and progress.
5. Course-linked exams (future only).

Live Phase 3 is gated on Paymob merchant verification. Phase 3 must first pass against a Paymob TEST account. Teacher plans and fixed plan/course configurations are Phase 1; teacher purchase starts in Phase 3. Configure gateway fees and snapshot the fee/rate per sale.

## Out of Scope (this release)

Certificates, automatic recurring billing, essay/short-answer practice, open self-service publishing, ratings/reviews, discounts, bundles, live sessions, student discussion, native mobile apps.

## Assumptions

- Teacher plan purchases are one-time payments for one month; renewal is manual.
- Courses may be free (price zero).
- Course/lesson practice is multiple-choice only. Exam question tables and triggers are unchanged; free-text/essay work is future work.
- Prices are in EGP; course and plan payments use Paymob.
- No solution can fully prevent screen recording; the product must not promise it.

## Open Questions

1. Age-rule scope: all registrations (recommended; blocks Phase 1) or course actions only.
2. Payer for ages 15–17: learner (recommended), guardian, or either; blocks Phase 3 checkout policy.
3. Age storage: date of birth or age band (recommended age band for data minimization); blocks Phase 1 schema.
4. Teacher terms: adopt existing platform terms or prepare new course-publisher terms for legal review (recommended new publisher-specific terms); blocks Phase 1 approval.
5. Paymob onboarding eligibility without commercial registration/tax card: either Paymob confirms individual eligibility or requires business documentation (unverified; recommended keep test-only until written confirmation; blocks live Phase 3).
6. Paymob Marketplace/Send teacher payouts vs operator manual payout recording: keep manual only (recommended); no block because Marketplace/Send is excluded.
7. Refund eligibility evidence: move progress and download logging into Phase 3, or simplify to request-within-14-days (recommended simplification); blocks Phase 3 refund automation.
8. Confirm refund-fee split after contract and real fee schedule, or let teacher bear the whole fee (recommended contract-based proportional split); blocks live financial approval.
9. Downgrade/expiry above course limit: retain published courses and block new publishing until within limit (recommended); not blocking Phase 1.
10. Renewal grace period: 3 days (recommended) or none/other duration; blocks Phase 3 production renewal behavior.
11. Platform-wide video safety limit: configure a measured value or keep uploads disabled (recommended keep disabled until a value is selected; blocks video publishing/upload).
12. Automatic teacher-plan renewal later: do not design now; evaluate recurring payment vs manual renewal (recommended manual remains) and confirm wallets. Subscription support is unverified.
13. Upload architecture/sizes: R2 binding vs presigned direct-to-R2; prefer presigned direct-to-R2 if verified size/CORS limits allow (recommended); resolve Cloudflare request-size limits and separate video/material limits (blocks Phase 1 uploads).
14. Revocation bound: 60 seconds (recommended) or another measured bound; blocks Phase 2 release.
15. Cover policy: public sanitized copies vs private covers (recommended private by default); blocks Phase 1 storage contract.
16. Markdown links/images: disallow both (recommended) or allow sanitized allowlists; blocks safe rendering contract.
17. Paymob fee schedule: use the illustrative 2.75% + 3 EGP plus 14% VAT example or configure the actual merchant contract terms (recommended actual contract terms only; blocks live Phase 3).
18. Payout schedule/minimum: set fixed timing and threshold or leave operator-recorded payouts unscheduled (recommended no promised schedule/minimum; does not block manual recording, blocks any scheduled payout commitment).
19. Tax/legal collection status: obtain accountant/legal approval or defer live collection (recommended defer collection until approved; blocks live Phase 3).
20. Teacher application intake: teacher request form or operator invitation (recommended a teacher-submitted request reviewed in `/operator`); blocks Phase 1 approval workflow.
21. Consent evidence/retention: retain minimal evidence with scheduled deletion or retain full records indefinitely (recommended minimal evidence with a legally approved retention period); blocks real learner launch.
22. Access-duration units: calendar months or fixed-day periods (recommended calendar months for month-based offers); blocks Phase 3 enrollment arithmetic.
23. Exam attempt at course expiry: let an already-started attempt finish or revoke it immediately (recommended follow existing exam attempt rules and allow completion); only blocks future Phase 5 integration.
24. Operator audit and progress visibility: define retention and whether owners can see learner progress or only the learner (recommended retain audit for the legally approved period and keep progress learner-private); blocks Phase 1 audit policy and Phase 4 owner analytics respectively.
25. Pre-pilot privacy/content policy: use current platform policy or publish course-specific terms/privacy/content ownership rules (recommended course-specific reviewed policy); blocks real teacher content and live Phase 3.
26. Under-15 learner authentication: own email address, guardian-controlled alias, or guardian sub-profile without a separate login (recommended guardian sub-profile without separate login, subject to authentication and privacy review); blocks Phase 1 registration.
27. Email delivery: build a scoped email delivery pipeline in 008 for reminders and other email messages required by approved 008 flows, or reduce those promises to an existing in-product channel (recommended build the scoped pipeline, with provider and delivery guarantees chosen during design; the repository has no email sender, migrations, or notification tables); blocks Phase 3 reminder delivery and any email-dependent user journey.
28. Phase 3 scope boundary: keep one Phase 3, or split it into 3a (payments, plan purchase, enrollment) and 3b (refunds, payouts, MCQ practice) (recommended split); blocks Phase 3 sequencing/release planning. Do not apply the split until this question is decided.
