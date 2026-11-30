# Feature Specification: Courses, Enrollment, and Teacher Plans

**Feature Branch**: `008-courses`

**Created**: 2026-11-29

**Status**: Draft

**Depends on**: `001-foundation` (exams), `005-group-invitations`, `006-public-course-home`, `007-unified-identity`
**Input**: Teachers publish video courses; learners pay for access to a course; the teacher controls access duration and can cancel access; the platform earns a commission and offers Free, Pro, and Ultra teacher plans; payments are confirmed manually at first.

## Current State

- No production course, lesson, enrollment, payment, or plan data exists.
- The public home and search use development-only sample courses; “Create a course” is disabled with a “Soon” label.
- Exams, groups, invitation codes, and unified accounts (one account can learn and teach) already exist.

## Product Direction

A course marketplace. At launch, only teachers approved by the platform can publish. Open self-service publishing is a later feature.

**Actors** (relationships, not fixed account roles): Visitor, Learner (enrolled in a course), Course Owner, Platform Operator (a separate server-controlled capability).

## User Scenarios & Testing

### US1: Approved teacher builds and publishes a course (P1)

**Independent Test**: As an approved teacher, create a course with two lessons, upload video and material, and submit it.

1. **Given** an account not approved as a teacher, **When** it tries to create a course, **Then** it is denied and told how to request approval.
2. **Given** an approved teacher, **When** they create a course, **Then** it is saved as a private draft with title, description, cover, price, access duration, and optional linked group.
3. **Given** a draft, **When** the owner adds lessons, **Then** each lesson has a title, description, one video, optional materials, optional practice questions, and an owner-chosen order. Whether practice questions are included in this P1 story or deferred with the pilot exclusion remains an open question.
4. **Given** a title or description with Markdown formatting, **When** anyone views it, **Then** formatting renders safely in Arabic and English and no script or unsafe content runs.
5. **Given** the teacher's first course, **When** they submit it, **Then** it stays hidden until the Platform Operator approves it or rejects it with a reason. Later courses publish directly.

### US2: Learner pays and gets access (P1)

**Independent Test**: Request a paid course, upload a receipt, approve it as operator, and open a lesson.

1. **Given** a published paid course, **When** a signed-in learner chooses to enroll, **Then** they see the price, access duration, payment instructions, and refund terms.
2. **Given** a manual transfer was made, **When** the learner submits its reference and receipt image, **Then** the request is “pending” and gives no access.
3. **Given** a pending request, **When** the operator approves it, **Then** access starts at the approval time and the amount, commission, and teacher share are recorded.
4. **Given** a pending request, **When** the operator rejects it with a reason, **Then** the learner sees the reason and can submit again.
5. **Given** a transfer reference already used, **When** it is submitted again, **Then** it is flagged and cannot be approved twice.
6. **Given** a valid course enrollment code issued by the owner, **When** a learner redeems it, **Then** they get access without a payment record, and the grant is recorded as a code grant.

### US3: Access duration and cancellation (P1)

1. **Given** a course set to 6 months, **When** a learner is approved, **Then** their enrollment gets a fixed end date 6 months later.
2. **Given** the end date has passed (server time), **When** the learner opens protected content, **Then** it is denied with a renew option; progress, scores, and payment history are kept.
3. **Given** a course set to unlimited, **When** a learner is approved, **Then** the enrollment has no end date.
4. **Given** the owner changes duration or price, **When** existing learners view the course, **Then** their end date and paid amount are unchanged.
5. **Given** the owner cancels a learner, **When** they give a reason, **Then** access stops immediately and the action is audited.
6. **Given** the cancelled enrollment was paid, **When** cancellation happens, **Then** a refund review is opened for the Platform Operator.

### US4: Learner studies a course (P1)

1. **Given** an active enrollment, **When** the learner opens the course, **Then** they see the lesson list, play videos, and resume where they stopped.
2. **Given** no active enrollment, **When** someone opens a lesson, video, or file by direct link, **Then** it is denied.
3. **Given** an active enrollment, **When** a video plays, **Then** a visible watermark identifies the viewer.
4. **Given** the owner allowed downloading a material, **When** an enrolled learner downloads it, **Then** it succeeds; otherwise no download is offered.
5. Videos are never offered for download.

### US5: Practice questions and course exams (P2)

Practice questions can be attached to a lesson or to the course as a whole.

1. **Given** a lesson with practice questions, **When** a learner answers, **Then** they get feedback; correct answers are not readable before answering.
2. **Given** an exam linked to a course or lesson, **When** an actively enrolled learner opens it, **Then** the existing exam rules apply.
3. **Given** a learner is not enrolled, expired, or cancelled, **When** they try to start the exam, **Then** it is denied.

### US6: Teacher plans and earnings (P2)

1. **Given** a teacher on a plan, **When** they view their account, **Then** they see used and remaining video hours, the plan's viewing limit, and commission rate.
2. **Given** a teacher who has reached a plan's video-hours allowance, **When** they upload more video, **Then** the upload is blocked with an upgrade message; existing content keeps working.
3. **Given** approved payments, **When** the teacher views earnings, **Then** they see each sale, commission, refunds, amount due, and amount already paid out.
4. **Given** the operator records a payout, **When** the teacher views earnings, **Then** the balance reflects it.
5. Plan changes are requested by the teacher and activated by the operator after manual payment.

## Edge Cases

