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

**Actors** (relationships, not fixed account roles): Visitor, Learner (enrolled in a course), Guardian (must be at least 18 to create/link an under-15 account, consent, or pay; may consent/pay for learners aged 15–17), Course Owner/Publisher (must be at least 18 and approved), Platform Operator (a separate server-controlled capability).

### US0: Learner account and guardian consent (P1)

1. **Given** a person younger than 4, **When** they try to register, **Then** registration is denied. The age check applies to every new registration.
2. **Given** a learner aged 4–14, **When** an account is created, **Then** a linked guardian aged at least 18 follows the account and verification flow in G2, guardian link and consent are recorded, the guardian is payer, and video watermarks use the guardian's primary account email resolved through the guardian link.
3. **Given** a learner aged 15–17, **When** an account is created or enrolls, **Then** consent is recorded from the learner or a linked guardian aged at least 18, and either the learner or that guardian may pay.
4. **Given** a person seeking to publish a course, **When** their age is below 18 or teacher approval is absent, **Then** publishing is denied.

The age rule applies to all new registrations. Store date of birth privately; only authorized server/RLS-protected operations may access it, never expose it to clients, and compute age rules from it. Each guardian-learner link and consent record stores who consented, the terms version, and timestamp. Keep this minimal evidence while the account exists; legal review sets final retention after account closure. The legal consent/retention review is a live-launch gate.

## User Scenarios & Testing

### US1: Approved teacher builds and publishes a course (P1)

**Independent Test**: Phase 1 proves approved-owner authoring and submission with materials; Phase 2 proves video upload/readiness and first-course publish readiness. The three-lesson publish journey is not complete until the Phase 2 video is ready.

1. **Given** an account not approved as a teacher, or a publisher under 18, **When** it tries to create or publish a course, **Then** it is denied and told to submit the teacher application form for `/operator` review when eligible.
2. **Given** an approved teacher, **When** they create a course, **Then** it is saved as a private draft with title, description, private original cover, price, calendar-month access duration, and optional linked group. A sanitized public cover derivative is generated only when the course is published.
3. **Given** a draft, **When** the owner adds lessons, **Then** each lesson has a title, description, one video, optional materials, multiple-choice practice questions, and an owner-chosen order. Questions are authored by the course owner only.
4. **Given** a title or description with Markdown formatting, **When** anyone views it, **Then** formatting renders safely in Arabic and English, with links and images disallowed, and no script or unsafe content runs.
5. **Given** the teacher's first course, **When** they submit it, **Then** it stays hidden until the Platform Operator approves it or rejects it with a reason. Later courses publish directly.
6. **Given** an owner unpublishes a course, **When** learners or visitors view it, **Then** it is removed from catalog/search and new purchases are blocked, while active learners keep access until their enrollment ends and existing learners may renew. Only operator takedown stops existing access immediately.

### US2: Learner pays and gets access (P1)

**Independent Test**: In the Paymob test account, create an order, redirect to checkout, process an authenticated webhook once, and open a lesson only after verified payment. The browser return alone never grants access.

1. **Given** a published paid course, **When** an eligible signed-in learner chooses to enroll, **Then** the server creates a Paymob order and redirects the learner to Paymob checkout.
2. **Given** Paymob sends a callback, **When** its authenticity is verified and the event is processed idempotently, **Then** a successful payment creates one enrollment and immutable sale snapshots.
3. **Given** the browser returns before the webhook arrives, **When** the learner views the course, **Then** access remains denied and the status says payment is being confirmed.
4. **Given** a late, duplicate, failed, expired, partially refunded, or out-of-order callback, **When** it is reconciled, **Then** payment and fulfillment status remain consistent and no duplicate enrollment or ledger effect is created. A successful payment that cannot be fulfilled stays inaccessible, enters paid-unfulfilled recovery, and after bounded fulfillment retries requires one eligible operator refund decision; the Paymob refund command then runs and is verified/retried, with operator intervention for terminal failure.
5. **Given** a course has price zero, **When** an eligible learner enrolls, **Then** enrollment is automatic without a payment, and the course counts toward the teacher's one-free-course limit even if its price was edited to zero.

### US3: Access duration and cancellation (P1)

