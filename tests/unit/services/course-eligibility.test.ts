import { describe, expect, it } from 'vitest'
import { loadCourseContract, requireCourseContract } from './008-course-contract-loader'

type RegistrationKind = 'learner' | 'teacher' | 'guardian'
type CourseEligibility = {
  evaluateRegistration(input: { kind: RegistrationKind; dateOfBirth: string; now: string }): { allowed: boolean; reason?: string }
  projectProfile(profile: Record<string, unknown>): Record<string, unknown>
  evaluateGuardianAction(input: { action: 'create_account' | 'link_account' | 'consent' | 'pay'; guardianDateOfBirth: string; learnerDateOfBirth: string; now: string }): { allowed: boolean }
  evaluateConsentAndPayment(input: { learnerId: string; learnerDateOfBirth: string; actorId: string; actorDateOfBirth: string; actorIsLinkedGuardian: boolean; now: string }): { mayConsent: boolean; mayPay: boolean }
  createGuardianLink(input: { guardianId: string; learnerId: string }): { allowed: boolean }
  canPublish(input: { dateOfBirth: string; approved: boolean; now: string }): boolean
  acceptTeacherTerms(input: { teacherId: string; termsVersion: string; acceptedAt: string }): { termsVersion: string; acceptedAt: string }
  grantOperatorCapability(input: { actor: 'authenticated' | 'service_role'; targetUserId: string }): Promise<{ granted: boolean }>
  canReview(input: { operatorId: string; subjectId: string; isOperator: boolean }): boolean
  submitTeacherApplication(input: { userId: string }): Promise<{ status: string; reviewPath: string }>
}

const servicePath = 'src/lib/services/course-eligibility-service.ts'
const now = '2026-12-05T12:00:00.000Z'

describe('registration and authorization decisions (T059)', () => {
  it.each<RegistrationKind>(['learner', 'teacher', 'guardian'])(
    'denies registration below age 4 for %s registrations', async (kind) => {
      const api = requireCourseContract(await loadCourseContract<CourseEligibility>(servicePath), 'course eligibility')
      expect(api.evaluateRegistration({ kind, dateOfBirth: '2022-12-06', now })).toMatchObject({ allowed: false, reason: 'minimum_age' })
      expect(api.evaluateRegistration({ kind, dateOfBirth: '2022-12-05', now }).allowed).toBe(true)
    },
  )

  it('never includes date of birth in a profile projection', async () => {
    const api = requireCourseContract(await loadCourseContract<CourseEligibility>(servicePath), 'course eligibility')
    const projection = api.projectProfile({ id: 'learner-a', display_name: 'Learner', date_of_birth: '2012-01-01' })
    expect(projection).not.toHaveProperty('date_of_birth')
  })

  it.each(['create_account', 'link_account', 'consent', 'pay'] as const)(
    'requires an 18+ guardian for under-15 %s', async (action) => {
      const api = requireCourseContract(await loadCourseContract<CourseEligibility>(servicePath), 'course eligibility')
      expect(api.evaluateGuardianAction({ action, guardianDateOfBirth: '2009-12-06', learnerDateOfBirth: '2014-01-01', now }).allowed).toBe(false)
      expect(api.evaluateGuardianAction({ action, guardianDateOfBirth: '2008-12-05', learnerDateOfBirth: '2014-01-01', now }).allowed).toBe(true)
    },
  )

  it('allows a 15–17 learner or linked adult guardian to consent and pay, but denies an unrelated guardian', async () => {
    const api = requireCourseContract(await loadCourseContract<CourseEligibility>(servicePath), 'course eligibility')
    const learner = api.evaluateConsentAndPayment({ learnerId: 'learner', learnerDateOfBirth: '2010-12-05', actorId: 'learner', actorDateOfBirth: '2010-12-05', actorIsLinkedGuardian: false, now })
    expect(learner).toEqual({ mayConsent: true, mayPay: true })
    const guardian = api.evaluateConsentAndPayment({ learnerId: 'learner', learnerDateOfBirth: '2010-12-05', actorId: 'guardian', actorDateOfBirth: '2000-01-01', actorIsLinkedGuardian: true, now })
    expect(guardian).toEqual({ mayConsent: true, mayPay: true })
    const unrelated = api.evaluateConsentAndPayment({ learnerId: 'learner', learnerDateOfBirth: '2010-12-05', actorId: 'unrelated', actorDateOfBirth: '2000-01-01', actorIsLinkedGuardian: false, now })
    expect(unrelated).toEqual({ mayConsent: false, mayPay: false })
    const underageGuardian = api.evaluateConsentAndPayment({ learnerId: 'learner', learnerDateOfBirth: '2010-12-05', actorId: 'guardian', actorDateOfBirth: '2009-12-06', actorIsLinkedGuardian: true, now })
    expect(underageGuardian).toEqual({ mayConsent: false, mayPay: false })
  })

  it('rejects a guardian-learner self-link', async () => {
    const api = requireCourseContract(await loadCourseContract<CourseEligibility>(servicePath), 'course eligibility')
    expect(api.createGuardianLink({ guardianId: 'same-user', learnerId: 'same-user' }).allowed).toBe(false)
  })

  it('allows publishing only for an approved publisher aged at least 18', async () => {
    const api = requireCourseContract(await loadCourseContract<CourseEligibility>(servicePath), 'course eligibility')
    expect(api.canPublish({ dateOfBirth: '2008-12-06', approved: true, now })).toBe(false)
    expect(api.canPublish({ dateOfBirth: '2000-01-01', approved: false, now })).toBe(false)
    expect(api.canPublish({ dateOfBirth: '2008-12-05', approved: true, now })).toBe(true)
  })

  it('records a placeholder teacher terms version and acceptance timestamp', async () => {
    const api = requireCourseContract(await loadCourseContract<CourseEligibility>(servicePath), 'course eligibility')
    expect(api.acceptTeacherTerms({ teacherId: 'teacher-a', termsVersion: 'placeholder-phase-1', acceptedAt: now }))
      .toEqual({ termsVersion: 'placeholder-phase-1', acceptedAt: now })
  })

  it('allows operator capability provisioning only through service-role SQL', async () => {
    const api = requireCourseContract(await loadCourseContract<CourseEligibility>(servicePath), 'course eligibility')
    await expect(api.grantOperatorCapability({ actor: 'authenticated', targetUserId: 'self' })).resolves.toEqual({ granted: false })
    await expect(api.grantOperatorCapability({ actor: 'service_role', targetUserId: 'operator-a' })).resolves.toEqual({ granted: true })
  })

  it('denies operator self-review while allowing review of another applicant', async () => {
    const api = requireCourseContract(await loadCourseContract<CourseEligibility>(servicePath), 'course eligibility')
    expect(api.canReview({ operatorId: 'operator-a', subjectId: 'operator-a', isOperator: true })).toBe(false)
    expect(api.canReview({ operatorId: 'operator-a', subjectId: 'teacher-a', isOperator: true })).toBe(true)
    expect(api.canReview({ operatorId: 'user-a', subjectId: 'teacher-a', isOperator: false })).toBe(false)
  })

  it('routes teacher applications to operator review and starts them pending', async () => {
    const api = requireCourseContract(await loadCourseContract<CourseEligibility>(servicePath), 'course eligibility')
    await expect(api.submitTeacherApplication({ userId: 'teacher-a' })).resolves.toEqual({ status: 'pending', reviewPath: '/operator' })
  })
})