- Duplicate or concurrent requests for the same course: at most one pending request and one active enrollment.
- Price changes while a request is pending: the price shown at submission applies.
- Renewal before expiry: the new period starts at the current end date.
- Cancellation or expiry during playback: further protected access stops within a short bounded time.
- Cancellation or expiry during an exam attempt: the started attempt is allowed to finish (assumption, to confirm).
- Owner unpublishes or deletes a course with learners: it stops being sold; paid learners keep access until their end date. Deletion with active learners is blocked.
- Upload interrupted or video still processing: the lesson shows its state and cannot be published as ready.
- An uploaded file exceeds the configured maximum size, or no maximum is configured: it is rejected before it can be finalized; no upload-size value is set by this spec.
- A plan expires or is downgraded below its video-hours allowance: nothing is deleted; new video uploads are blocked.
- A teacher reaches the viewing allowance: the teacher and operator are warned before any effect on learners.
- A teacher tries to buy their own course: not allowed.

## Requirements

### Functional Requirements

- **FR-001**: Only operator-approved teachers MAY create and publish courses.
- **FR-002**: A teacher's first course MUST be reviewed before publication.
- **FR-003**: Courses MUST support draft, in review, published, and unpublished states.
- **FR-004**: Course and lesson titles and descriptions MUST support safe Markdown. Titles are limited to inline formatting.
- **FR-005**: Courses MUST be separate from groups, with an optional link to a group owned by the same teacher. Linking MUST NOT by itself grant paid access.
- **FR-006**: Access MUST come only from an active enrollment or ownership, verified by the server.
- **FR-007**: Each enrollment MUST store its source (payment or code), start, end or unlimited, price paid, and status (active, expired, cancelled, refunded).
- **FR-008**: Expiry MUST take effect automatically using server time.
- **FR-009**: Protected video and files MUST be private and reachable only through short-lived access issued after the enrollment check.
- **FR-010**: Video playback MUST resist direct downloading and link sharing and MUST show a watermark with the viewer's email.
- **FR-011**: Manual payments MUST require operator approval; no client action alone may grant paid access.
- **FR-012**: Receipts MUST be visible only to the submitting learner and the operator.
- **FR-013**: Money records MUST be append-only and auditable: sale, commission, refund, payout. Corrections are new entries.
- **FR-014**: Funds are collected by the platform; teacher shares are paid out by the platform.
- **FR-015**: Cancellation by the owner MUST require a reason; paid cancellations MUST open an operator refund review.
- **FR-016**: Plans (Free, Pro, Ultra) MUST define video-hours allowance, viewing limit, and commission rate, configurable by the operator without a product change. Plan differences MUST NOT be defined by storage size.
- **FR-017**: The commission rate applied to a sale MUST be stored with that sale.
- **FR-018**: Learners and teachers MUST see in-product status for requests, approvals, rejections, expiry, and cancellation.
- **FR-019**: The public home and search MUST show only real published courses; sample courses MUST be removed.
- **FR-020**: All screens MUST support Arabic and English, RTL and LTR, light and dark, and mobile widths.
- **FR-021**: The video provider MUST be replaceable without losing courses, lessons, or enrollments.
- **FR-022**: The pilot MUST enforce one operator-configurable maximum size per uploaded file. The limit MUST be applied to course material and video uploads, and uploads MUST remain disabled until a value is configured; this value is not a plan storage quota and this spec does not set it.

### Key Entities

Teacher Approval, Course, Lesson, Video Asset, Material, Practice Question, Enrollment, Enrollment Code, Payment Request, Ledger Entry, Payout, Plan, Teacher Subscription, Lesson Progress, Audit Record.

## Success Criteria

- **SC-001**: An approved teacher publishes a three-lesson course without operator help, apart from first-course review.
- **SC-002**: A learner submits a payment request in under 3 minutes.
- **SC-003**: 100% of tested access attempts without an active enrollment are denied, including direct links.
- **SC-004**: 100% of enrollments stop granting access after their end date with no manual action.
- **SC-005**: Teacher balances always equal the sum of ledger entries.
- **SC-006**: Video starts within 3 seconds for 95% of plays on a typical connection in Egypt.
- **SC-007**: The product handles 1,000 simultaneous viewers (assumed target, to confirm).

## Delivery Phases

1. Teacher approval, course and lesson authoring, private materials.
2. Owner video upload and protected playback.
3. Manual payment, enrollment, expiry, cancellation, ledger, authenticated course detail/purchase entry, and learner lesson navigation/playback.
4. Public catalog and search on real data, progress.
5. Practice questions and exam linking.
6. Teacher plans, limits, payouts.

The pilot with waiting teachers needs phases 1 to 4, with one default plan and commission applied manually. Configure one simple maximum upload size for each uploaded file before enabling uploads; its value is unset here and is not a plan tier.

## Out of Scope (this release)

Certificates (only lesson progress is recorded as groundwork), online payment gateway and automatic renewal, open self-service publishing, ratings and reviews, discount coupons, bundles, live sessions, student discussion, native mobile apps.

## Assumptions

- A paid “subscription” is a one-time payment for one access period; renewal is a new manual payment.
- Courses may be free (price zero).
- Practice questions are multiple choice and ungraded.
- Prices are in EGP; learners outside Egypt wait for the gateway phase unless they can pay by an accepted manual method.
- No solution can fully prevent screen recording; the product must not promise it.

## Open Questions

1. Video-hours allowance, viewing limit, commission, and price for Free, Pro, and Ultra.
2. Refund rules: time window and watched-content limit.
3. Payout schedule and minimum amount.
4. Whether learners under 18 are accepted and what consent is required.
5. Tax and legal status of collecting money for teachers (needs an accountant).
6. Terms of use, privacy policy, and content ownership policy (required before the pilot).
7. Whether lesson practice questions remain in the P1 US1 authoring story despite their exclusion from the pilot phases, or should be deferred.