1. **Given** a course set to 6 months, **When** payment is confirmed, **Then** the learner's enrollment gets a fixed end date 6 months later.
2. **Given** the end date has passed (server time), **When** the learner opens protected content, **Then** it is denied with a renew option; any recorded progress, scores, and payment history are kept.
3. **Given** a course set to unlimited, **When** payment is confirmed, **Then** the learner's enrollment has no end date.
4. **Given** the owner changes duration or price, **When** existing learners view the course, **Then** their end date and paid amount are unchanged.
5. **Given** the owner cancels a learner, **When** they give a reason, **Then** access stops immediately and the action is audited.
6. **Given** a refund is requested within 14 days, **When** the operator adjudicates it, **Then** the operator may deny it for heavy use or repeated requests and records the decision. Phase 3b uses no usage-based eligibility rule; the operator decision is based on the 14-day window and the request. A usage-based rule may be considered after Phase 4 progress logging. Course takedown and owner cancellation without learner fault are separately reviewable.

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

### US6: Teacher plans and earnings (P1 for plan entity; plan purchase in Phase 3a)

1. **Given** a teacher account, **When** plans are initialized in Phase 1, **Then** it has the Free plan unless changed through the approved purchase flow.
2. Free costs 0 EGP/month, allows 3 paid courses, uses 20% commission, and has a 20-hour total video cap; Pro costs 500 EGP/month, allows 15 paid courses, uses 10%, and has 100 hours; Ultra costs 1000 EGP/month, allows 50 paid courses, uses 5%, and has 500 hours. Caps are operator-configurable. The single free-priced course is limited to 5 hours and counts toward the plan's total video hours.
3. **Given** a teacher buys a plan, **When** Paymob confirms its one-time monthly payment, **Then** the plan is active for one calendar month. An early renewal is scheduled to start at the current period's `ends_at`; periods for one teacher must not overlap. Renewal is manual, with 7-day and 1-day email reminders and a 3-day grace period that applies only to teacher plan periods.
4. **Given** a teacher exceeds the paid-course or total video-hour limit, **When** they publish or add video, **Then** the action is blocked.
5. **Given** the paid plan expires or is downgraded below current usage, **When** its period ends, **Then** the teacher falls back to Free; existing courses stay published and new publishing is blocked until within the active limits. Automatic recurring billing is not part of the first release.
6. **Given** approved course payments, **When** the teacher views earnings, **Then** they see each sale, commission, refunds, amount due, and amount already paid out.
7. **Given** the operator records a payout, **When** the teacher views earnings, **Then** the balance reflects it.
8. The operator records teacher payouts monthly. Only sales older than 14 days are eligible; the minimum payout is 200 EGP. The schedule and minimum are operator-configurable. Refunds and payouts are Phase 3b and use append-only ledger entries.

## Edge Cases

- Duplicate or concurrent purchase attempts for the same course: retries are idempotent and at most one current active enrollment is created.
- Price changes after an order is created: the price captured at order creation applies.
- Renewal creates a new immutable enrollment period beginning at the prior finite end date if renewed before expiry; after expiry, it begins at payment confirmation. An early renewal remains scheduled while the current period is active. Scheduled and active periods for one learner/course cannot overlap. A scheduled job or access-time check first expires elapsed active rows, then activates due rows when `starts_at <= now()`; every access check also compares expiry to server time. Learner access has no grace period.
- Cancellation or expiry during playback: further protected access stops within a measured bound (Open Question with target default).
- Cancellation or expiry during an exam attempt: an already-started attempt may finish.
- An operator may take down a course without deleting it. A takedown blocks new sales and stops access for finite and unlimited learners; an operator reviews refunds. Deletion is blocked while active enrollments exist. If a free-priced course is later deleted, it continues to count toward the teacher's one-course cap. Teacher suspension blocks new publishing/sales; existing learner access remains unless an operator separately takes the course down.
- Unpublishing removes a course from catalog/search and prevents new purchases, but active learners retain access through their enrollment end and existing learners may renew. Only operator takedown stops existing access immediately.
- Upload interrupted or video still processing: the lesson shows its state and cannot be published as ready. Materials use presigned direct-to-R2; videos use Bunny direct upload. Default maximums are 50 MB per material and 2 GB per video, both operator-configurable. Phase 1 verifies CORS and Workers limits.
- A plan expires or is downgraded below its paid-course or total video-hour limit: existing courses stay published; new publishing is blocked until within the limit.
- A teacher tries to buy their own course: not allowed.
- A teacher tries to publish a second free-priced course, or a free-priced course exceeds the 5-hour cap: publication is blocked. Duration enforcement begins in Phase 2 after provider-confirmed `duration_seconds` exists.
- A user younger than 4 registers, a learner under 15 lacks an account-creating/linking, consenting, paying guardian aged at least 18, a learner aged 15–17 lacks learner or guardian consent, or a publisher is under 18: account or publishing access is blocked as applicable.

