import { describe, expect, it } from 'vitest'
import { createCourseDraft, updateCourseDraft, addCourseLesson, publishCourse, deleteCourse, countFreeCourses } from '../../../src/lib/services/course-authoring-service'
import { decideFirstCoursePublication, decideHardDelete, decideCourseAccess, decideGroupLink, decideOwnerPurchase, decideCourseTransition } from '../../../src/lib/courses/policy/course-authoring'
import { asMockSupabaseClient } from './008-mock-supabase'

function fixture() {
  const rows = { profiles: [{ id: 'teacher-a', date_of_birth: '1990-01-01' }], teacher_approvals: [{ teacher_user_id: 'teacher-a', status: 'approved' }], courses: [] as Record<string, unknown>[] }
  const client = asMockSupabaseClient({ from: (table: keyof typeof rows) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: rows[table][0] ?? null, error: null }), then: (resolve: (value: unknown) => unknown) => resolve({ data: rows[table], error: null }) }) }), insert: () => ({ select: () => ({ single: async () => ({ data: null, error: null }) }) }) }) })
  return { rows, client }
}

describe('course authoring contract (T002)', () => {
  it('loads approval for the session user before creating a draft', async () => {
    const { client } = fixture()
    await expect(createCourseDraft(client, 'teacher-a', { title: 'Algebra' })).resolves.toMatchObject({ status: 'draft' })
  })
  it('loads course ownership from the database before publishing', async () => {
    const { client, rows } = fixture()
    rows.courses.push({ id: 'course-a', owner_id: 'teacher-a', status: 'in_review' })
    await expect(publishCourse(client, 'teacher-a', 'course-a')).resolves.toMatchObject({ status: 'published' })
  })
  it('loads owner and draft rows before updating a course or lesson', async () => {
    const { client, rows } = fixture()
    rows.courses.push({ id: 'course-a', owner_id: 'teacher-a', status: 'draft' })
    await expect(updateCourseDraft(client, 'teacher-a', 'course-a', 'Updated')).resolves.toMatchObject({ title: 'Updated' })
    await expect(addCourseLesson(client, 'teacher-a', 'course-a', 'Lesson 1')).resolves.toHaveProperty('id')
  })
  it('denies an update when the database course owner differs from the session user', async () => {
    const { client, rows } = fixture()
    rows.courses.push({ id: 'course-a', owner_id: 'teacher-b', status: 'draft' })
    await expect(updateCourseDraft(client, 'teacher-a', 'course-a', 'Unauthorized')).rejects.toMatchObject({ code: 'not_course_owner' })
  })
  it('requires same-owner group links and does not treat membership as enrollment', () => {
    expect(decideGroupLink({ courseOwnerId: 'teacher-a', groupOwnerId: 'teacher-a' })).toMatchObject({ allowed: true })
    expect(decideGroupLink({ courseOwnerId: 'teacher-a', groupOwnerId: 'teacher-b' })).toMatchObject({ allowed: false })
    expect(decideCourseAccess({ isOwner: false, hasActiveEnrollment: false, linkedGroupMember: true })).toBe(false)
  })
  it('denies owner self-purchase and invalid status transitions', () => {
    expect(decideOwnerPurchase({ buyerId: 'teacher-a', courseOwnerId: 'teacher-a' })).toBe(false)
    expect(decideCourseTransition({ from: 'draft', to: 'taken_down' })).toMatchObject({ allowed: false })
  })
  it('permits the second course only when the first was approved', () => {
    expect(decideFirstCoursePublication({ priorCourseApproved: false, priorCourseInReview: true })).toMatchObject({ allowed: false })
    expect(decideFirstCoursePublication({ priorCourseApproved: true, priorCourseInReview: false })).toMatchObject({ allowed: true })
  })
  it('derives deletion restrictions from enrollment and soft-deleted free-course rows', () => {
    expect(decideHardDelete({ hasEnrollment: true, countsTowardFreeLimit: false })).toMatchObject({ allowed: false })
    expect(decideHardDelete({ hasEnrollment: false, countsTowardFreeLimit: true })).toMatchObject({ allowed: false })
  })
  it('counts its own soft-deleted free-priced course', async () => {
    const { client, rows } = fixture()
    rows.courses.push({ id: 'free-a', owner_id: 'teacher-a', price_piasters: 0, deleted_at: '2026-12-01T00:00:00Z' })
    await expect(countFreeCourses(client, 'teacher-a')).resolves.toBe(1)
  })
  it('loads course state before deleting', async () => {
    const { client, rows } = fixture()
    rows.courses.push({ id: 'course-a', owner_id: 'teacher-a', status: 'draft' })
    await expect(deleteCourse(client, 'teacher-a', 'course-a')).resolves.toMatchObject({ deletedAt: expect.any(String) })
  })
})
