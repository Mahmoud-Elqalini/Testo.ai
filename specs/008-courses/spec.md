# Feature Specification: Courses, Enrollment, and Teacher Plans

**Feature Branch**: `008-courses`

**Created**: 2026-11-29

**Status**: Draft

**Depends on**: `001-foundation` (exams), `005-group-invitations`, `006-public-course-home`, `007-unified-identity`
**Input**: Approved course publishers aged 18 or older publish video courses; learners enroll through the website; the teacher controls access duration and can cancel access; the platform earns configurable plan-based commission; payments are confirmed manually at first. Course and lesson questions reuse the existing questions module in the first release.

## Current State

- No production course, lesson, enrollment, payment, or plan data exists.
- The public home and search use development-only sample courses; “Create a course” is disabled with a “Soon” label.
- Exams, groups, invitation codes, and unified accounts (one account can learn and teach) already exist.

## Product Direction

A course marketplace. At launch, only teachers approved by the platform can publish. Open self-service publishing is a later feature.

**Actors** (relationships, not fixed account roles): Visitor, Learner (enrolled in a course), Guardian (creates accounts and consents/pays for learners under 15, or may consent/pay for learners aged 15–17), Course Owner/Publisher (must be at least 18 and approved), Platform Operator (a separate server-controlled capability).

### US0: Learner account and guardian consent (P1)

1. **Given** a person younger than 4, **When** they try to create a learner account, **Then** registration is denied.
2. **Given** a learner aged 4–14, **When** an account is created, **Then** a guardian creates it, records consent, and is the payer; video playback watermarks show the guardian's email.
3. **Given** a learner aged 15–17, **When** an account is created or enrolls, **Then** consent is recorded from the learner or guardian.
4. **Given** a person seeking to publish a course, **When** their age is below 18 or teacher approval is absent, **Then** publishing is denied.

The permitted age ranges and consent roles are approved product rules; legal review is pending before real learner accounts or payments are enabled. How age and consent evidence are verified, recorded, and retained remains open.

## User Scenarios & Testing

### US1: Approved teacher builds and publishes a course (P1)

**Independent Test**: As an approved teacher, create a course with two lessons, upload video and material, and submit it.

1. **Given** an account not approved as a teacher, or a publisher under 18, **When** it tries to create or publish a course, **Then** it is denied and told how to request approval when eligible.
2. **Given** an approved teacher, **When** they create a course, **Then** it is saved as a private draft with title, description, cover, price, access duration, and optional linked group.
3. **Given** a draft, **When** the owner adds lessons, **Then** each lesson has a title, description, one video, optional materials, course/lesson questions using the existing questions module, and an owner-chosen order.
4. **Given** a title or description with Markdown formatting, **When** anyone views it, **Then** formatting renders safely in Arabic and English and no script or unsafe content runs.
5. **Given** the teacher's first course, **When** they submit it, **Then** it stays hidden until the Platform Operator approves it or rejects it with a reason. Later courses publish directly.

### US2: Learner pays and gets access (P1)

**Independent Test**: Request a paid course, upload a receipt, approve it as operator, and open a lesson.

1. **Given** a published paid course, **When** an eligible signed-in learner chooses to enroll, **Then** the website shows the price, access duration, payment instructions, and refund terms.
2. **Given** a manual transfer was made, **When** the learner submits its reference and receipt image, **Then** the request is “pending” and gives no access.
3. **Given** a pending request, **When** the operator approves it, **Then** access starts at the approval time and the amount, applicable plan commission rate, and teacher share are recorded; the commission rate is snapshotted with the sale.
4. **Given** a pending request, **When** the operator rejects it with a reason, **Then** the learner sees the reason and can submit again.
5. **Given** a transfer reference already used, **When** it is submitted again, **Then** it is flagged and cannot be approved twice.
6. Payments are made through the website's manual flow: learners see instructions, submit a transfer reference and receipt, and an operator approves or rejects the request. No automatic gateway settlement is part of the first release.

### US3: Access duration and cancellation (P1)

1. **Given** a course set to 6 months, **When** a learner is approved, **Then** their enrollment gets a fixed end date 6 months later.
2. **Given** the end date has passed (server time), **When** the learner opens protected content, **Then** it is denied with a renew option; progress, scores, and payment history are kept.
3. **Given** a course set to unlimited, **When** a learner is approved, **Then** the enrollment has no end date.
4. **Given** the owner changes duration or price, **When** existing learners view the course, **Then** their end date and paid amount are unchanged.
5. **Given** the owner cancels a learner, **When** they give a reason, **Then** access stops immediately and the action is audited.
6. **Given** an enrollment is cancelled without a learner violation, or the course is removed, **When** the refund is reviewed, **Then** it is eligible for an operator-recorded refund. A learner may also receive a refund when requested within 14 days, less than 20% of the course has been watched, and no course materials were downloaded. Legal review is pending.

### US4: Learner studies a course (P1)