## Requirements

### Functional Requirements

- **FR-001**: Only operator-approved publishers aged at least 18 MAY create and publish courses.
- **FR-002**: A teacher's first course MUST be reviewed before publication.
- **FR-003**: Courses MUST support draft, in_review, published, unpublished, and taken_down states. Unpublished courses are removed from catalog/search and cannot be newly purchased; active learners keep access through their enrollment end and may renew while unpublished. Only operator takedown immediately blocks existing access for finite and unlimited enrollments; refund review is separate. Course records are soft-deleted using `deleted_at`; hard delete is prohibited once an enrollment exists or free-course counting applies. Soft-deleted free-priced courses continue counting toward the one-free-course cap.
- **FR-004**: Course and lesson titles and descriptions MUST support safe Markdown with links and images disallowed. Titles are limited to inline formatting.
- **FR-005**: Courses MUST be separate from groups, with an optional link to a group owned by the same teacher. Linking MUST NOT by itself grant paid access.
- **FR-006**: Access MUST come only from an active enrollment or ownership, verified by the server.
- **FR-007**: Each paid enrollment MUST store its confirmed Paymob transaction source, start, end or unlimited, price paid, and access status (scheduled, active, expired, cancelled, refunded). Payment status and fulfillment status MUST be tracked separately so a paid purchase that cannot grant access remains visible and recoverable. Zero-priced courses MUST enroll without a payment order or ledger sale; eligibility and age checks still apply, and a learner MUST NOT receive overlapping active or scheduled access periods for the same course.
- **FR-008**: Expiry MUST take effect automatically using server time.
- **FR-009**: Protected video and files MUST be private and reachable only through short-lived access issued after the enrollment check.
- **FR-010**: Video playback MUST use a per-viewer identity overlay returned by the server, never client-selected: learner email, or the guardian's primary account email resolved through the guardian link for learners under 15. The deterrent uses random repositioning, semi-transparency, fullscreen on a container including the overlay, and tamper detection that pauses playback. It deters but cannot prevent removal or screen recording. Phase 2 verifies provider and Android/iOS support.
- **FR-011**: Paid purchases MUST use Paymob: server-created order, checkout redirect, authentic server webhook, idempotent processing, automatic fulfillment when valid, and reconciliation. Browser return MUST NOT grant access. Late webhooks show payment-being-confirmed status. A paid purchase that cannot be fulfilled MUST remain inaccessible; after bounded fulfillment retries it requires one eligible operator refund decision, followed by the automatic Paymob command and verified recovery. Secrets are server-only.
- **FR-012**: Payment status MUST support pending, paid, failed, expired, partially_refunded, and refunded; fulfillment status MUST support pending, fulfilled, paid_unfulfilled, refund_pending, refund_failed, and refunded. A verified late success may update an expired order to paid but MUST remain unfulfilled and inaccessible. Duplicate, late, and out-of-order callbacks MUST not create duplicate access or financial effects. Partial refund state reflects cumulative refunded amount.
- **FR-013**: Financial records MUST be append-only and auditable, with balanced sale, fee settlement, settlement adjustment, gateway payout received, refund, refund-fee allocation, payout, platform top-up, teacher-debit write-off, plan purchase, and plan refund events. Commission is part of the sale. Corrections are new reversing entries, and every journal balances to zero.
- **FR-014**: Funds are collected by the platform; teacher shares are paid out by the platform.
- **FR-015**: Owner cancellation MUST require a reason. Refund requests within 14 days are decided by an operator who is not the item subject, including when the operator is also the affected teacher, buyer, or payee. Refund exceptions after the window are limited to takedown, fraud, or chargeback. The operator may deny for heavy use or repeated requests. Approved refunds go through Paymob and are recorded in the ledger. Phase 3b uses no usage-based eligibility rule; a usage-based rule may be considered after Phase 4 progress logging. An open refund request holds the related sale out of payout eligibility until it is rejected or completed; the teacher's available amount is calculated per sale to avoid double deductions.
- **FR-016**: Free, Pro, and Ultra MUST define monthly price, paid-course limit, commission rate, and total video-hour cap as specified in US6. The cap is stored on the Plan and operator-configurable. Deny a new video upload session when ready, non-deleted video seconds already reach the cap. Upload sessions count only toward the operator-configurable concurrent-upload/processing limit and expire at Bunny `AuthorizationExpire`; the pilot default is six hours. Serialize the cap check per teacher when provider processing confirms `duration_seconds`; count ready, non-deleted videos across all courses, including unpublished courses and the free-priced course. An over-cap video MUST be `rejected_over_limit`, shown to its owner with a localized message, and MUST keep its lesson from becoming publish-ready; request Bunny deletion immediately and let reconciliation retry failed deletion. The free-priced course's 5-hour maximum counts toward the teacher's total video-hour cap.
- **FR-017**: The commission rate applied to a sale MUST be stored with that sale.
- **FR-018**: Learners and teachers MUST see in-product status for requests, approvals, rejections, expiry, and cancellation. Teacher approval/rejection is shown in product in Phase 1; its email version begins in Phase 3a through the outbox.
- **FR-019**: The public home and search MUST show only real published courses; sample courses MUST be removed.
- **FR-020**: All screens MUST support Arabic and English, RTL and LTR, light and dark, and mobile widths.
- **FR-021**: The video provider MUST be replaceable without losing courses, lessons, or enrollments.
- **FR-022**: Course materials MUST use private R2 storage and videos MUST use Bunny direct upload. Only an approved course owner may request a material upload; the server accepts PDF and common raster-image types up to the configured maximum (default 50 MB), uses a server-generated object key, and records the original filename only as private metadata. In Phase 1, only the course owner or an operator may receive a short-lived material URL; learners are denied. Learner access is added in Phase 3a after enrollment schema and authorization checks exist. Once enabled, only a learner with a current non-expired enrollment may receive a URL, and may download only when the owner enabled downloads; otherwise the URL displays inline. Material deletion MUST remove the private object and remain retryable if storage or database finalization fails. Signed URLs expire within five minutes and no permanent/public material URL is exposed. Phase 1 verifies CORS and Workers limits.
- **FR-023**: Sale fee rate and fixed gateway fee MUST come from operator configuration and be snapshotted per sale. Illustrative Paymob fee examples are not contractual values.
- **FR-024**: A teacher MUST have at most one free-priced course, limited to 5 total video hours, and not counted against the paid-course plan limit. Duration enforcement starts in Phase 2 after provider-confirmed video duration exists. Changing a price to zero MUST be rejected if it would violate the one-free-course or five-hour limit; deleted courses continue to count.
- **FR-025**: All new registrations MUST enforce the minimum age of 4 using privately stored date of birth, accessed only by server/RLS-protected operations and never exposed to clients. Under-15 account creation, authentication, verification, consent and watermark behavior MUST follow G2; the linked guardian must be at least 18 to create/link that account, consent, or pay. Ages 15–17 consent and payment MUST follow G2. Publishers are at least 18 and approved.
- **FR-026**: Course-wide and lesson practice MUST be multiple-choice only, use separate course-question and answer tables, require owner-only authoring and active-enrollment access, and keep answer evaluation server-side. Exam data and triggers remain untouched.
- **FR-027**: The operator MUST be able to record teacher payouts and learner refunds as append-only financial records in the first release. Teacher approval and first-course review require one operator who is not the item subject. Each refund, including automatic paid-unfulfilled and exception refunds, requires one operator decision by someone who is not the requester, buyer, beneficiary, course owner/teacher, or payee. Only teacher payouts and teacher-debit write-offs require two distinct operator actors; creator and approver differ, and neither may be the payee/affected teacher. A backup operator MUST be provisioned before the first payout.
- **FR-028**: Only the project owner may grant or revoke operator capability; users MUST NOT self-promote through the UI or API. A primary and independent backup operator MUST be provisioned and tested before pilot. `/operator` access is server-authorized.
- **FR-029**: Teachers MUST accept platform terms, recording terms version and timestamp, and receive operator approval before publishing.
- **FR-030**: A teacher MUST purchase a plan as a one-time monthly Paymob payment. Renewals are manual in the first release; early renewal periods start at the current period's end without overlap. Reminders are sent through the Phase 3a email outbox and the 3-day grace period applies only to teacher plan periods.
- **FR-031**: A teacher's sale earnings MUST become payable only after the refund window plus the configured review buffer. A sale with an open refund request MUST remain excluded from payout eligibility until the request is rejected or completed.
- **FR-032**: Teacher payouts MUST be monthly, limited to sales older than 14 days, and have a 200 EGP minimum; payout timing and minimum are operator-configurable.

