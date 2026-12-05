import { describe, expect, it } from 'vitest'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { asMockSupabaseClient } from './008-mock-supabase'
import { getPrivateProfileProjection, canPublishCourse, acceptTeacherTerms, canReviewApplication, submitTeacherApplication } from '../../../src/lib/services/course-eligibility-service'
import { decideRegistration, decideGuardianAction, decideConsentAndPayment, decidePublisherEligibility, decideSelfReview, projectPublicProfile } from '../../../src/lib/courses/policy/course-eligibility'

const now = '2026-12-05T12:00:00.000Z'
const fixture = () => asMockSupabaseClient({ from: (table: string) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: table === 'profiles' ? { id: 'teacher-a', date_of_birth: '1990-01-01' } : { status: 'approved', teacher_user_id: 'teacher-a' }, error: null }) }) }), insert: () => ({ select: () => ({ single: async () => ({ data: { terms_version: 'placeholder-phase-1', accepted_at: now }, error: null }) }) }) }) })
describe('eligibility policy and session-derived operations (T059)', () => {
  it.each(['learner', 'teacher', 'guardian'] as const)('denies under-4 %s registration', (kind) => { expect(decideRegistration({ kind, dateOfBirth: '2022-12-06', now })).toMatchObject({ allowed: false, reason: 'minimum_age' }) })
  it('never projects private date of birth', () => { expect(projectPublicProfile({ id: 'user-a', date_of_birth: '2012-01-01' })).not.toHaveProperty('date_of_birth') })
  it('loads the authenticated profile before returning a public projection', async () => { await expect(getPrivateProfileProjection(fixture(), 'learner-a')).resolves.not.toHaveProperty('date_of_birth') })
  it.each(['create_account', 'link_account', 'consent', 'pay'] as const)('requires an 18+ guardian for under-15 %s', (action) => { expect(decideGuardianAction({ guardianDateOfBirth: '2009-12-06', learnerDateOfBirth: '2014-01-01', now, action })).toMatchObject({ allowed: false }) })
  it('allows an age 15–17 learner or linked adult to consent and pay', () => {
    expect(decideConsentAndPayment({ learnerDateOfBirth: '2010-12-05', actorDateOfBirth: '2010-12-05', isLinkedGuardian: false, now })).toEqual({ mayConsent: true, mayPay: true })
    expect(decideConsentAndPayment({ learnerDateOfBirth: '2010-12-05', actorDateOfBirth: '2000-01-01', isLinkedGuardian: true, now })).toEqual({ mayConsent: true, mayPay: true })
  })
  it('requires approved adult publisher facts loaded by the operation', async () => {
    expect(decidePublisherEligibility({ dateOfBirth: '2000-01-01', isApproved: true, now })).toMatchObject({ allowed: true })
    await expect(canPublishCourse(fixture(), 'teacher-a', 'course-a')).resolves.toBe(true)
  })
  it('records placeholder terms and routes application to operator review', async () => {
    await expect(acceptTeacherTerms(fixture(), 'teacher-a', 'placeholder-phase-1')).resolves.toMatchObject({ termsVersion: 'placeholder-phase-1' })
    await expect(submitTeacherApplication(fixture(), 'teacher-a')).resolves.toMatchObject({ status: 'pending', reviewPath: '/operator' })
  })
  it('denies operator self-review based on capability and subject facts', async () => {
    expect(decideSelfReview({ operatorId: 'operator-a', subjectId: 'operator-a', isOperator: true })).toBe(false)
    await expect(canReviewApplication(fixture(), 'operator-a', 'application-a')).resolves.toBe(true)
  })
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
  })
})
