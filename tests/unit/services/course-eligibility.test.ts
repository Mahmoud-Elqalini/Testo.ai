import { describe, expect, it } from 'vitest'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createRecordingSupabaseMock } from './008-mock-supabase'
import { getPrivateProfileProjection, canPublishCourse, acceptTeacherTerms, canReviewApplication, submitTeacherApplication } from '../../../src/lib/services/course-eligibility-service'
import { decideRegistration, decideGuardianAction, decideConsentAndPayment, decidePublisherEligibility, decideSelfReview, projectPublicProfile } from '../../../src/lib/courses/policy/course-eligibility'

const now = '2026-12-05T12:00:00.000Z'
const fixture = (approved = true) => createRecordingSupabaseMock({
  profiles: [{ id: 'teacher-a', date_of_birth: '1990-01-01', email: 'teacher@example.test' }, { id: 'learner-a', date_of_birth: '2012-01-01' }],
  teacher_approvals: [{ id: 'application-a', teacher_user_id: 'teacher-a', status: approved ? 'approved' : 'pending' }],
  operator_capabilities: [{ user_id: 'operator-a' }],
  teacher_terms_acceptances: [],
})
describe('eligibility policy and session-derived operations (T059)', () => {
  it.each(['learner', 'teacher', 'guardian'] as const)('denies under-4 %s registration', (kind) => { expect(decideRegistration({ kind, dateOfBirth: '2022-12-06', now })).toMatchObject({ allowed: false, reason: 'minimum_age' }) })
  it('never projects private date of birth', () => { expect(projectPublicProfile({ id: 'user-a', date_of_birth: '2012-01-01' })).not.toHaveProperty('date_of_birth') })
  it('loads the authenticated profile before returning a public projection', async () => {
    const mock = fixture()
    await expect(getPrivateProfileProjection(mock.client, 'learner-a')).resolves.not.toHaveProperty('date_of_birth')
    expect(mock.queries).toContainEqual({ table: 'profiles', op: 'select', filters: [{ column: 'id', value: 'learner-a' }] })
  })
  it.each(['create_account', 'link_account', 'consent', 'pay'] as const)('requires an 18+ guardian for under-15 %s', (action) => { expect(decideGuardianAction({ guardianDateOfBirth: '2009-12-06', learnerDateOfBirth: '2014-01-01', now, action })).toMatchObject({ allowed: false }) })
  it('allows an age 15–17 learner or linked adult to consent and pay', () => {
    expect(decideConsentAndPayment({ learnerDateOfBirth: '2010-12-05', actorDateOfBirth: '2010-12-05', isLinkedGuardian: false, now })).toEqual({ mayConsent: true, mayPay: true })
    expect(decideConsentAndPayment({ learnerDateOfBirth: '2010-12-05', actorDateOfBirth: '2000-01-01', isLinkedGuardian: true, now })).toEqual({ mayConsent: true, mayPay: true })
  })
  it('requires approved adult publisher facts loaded by the operation', async () => {
    expect(decidePublisherEligibility({ dateOfBirth: '2000-01-01', isApproved: true, now })).toMatchObject({ allowed: true })
    const mock = fixture()
    await expect(canPublishCourse(mock.client, 'teacher-a', 'course-a')).resolves.toBe(true)
    expect(mock.queries).toContainEqual({ table: 'profiles', op: 'select', filters: [{ column: 'id', value: 'teacher-a' }] })
    expect(mock.queries).toContainEqual({ table: 'teacher_approvals', op: 'select', filters: [{ column: 'teacher_user_id', value: 'teacher-a' }] })
  })
  it('rejects publishing when the session user has no approved teacher row', async () => {
    const mock = fixture(false)
    await expect(canPublishCourse(mock.client, 'teacher-a', 'course-a')).rejects.toMatchObject({ code: 'teacher_not_approved' })
    expect(mock.queries).toContainEqual({ table: 'teacher_approvals', op: 'select', filters: [{ column: 'teacher_user_id', value: 'teacher-a' }] })
  })
  it('records placeholder terms and routes application to operator review', async () => {
    const termsMock = fixture()
    await expect(acceptTeacherTerms(termsMock.client, 'teacher-a', 'placeholder-phase-1')).resolves.toMatchObject({ termsVersion: 'placeholder-phase-1' })
    expect(termsMock.queries).toContainEqual(expect.objectContaining({ table: 'teacher_terms_acceptances', op: 'insert', payload: expect.objectContaining({ teacher_user_id: 'teacher-a', terms_version: 'placeholder-phase-1' }) }))
    const applicationMock = fixture()
    await expect(submitTeacherApplication(applicationMock.client, 'teacher-a')).resolves.toMatchObject({ status: 'pending', reviewPath: '/operator' })
    expect(applicationMock.queries).toContainEqual(expect.objectContaining({ table: 'teacher_approvals', op: 'insert', payload: expect.objectContaining({ teacher_user_id: 'teacher-a', status: 'pending' }) }))
  })
  it('denies operator self-review based on capability and subject facts', async () => {
    expect(decideSelfReview({ operatorId: 'operator-a', subjectId: 'operator-a', isOperator: true })).toBe(false)
    const mock = fixture()
    await expect(canReviewApplication(mock.client, 'operator-a', 'application-a')).resolves.toBe(true)
    expect(mock.queries).toContainEqual({ table: 'operator_capabilities', op: 'select', filters: [{ column: 'user_id', value: 'operator-a' }] })
    expect(mock.queries).toContainEqual({ table: 'teacher_approvals', op: 'select', filters: [{ column: 'id', value: 'application-a' }] })
  })
  // Guard test: this is not red evidence; there must be no application-level writer for operator capability.
  it('fails if application code can write operator capabilities', async () => {
    const files: string[] = []
    const walk = async (dir: string): Promise<void> => { for (const entry of await readdir(dir, { withFileTypes: true })) { const path = join(dir, entry.name); if (entry.isDirectory()) await walk(path); else files.push(path) } }
    await walk('src')
    const offenders: string[] = []
    for (const file of files) {
      const source = await readFile(file, 'utf8')
      const writesCapability = /operator_capabilities[\s\S]{0,160}\.(?:insert|update)\s*\(|\.(?:insert|update)\s*\([\s\S]{0,160}operator_capabilities/i.test(source)
      if (writesCapability) offenders.push(file)
    }
    expect(offenders).toEqual([])
  }, 30_000)
})