### Key Entities

Teacher Approval, Course, Lesson, Video Asset, Material, Course Question, Course Answer, Guardian-Learner Link, Consent Record, Operator Capability, Payment Order, Enrollment, Refund Request, Ledger Entry, Payout, Plan, Teacher Plan Period, Lesson Progress, Audit Record, Configuration.

## Success Criteria

- **SC-001**: An approved teacher publishes a three-lesson course without operator help, apart from first-course review.
- **SC-002**: A learner completes checkout in under 3 minutes, measured from selecting purchase to checkout completion.
- **SC-003**: 100% of tested access attempts without an active enrollment are denied, including direct links.
- **SC-004**: 100% of enrollments stop granting access after their end date with no manual action.
- **SC-005**: Each displayed teacher balance is derived from that teacher's per-sale financial records; every journal event balances and unresolved settlement differences are visible to operators.
- **SC-006**: Video starts within 3 seconds for 95% of plays on a typical connection in Egypt.
- **SC-007**: The product handles 1,000 simultaneous viewers (assumed target, to confirm).
- **SC-008**: Under-4 registration is denied across all new registrations; date of birth is server/RLS-only and never exposed; an under-15 account requires creation/linking, consent, and payment by a linked guardian aged at least 18; ages 15–17 have learner or guardian consent/payment; publishers under 18 cannot publish. Each accepted consent stores who, terms version and timestamp.
- **SC-009**: Course MCQ authorization denies 100% of pending, expired, cancelled, unrelated, and anonymous reads/answers; correct choices are absent before submission and evaluation is server-side.
- **SC-010**: Every Paymob event is authenticity-checked and idempotent; ten parallel deliveries of the same event create exactly one effect; a paid order that cannot be fulfilled stays inaccessible and, after 3 default fulfillment retries, requires one eligible operator refund decision before the automatic Paymob command; browser return alone creates none.
- **SC-011**: Approved refund requests have one operator adjudication and Paymob result; ledger reversals and fee allocations balance to the piaster.
- **SC-012**: Payouts require two distinct operator actors; neither creator nor approver may be the payee, even when also a teacher. Monthly payout eligibility includes only sales older than 14 days and meets the operator-configured 200 EGP minimum; each payout reconciles to ledger entries.
- **SC-013**: Plan values, paid-course limits, and total video-hour caps match Free/Pro/Ultra; a new session is denied once ready, non-deleted teacher video seconds reach the Plan cap; no more than the configured number of a teacher's videos are uploading/processing; serialized provider-completion cap checks count ready, non-deleted videos including unpublished courses and the free-priced course; an over-cap video is rejected, deletion is queued/retried, and its lesson cannot be publish-ready; every sale uses its snapshotted plan rate; expiry returns the teacher to Free after the teacher-plan grace period.
- **SC-014**: After cancellation, takedown, or expiry, 100% of tested requests for new HLS segments are denied within 60 seconds, measured on Android and iOS.
- **SC-015**: No teacher sale is withdrawable before its refund window plus review buffer closes or while an associated refund hold is open. A day-13 request decided on day 16 blocks an attempted payout; rejection releases the hold, while acceptance reverses the sale and records fee allocation exactly once. Every journal balances to the piaster.
- **SC-016**: In Phase 1, teachers can see approval/rejection in product status; live signup is enabled only after Supabase Auth confirmation email delivery is verified through custom SMTP. This confirmation delivery is independent of the Phase 3a outbox. From Phase 3a, teacher-plan expiry emails are queued 7 days and 1 day before expiry through the persisted outbox; email versions of teacher approval/rejection and refund decisions also use it. Each outbox event has an idempotency key, status and timestamp, localized AR/EN template, and bounded retry; rerunning the scheduler does not create duplicate outbox entries. The 3-day grace period applies only to teacher plan periods; learners have no grace period.

