import { describe, expect, it } from 'vitest'
import { createCourseDraft, updateCourseDraft, addCourseLesson, publishCourse, deleteCourse, countFreeCourses } from '../../../src/lib/services/course-authoring-service'
import { decideFirstCoursePublication, decideHardDelete, decideCourseAccess, decideGroupLink, decideOwnerPurchase, decideCourseTransition } from '../../../src/lib/courses/policy/course-authoring'
import { createRecordingSupabaseMock } from './008-mock-supabase'

function fixture() {
  return createRecordingSupabaseMock({
    profiles: [{ id: 'teacher-a', date_of_birth: '1990-01-01' }],
    teacher_approvals: [{ teacher_user_id: 'teacher-a', status: 'approved' }],
    courses: [],
    lessons: [],
    enrollments: [],
  })
}

describe('course authoring contract (T002)', () => {
  it('loads approval for the session user before creating a draft', async () => {
    const mock = fixture()
    await expect(createCourseDraft(mock.client, 'teacher-a', { title: 'Algebra' })).resolves.toMatchObject({ status: 'draft', id: expect.any(String) })
    expect(mock.queries).toContainEqual({ table: 'teacher_approvals', op: 'select', filters: [{ column: 'teacher_user_id', value: 'teacher-a' }] })
    expect(mock.queries).toContainEqual(expect.objectContaining({ table: 'courses', op: 'insert', payload: expect.objectContaining({ owner_id: 'teacher-a', title: 'Algebra', status: 'draft' }) }))
  })
  it('rejects course creation when the session user has no approved teacher row', async () => {
    const mock = createRecordingSupabaseMock({ profiles: [{ id: 'teacher-a', date_of_birth: '1990-01-01' }], teacher_approvals: [], courses: [] })
    await expect(createCourseDraft(mock.client, 'teacher-a', { title: 'Algebra' })).rejects.toMatchObject({ code: 'teacher_not_approved' })
    expect(mock.queries).toContainEqual({ table: 'teacher_approvals', op: 'select', filters: [{ column: 'teacher_user_id', value: 'teacher-a' }] })
  })
  it('loads course ownership from the database before publishing', async () => {
    const mock = fixture()
    mock.rows.courses.push({ id: 'course-a', owner_id: 'teacher-a', status: 'in_review' })
    await expect(publishCourse(mock.client, 'teacher-a', 'course-a')).resolves.toMatchObject({ status: 'published' })
    expect(mock.queries).toContainEqual({ table: 'courses', op: 'select', filters: [{ column: 'id', value: 'course-a' }] })
    expect(mock.queries).toContainEqual(expect.objectContaining({ table: 'courses', op: 'update', filters: [{ column: 'id', value: 'course-a' }], payload: expect.objectContaining({ status: 'published' }) }))
  })
  it('loads owner and draft rows before updating a course or lesson', async () => {
    const mock = fixture()
    mock.rows.courses.push({ id: 'course-a', owner_id: 'teacher-a', status: 'draft' })
    await expect(updateCourseDraft(mock.client, 'teacher-a', 'course-a', 'Updated')).resolves.toMatchObject({ title: 'Updated' })
    expect(mock.queries).toContainEqual(expect.objectContaining({ table: 'courses', op: 'update', filters: [{ column: 'id', value: 'course-a' }], payload: { title: 'Updated' } }))
    await expect(addCourseLesson(mock.client, 'teacher-a', 'course-a', 'Lesson 1')).resolves.toHaveProperty('id')
    expect(mock.queries).toContainEqual(expect.objectContaining({ table: 'lessons', op: 'insert', payload: expect.objectContaining({ course_id: 'course-a', title: 'Lesson 1' }) }))
  })
  it('denies an update when the database course owner differs from the session user', async () => {
    const mock = fixture()
    mock.rows.courses.push({ id: 'course-a', owner_id: 'teacher-b', status: 'draft' })
    await expect(updateCourseDraft(mock.client, 'teacher-a', 'course-a', 'Unauthorized')).rejects.toMatchObject({ code: 'not_course_owner' })
    expect(mock.queries).toContainEqual({ table: 'courses', op: 'select', filters: [{ column: 'id', value: 'course-a' }] })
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
    const mock = fixture()
    mock.rows.courses.push({ id: 'free-a', owner_id: 'teacher-a', price_piasters: 0, deleted_at: '2026-12-01T00:00:00Z' })
    await expect(countFreeCourses(mock.client, 'teacher-a')).resolves.toBe(1)
    expect(mock.queries).toContainEqual({ table: 'courses', op: 'select', filters: [{ column: 'owner_id', value: 'teacher-a' }] })
  })
  it('loads course state before deleting', async () => {
    const mock = fixture()
    mock.rows.courses.push({ id: 'course-a', owner_id: 'teacher-a', status: 'draft' })
    await expect(deleteCourse(mock.client, 'teacher-a', 'course-a')).resolves.toMatchObject({ deletedAt: expect.any(String) })
    expect(mock.queries).toContainEqual(expect.objectContaining({ table: 'courses', op: 'update', filters: [{ column: 'id', value: 'course-a' }], payload: expect.objectContaining({ deleted_at: expect.any(String) }) }))
  })
})