1. **Given** an active enrollment, **When** the learner opens the course, **Then** they see the lesson list, play videos, and resume where they stopped.
2. **Given** no active enrollment, **When** someone opens a lesson, video, or file by direct link, **Then** it is denied.
3. **Given** an active enrollment, **When** a video plays, **Then** a visible watermark identifies the viewer.
4. **Given** the owner allowed downloading a material, **When** an enrolled learner downloads it, **Then** it succeeds; otherwise no download is offered.
5. Videos are never offered for download.

### US5: Course and lesson questions (P1, first release)

Course-wide or lesson questions reuse the existing questions module and are included in the first release. Only an enrolled learner or course owner can access the applicable question content; a learner's active course enrollment is checked server-side before returning questions or accepting an answer.

1. **Given** a course or lesson with questions, **When** an actively enrolled learner answers, **Then** they receive feedback after submission; correct answers and reference answers are not exposed before submission.
2. **Given** a learner is not enrolled, pending, expired, or cancelled, **When** they request course or lesson questions or submit an answer, **Then** access is denied.
3. Questions and answers use the existing questions module and its trusted answer evaluation; the course feature does not create a parallel question system.

Course-linked exam access remains governed by the existing exam rules and is not expanded by this question practice scope.

### US6: Teacher plans and earnings (P2; commission and ledger behavior in first release)

1. **Given** a teacher on a plan, **When** they view their account, **Then** they see used and remaining video hours, the plan's viewing limit, and commission rate.
2. **Given** a teacher who has reached a plan's video-hours allowance, **When** they upload more video, **Then** the upload is blocked with an upgrade message; existing content keeps working.
3. **Given** approved payments, **When** the teacher views earnings, **Then** they see each sale, commission, refunds, amount due, and amount already paid out.
4. **Given** the operator records a payout, **When** the teacher views earnings, **Then** the balance reflects it.
5. Plan changes are requested by the teacher and activated by the operator after manual payment.
6. Free-priced courses are limited to one per teacher, with a configurable maximum of 5 video hours.
7. The operator can record teacher payouts and learner refunds in the first release; each is an append-only ledger entry. Payout timing and minimum remain open.

## Edge Cases

- Duplicate or concurrent requests for the same course: at most one pending request and one active enrollment.
- Price changes while a request is pending: the price shown at submission applies.
- Renewal before expiry: the new period starts at the current end date.
- Cancellation or expiry during playback: further protected access stops within a short bounded time.
- Cancellation or expiry during an exam attempt: the started attempt is allowed to finish (assumption, to confirm).
- Owner unpublishes a course with learners: it stops being sold; paid learners keep access until their end date. If the course is removed and paid access is ended, the learner is refund-eligible; deletion with active enrollments remains blocked.
- Upload interrupted or video still processing: the lesson shows its state and cannot be published as ready.
- An uploaded file exceeds the configured maximum size, or no maximum is configured: it is rejected before it can be finalized; no upload-size value is set by this spec.
- A plan expires or is downgraded below its video-hours allowance: nothing is deleted; new video uploads are blocked.
- A teacher reaches the viewing allowance: the teacher and operator are warned before any effect on learners.
- A teacher tries to buy their own course: not allowed.
- A teacher tries to publish a second free-priced course, or a free-priced course exceeds the configured video-hours cap: it is blocked.
- A user younger than 4 registers, a learner under 15 lacks guardian-created account/consent, a learner aged 15–17 lacks learner or guardian consent, or a publisher is under 18: account or publishing access is blocked as applicable.

## Requirements

### Functional Requirements