## Delivery Phases

1. Age/guardian consent registration; primary and independent backup operator provisioning and `/operator`; teacher terms and approval; plans/configuration; authoring and private materials.
2. Owner video upload/protected playback and validated watermark behavior.
3a. Paymob test/live-gated course and teacher-plan checkout; verified webhooks/reconciliation; enrollment/expiry; email outbox, reminders and decision messages; authenticated purchase and lesson journey.
3b. Refund adjudication and processing; monthly payouts; MCQ practice.
4. Public catalog/search and progress.
5. Course-linked exams (future only); an already-started exam attempt may finish after course expiry.

Live Phase 3a is gated on Paymob merchant verification and email-provider/pricing verification. Phase 3a must first pass against a Paymob TEST account. Teacher plans and fixed plan/course configurations are Phase 1; teacher purchase starts in Phase 3a. Configure gateway fees and snapshot the fee/rate per sale. Phase 3b live refunds/payouts remain gated on fee-split and legal/tax review.

## Out of Scope (this release)

Certificates, automatic recurring billing, essay/short-answer practice, open self-service publishing, ratings/reviews, discounts, bundles, live sessions, student discussion, native mobile apps.

## Assumptions

- Teacher plan purchases are one-time payments for one month; renewal is manual.
- Courses may be free (price zero).
- Course/lesson practice is multiple-choice only. Exam question tables and triggers are unchanged; free-text/essay work is future work.
- Prices are in EGP; course and plan payments use Paymob.
- No solution can fully prevent screen recording; the product must not promise it.

## Decisions (resolved Open Questions)

- **OQ4 — Teacher terms rollout (DECISION)**: Use a placeholder terms-version string during Phase 1 development. Final legal text gates live launch only.
- **G1 — Course lifecycle**: Use constrained statuses draft, in_review, published, unpublished, and taken_down; store takedown timestamp/operator/reason and soft-delete timestamp. Hard delete is prohibited after any enrollment or where free-course counting applies; soft-deleted free-priced courses remain counted.
- **G2 — Course beneficiary and under-15 identity**: Store the course beneficiary learner on the payment order; under 15 the linked guardian aged at least 18 must be buyer, ages 15–17 the learner or linked guardian aged at least 18 may buy, and otherwise the learner must buy. The webhook enrolls the beneficiary. An under-15 login is a unique Supabase Auth email alias formed from the guardian's verified primary email by appending `+<unique-child-tag>` to the local part before `@`; the alias and primary email use the same domain, and the resulting login must be unique in Auth. The guardian controls the mailbox and verifies the account through the link delivered to the alias before activation. If the guardian's provider does not route plus-address aliases, signup stays unverified and the localized AR/EN message explains that the alias must reach the guardian's inbox and suggests using a guardian-controlled address/provider that supports plus-addressing, such as Gmail. Do not detect provider support or activate an unverified account. Watermark the guardian primary account email resolved through the guardian link. Username-based child login is future work only if guardians report problems; guardian-profile switching is future work.
- **G3 — Video-hour cap timing and rejection**: Enforce when trusted provider processing completes with confirmed duration; count ready, non-deleted videos, including unpublished courses and the free-priced course. Reject an over-cap video, localize the owner message, and prevent lesson publish readiness.
- **G4 — Active enrollment uniqueness and expiry**: A learner cannot have overlapping scheduled or active periods for the same course. A scheduled job changes expired rows; each access check also compares server time. Renewal inserts a new immutable row; early renewal starts at the prior finite end, while renewal after expiry starts at payment confirmation. Range constraints and SQLSTATE are specified in the data model.
- **G21 — Guardian adulthood**: A guardian must be at least 18, computed server-side from private DOB, to create or link an under-15 account, give consent, or pay for a learner.
- **G22 — Video session accounting**: Deny a new session when ready, non-deleted video seconds already reach the Plan cap; count active uploading/processing sessions only for the configurable concurrency limit. A session expires at Bunny `AuthorizationExpire` (pilot default six hours), and cleanup releases it. Processing completion is serialized per teacher; over-cap videos enter `rejected_over_limit` and the retryable deletion queue. Reconcile orphaned provider assets daily. Video activation depends only on the existing Bunny trial checks.
- **G23 — Operator review and maker-checker scope**: Teacher approval and first-course review use one operator who is not the item subject. Each refund, including automatic `paid_unfulfilled` and exception refunds, uses one operator decision; that operator is not requester, buyer, beneficiary, course owner/teacher, or payee. Only teacher payouts and teacher-debit write-offs require two distinct operators; creator and approver differ, and neither is the payee/affected teacher. A backup operator must exist before the first payout.
- **G24 — Pilot configuration defaults**: Store configurable defaults in Configuration: refund review buffer 2 days; payment fulfillment retries 3; refund-command retries 3; video uploads 20 sessions per teacher per day; concurrent video processing 3; upload-session TTL 6 hours and equal to Bunny `AuthorizationExpire`; daily payout cap 2,000,000 piasters; teacher-debit reserve cap 200,000 piasters. Payments are OFF until live gates pass, uploads ON, payouts OFF until the first payout is approved by two operators. Upload size defaults remain 50 MB/material and 2 GB/video. All money values are integer piasters.
- **G6 — Teacher decision notices**: Phase 1 shows approval/rejection in product status; email versions use the Phase 3a outbox.
- **G7 — Plan cap source**: Store video_hour_cap_hours on Plan beside price, paid-course limit, and commission. Configuration does not duplicate per-plan video-hour caps.
- **G8 — Settlement and refund deficit**: Record actual gateway settlement data, expose unmatched differences for operator reconciliation, and cover any post-refund cash deficit with a balanced top-up journal.
- **G9 — Traceability**: tasks.md contains a row for every FR-001 through FR-032 with one or more implementation tasks.
- **G10 — Unpublished course access**: Unpublishing removes a course from catalog/search and blocks new purchases. Active learners keep access to their enrollment end; existing learners may renew while unpublished. Only operator takedown blocks existing access immediately.
- **G11 — Teacher debit write-off**: Carry a refund-related teacher debit forward and deduct it from future earnings. A post-payout exception refund for takedown, fraud, or chargeback creates debt for the full paid teacher share plus fee allocation (for example, 40,000 piasters); it follows this same rule. If the teacher leaves or has no future earnings, the platform absorbs the debit through a configured, balanced `teacher_debit_write_off` journal approved by two distinct operators, neither the affected teacher/payee. Never request repayment from the teacher.
- **G12 — Video cap enforcement and cleanup**: Deny upload sessions once ready, non-deleted seconds reach the Plan cap; limit concurrent uploading/processing videos to an operator-configurable default of 3; serialize processing-completion cap checks per teacher; immediately request Bunny deletion for rejected videos and retry failed deletes during reconciliation.
- **G13 — Under-15 account decision**: See the canonical product decision in G2 and acceptance criteria in FR-025.
- **G14 — Paid fulfillment recovery**: Payment and fulfillment have distinct states. An order that is paid but cannot be fulfilled remains inaccessible, is retried 3 times by default, then requires one eligible operator refund decision before the automatic Paymob refund command; operator intervention is needed for terminal refund-command failure.
- **G15 — Refund holds and payout calculation**: Open refund requests hold the related sale out of payout. A single eligibility view calculates net due per originating sale after maturity plus the configured review buffer. Post-payout exception refunds for takedown, fraud, or chargeback create debt for the full paid teacher share plus fee allocation (for example, 40,000 piasters), carried against future earnings; if none remain, the platform absorbs it by a two-operator-approved write-off from the dedicated reserve. Never request repayment.
- **G16 — Upload lifetime and deletion**: Upload sessions reserve capacity until the provider signature expiry and are released by cleanup. All removal reasons use a retryable delete queue; daily reconciliation removes provider orphans. Video caps and usage are measured in seconds.
- **G17 — Enrollment overlap**: Scheduled and active enrollment periods for one course/learner cannot overlap. A conflicting renewal fails with SQLSTATE `23P01`; unlimited access cannot be renewed into overlap.
- **G18 — Independent operations and release controls**: A tested backup operator exists before pilot and a second operator is provisioned before the first payout. Teacher approval and first-course review use one operator with no self-review; refunds use one independent operator decision; only payouts and teacher-debit write-offs use two-person maker-checker approval. Payments, uploads, and payouts have kill switches; configured caps and attempt limits apply.
- **G19 — Downgrade and publish meaning**: New publish includes any transition into published, including republishing. Downgrade blocks new uploads and publishing while preserving renewal and existing content; it never force-deletes content. Price-to-zero changes validate the one-free-course and five-hour rules.
- **G20 — Purchase-time age/consent snapshot**: Each course order records the learner's derived age and consent state at purchase; DOB remains private. Existing age thresholds, consent rules, and retention decisions are unchanged.