- **FR-001**: Only operator-approved publishers aged at least 18 MAY create and publish courses.
- **FR-002**: A teacher's first course MUST be reviewed before publication.
- **FR-003**: Courses MUST support draft, in review, published, and unpublished states.
- **FR-004**: Course and lesson titles and descriptions MUST support safe Markdown. Titles are limited to inline formatting.
- **FR-005**: Courses MUST be separate from groups, with an optional link to a group owned by the same teacher. Linking MUST NOT by itself grant paid access.
- **FR-006**: Access MUST come only from an active enrollment or ownership, verified by the server.
- **FR-007**: Each paid enrollment MUST store its source (approved manual website payment), start, end or unlimited, price paid, and status (active, expired, cancelled, refunded). Zero-priced enrollments MUST not fabricate a payment or sale; their activation path remains open.
- **FR-008**: Expiry MUST take effect automatically using server time.
- **FR-009**: Protected video and files MUST be private and reachable only through short-lived access issued after the enrollment check.
- **FR-010**: Video playback MUST resist direct downloading and link sharing and MUST show a watermark with the viewer's email; for learners under 15 this MUST be the guardian's email.
- **FR-011**: A learner MUST be able to see website payment instructions and submit a transfer reference and receipt; an operator MUST approve or reject the request. No client action alone may grant paid access. Payment handling MUST have a boundary that allows a future gateway without changing enrollment or ledger rules.
- **FR-012**: Receipts MUST be visible only to the submitting learner and the operator.
- **FR-013**: Money records MUST be append-only and auditable: sale, commission, refund, payout. Corrections are new entries.
- **FR-014**: Funds are collected by the platform; teacher shares are paid out by the platform.
- **FR-015**: Owner cancellation MUST require a reason. Refund eligibility MUST include a request within 14 days with less than 20% watched and no material downloads, as well as course removal or learner cancellation without a violation. The operator MUST record approved refunds in the ledger. Legal review is pending before real payments/refunds.
- **FR-016**: Plans (Free, Pro, Ultra) MUST define video-hours allowance, viewing limit, and commission rate, configurable by the operator without a product change. Plans MUST limit video hours, not storage size.
- **FR-017**: The commission rate applied to a sale MUST be stored with that sale.
- **FR-018**: Learners and teachers MUST see in-product status for requests, approvals, rejections, expiry, and cancellation.
- **FR-019**: The public home and search MUST show only real published courses; sample courses MUST be removed.
- **FR-020**: All screens MUST support Arabic and English, RTL and LTR, light and dark, and mobile widths.
- **FR-021**: The video provider MUST be replaceable without losing courses, lessons, or enrollments.
- **FR-022**: The pilot MUST enforce one operator-configurable maximum size per uploaded file. The limit MUST be applied to course material and video uploads, and uploads MUST remain disabled until a value is configured; this value is not a plan storage quota and this spec does not set it.
- **FR-023**: Configurable commission rates MUST default to Free 20%, Pro 10%, and Ultra 5%; the effective rate and plan tier MUST be snapshotted on each approved sale. Plan prices remain undecided.
- **FR-024**: A teacher MUST be limited to one free-priced course; its maximum video duration MUST be configurable with a pilot setting of 5 hours.
- **FR-025**: Learner registration and course publishing MUST enforce the approved age and consent rules: minimum learner age 4; guardian creates, consents, and pays for learners under 15; learner or guardian consents for ages 15–17; publishers are at least 18 and approved. Under-15 playback MUST watermark the guardian's email.
- **FR-026**: Course-wide and lesson questions MUST use the existing questions module in the first release, with active-enrollment authorization and server-side answer secrecy/feedback.
- **FR-027**: The operator MUST be able to record teacher payouts and learner refunds as append-only ledger entries in the first release.

### Key Entities

Teacher Approval, Course, Lesson, Video Asset, Material, Question (existing module, scoped to an exam, course, or lesson), Enrollment, Payment Request, Ledger Entry, Payout, Plan, Teacher Subscription, Lesson Progress, Audit Record, Guardian Consent.

## Success Criteria

- **SC-001**: An approved teacher publishes a three-lesson course without operator help, apart from first-course review.
- **SC-002**: A learner submits a payment request in under 3 minutes.
- **SC-003**: 100% of tested access attempts without an active enrollment are denied, including direct links.
- **SC-004**: 100% of enrollments stop granting access after their end date with no manual action.
- **SC-005**: Teacher balances always equal the sum of ledger entries.
- **SC-006**: Video starts within 3 seconds for 95% of plays on a typical connection in Egypt.
- **SC-007**: The product handles 1,000 simultaneous viewers (assumed target, to confirm).

## Delivery Phases

1. Learner age/guardian consent registration, teacher approval, course and lesson authoring, private materials, and free-course limits.
2. Owner video upload and protected playback.
3. Manual website payment, enrollment, expiry, cancellation/refunds, append-only ledger and payouts, authenticated course detail/purchase entry, learner lesson navigation/playback, and course/lesson questions.
4. Public catalog and search on real data, progress.
5. Course-linked exam integration (future scope; existing exam rules remain authoritative).
6. Teacher plan prices and subscription management (prices remain open); plan video-hours/viewing limits and commissions follow this spec.

The first release with waiting teachers needs phases 1 to 4. Configure commissions by teacher plan tier and snapshot the effective rate per approved sale; plan prices remain open. Configure one simple maximum upload size for each uploaded file before enabling uploads; its value is unset here and is not a plan tier.

## Out of Scope (this release)

Certificates (only lesson progress is recorded as groundwork), online payment gateway and automatic renewal, open self-service publishing, ratings and reviews, discount coupons, bundles, live sessions, student discussion, native mobile apps.

## Assumptions

- A paid “subscription” is a one-time payment for one access period; renewal is a new manual payment.
- Courses may be free (price zero).
- Course and lesson questions reuse the existing questions module and its supported question types and server-side answer handling; no parallel system is introduced.
- Prices are in EGP; learners outside Egypt wait for the gateway phase unless they can pay by an accepted manual method.
- No solution can fully prevent screen recording; the product must not promise it.

## Open Questions

1. Plan prices, video-hours/viewing limits for Free, Pro, and Ultra, and how a teacher's active tier is assigned or changed; commission rates and the free-priced course cap are set above.
2. Payout schedule and minimum amount.
3. Legal review and exact age/consent evidence, verification, and retention workflow.
4. Tax and legal status of collecting money for teachers (needs an accountant).
5. Terms of use, privacy policy, and content ownership policy (required before the pilot).
6. How zero-priced course enrollment is activated without a payment request.
7. How a teacher's active Free/Pro/Ultra tier is assigned or changed while plan prices and subscriptions remain open.