- **OQ1 — Age-rule scope**: Apply the minimum-age rule to every new registration.
- **OQ2 — Ages 15–17 payer**: The learner or guardian may consent and pay.
- **OQ3 — Age storage**: Store date of birth privately; age rules are computed server-side. DOB is RLS/server-only and never exposed to clients.
- **OQ7 — Refund eligibility**: Use a 14-day window with operator adjudication; the operator may deny for heavy use or repeated requests. Phase 3b has no usage-based eligibility rule. A usage-based rule may be considered after Phase 4 progress logging.
- **OQ9 — Downgrade/expiry above limits**: Keep existing courses published and block new publishing until within current limits.
- **OQ10 — Renewal grace**: Apply a 3-day grace period to teacher plan periods only; learners have no grace period.
- **OQ11 — Video-hour limits**: Use operator-configurable per-plan total video hours: Free 20, Pro 100, Ultra 500. The one free-priced course (maximum 5 hours) counts toward the total.
- **OQ13 — Upload method and limits**: Course materials use presigned direct-to-R2; videos use Bunny direct upload. Operator-configurable defaults are 50 MB per material and 2 GB per video. Verify CORS and Workers limits in Phase 1.
- **OQ14 — Revocation bound**: Protected video access is revoked within 60 seconds after cancellation, takedown, or expiry.
- **OQ15 — Cover policy**: Generate a sanitized public derivative when publishing; keep originals and drafts private.
- **OQ16 — Markdown**: Disallow links and images.
- **OQ18 — Payouts**: Record payouts manually each month; only sales older than 14 days are eligible; the 200 EGP minimum and monthly schedule are operator-configurable.
- **OQ20 — Teacher intake**: Provide a teacher application form reviewed in `/operator`.
- **OQ21 — Consent evidence**: Store only who consented, terms version, and timestamp; retain while the account exists. Legal review sets the final post-account-closure retention period before live learner launch. Audit records capture the same evidence.
- **OQ22 — Access duration**: Calculate duration in calendar months.
- **OQ23 — Exam attempt at course expiry**: Allow an already-started attempt to finish.
- **OQ25 — Privacy/content policy**: Draft a course-specific policy before live launch; this does not block development.
- **OQ26 — Under-15 authentication (DECIDED; see G2)**: The under-15 account decision is recorded in G2 and FR-025; this item is resolved and retained for traceability.
- **OQ28 — Phase split**: Split Phase 3 into 3a (Paymob checkout, webhook/reconciliation, enrollment/expiry, teacher plan purchase, email pipeline/reminders, authenticated lesson journey) and 3b (refunds, payouts, MCQ practice).

## Open Questions

- **OQ5 — Paymob onboarding eligibility**: Confirm individual onboarding without commercial registration/tax card or determine required business documentation (recommended: keep live payments disabled until Paymob confirms in writing); blocks live Phase 3a.
- **OQ6 — Paymob Marketplace/Send**: Verify availability and settlement terms or keep manual payouts only (recommended: retain manual payouts; Marketplace/Send is outside this release); blocks only any future automated payout integration.
- **OQ8 — Refund fee split**: Confirm only how the non-returned gateway fee is split between platform and teacher under the Paymob contract (recommended: contract-confirmed proportional split); blocks live Phase 3b refunds. Teacher debit carry-forward and write-off are decided by G11.
- **OQ12 — Automatic renewal later**: Research Paymob recurring methods and wallet support or keep manual renewal (recommended: manual renewal remains; recurring billing is future scope); blocks only future renewal design.
- **OQ17 — Paymob fee schedule**: Use the illustrative 2.75% + 3 EGP plus 14% VAT example or configure actual merchant-contract terms (recommended: actual contract terms only); blocks live payment launch in Phase 3a and live refunds in 3b.
- **OQ19 — Tax/legal collection status**: Obtain accountant/legal approval or defer live collection (recommended: defer until approved); blocks live Phase 3a and 3b.
- **OQ24 — Owner progress visibility**: Allow owners to view learner progress or keep it learner-private (recommended: learner-private); blocks owner analytics in Phase 4.
- **OQ27 — Email providers and pricing**: Select an HTTP API provider for the Phase 3a outbox and a custom SMTP provider for Supabase Auth confirmation, using one vendor only if it meets both channels' requirements; choose separate providers; or defer production sends while development uses test adapters (recommended: compare providers against deliverability, security, capacity, and verified pricing before selection). Blocks live Phase 1 signup until Auth SMTP is verified and production email delivery in Phase 3a.
- **OQ29 — Under-15 account model alternative**: Retain the account model in G2; or consider a child profile under the guardian account with no separate email (recommended: retain G2 unless pilot evidence shows child sign-in is a blocker). The alternative may simplify email setup but reduces independent sign-in/account separation; it is not applied.
- **OQ30 — Plan revenue recognition and reserve accounting**: Ask the accountant whether plan payments are recognized immediately or over the plan period, and how the teacher-debit reserve is funded and accounted for (recommended: do not enable plan ledger posting or write-offs until the accountant approves account mapping); blocks live plan sales/refunds/write-offs.
- **OQ32 — Teacher terms text**: Have legal review and approve final teacher terms before live teacher onboarding/publication; or keep the placeholder in live use while review continues (recommended: placeholder only during development and require approved text before live use). Blocks live Phase 1 teacher onboarding/publication; development proceeds.
