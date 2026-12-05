import { describe, expect, it } from 'vitest'
import { loadCourseContract, requireCourseContract } from './008-course-contract-loader'

type Actor = { userId: string; dateOfBirth: string; approved: boolean }
type Result<T = unknown> = { data: T | null; error: { code: string } | null }
type CourseAuthoring = {
  createDraft(input: { title: string; linkedGroupId?: string | null }, actor: Actor, linkedGroupOwnerId?: string): Promise<Result<{ id: string; status: string }>>
  updateDraft(input: { courseId: string; title: string }, actor: Actor): Promise<Result<{ title: string }>>
  addLesson(input: { courseId: string; title: string }, actor: Actor): Promise<Result<{ id: string }>>
  setStatus(input: { courseId: string; status: string }, actor: Actor): Promise<Result<{ status: string }>>
  deleteCourse(input: { courseId: string; enrolled: boolean; freeCountApplies: boolean }, actor: Actor): Promise<Result>
  countFreeCourses(input: { ownerId: string; includeSoftDeleted: boolean }): Promise<number>
  canAccessCourse(input: { userId: string; ownerId: string; isLinkedGroupMember: boolean; activeEnrollment: boolean }): boolean
  canBuyCourse(input: { buyerId: string; courseOwnerId: string }): boolean
}

const servicePath = 'src/lib/services/course-authoring-service.ts'
const approvedOwner: Actor = { userId: 'owner-a', dateOfBirth: '1990-01-01', approved: true }

describe('course authoring contract (T002)', () => {
  it('requires approval before creating a course', async () => {
    const api = requireCourseContract(await loadCourseContract<CourseAuthoring>(servicePath), 'course authoring')
    const result = await api.createDraft({ title: 'Algebra' }, { ...approvedOwner, approved: false })
    expect(result.error?.code).toBe('teacher_not_approved')
    expect(result.data).toBeNull()
  })

  it('creates private drafts and allows only the owner to edit course and lesson drafts', async () => {
    const api = requireCourseContract(await loadCourseContract<CourseAuthoring>(servicePath), 'course authoring')
    const created = await api.createDraft({ title: 'Algebra' }, approvedOwner)
    expect(created.data?.status).toBe('draft')
    await expect(api.updateDraft({ courseId: created.data!.id, title: 'Updated title' }, approvedOwner)).resolves.toMatchObject({ data: { title: 'Updated title' } })
    await expect(api.updateDraft({ courseId: created.data!.id, title: 'Unauthorized title' }, { ...approvedOwner, userId: 'owner-b' })).resolves.toMatchObject({ error: { code: 'not_course_owner' } })
    const lesson = await api.addLesson({ courseId: created.data!.id, title: 'Linear equations' }, approvedOwner)
    expect(lesson.error).toBeNull()
    const unrelated = await api.addLesson({ courseId: created.data!.id, title: 'Unauthorized edit' }, { ...approvedOwner, userId: 'owner-b' })
    expect(unrelated.error?.code).toBe('not_course_owner')
  })

  it('allows only same-owner group links; group membership alone does not grant course access and an owner cannot buy their own course', async () => {
    const api = requireCourseContract(await loadCourseContract<CourseAuthoring>(servicePath), 'course authoring')
    const ownGroup = await api.createDraft({ title: 'Algebra', linkedGroupId: 'group-owned-by-a' }, approvedOwner, approvedOwner.userId)
    expect(ownGroup.error).toBeNull()
    const foreignGroup = await api.createDraft({ title: 'Algebra', linkedGroupId: 'group-owned-by-b' }, approvedOwner, 'owner-b')
    expect(foreignGroup.error?.code).toBe('group_owner_mismatch')
    expect(api.canAccessCourse({ userId: 'group-learner', ownerId: approvedOwner.userId, isLinkedGroupMember: true, activeEnrollment: false })).toBe(false)
    expect(api.canBuyCourse({ buyerId: approvedOwner.userId, courseOwnerId: approvedOwner.userId })).toBe(false)
  })

  it('holds a first course for review and applies the approved subsequent-course behavior', async () => {
    const api = requireCourseContract(await loadCourseContract<CourseAuthoring>(servicePath), 'course authoring')
    const first = await api.createDraft({ title: 'First course' }, approvedOwner)
    const submitted = await api.setStatus({ courseId: first.data!.id, status: 'in_review' }, approvedOwner)
    expect(submitted.data?.status).toBe('in_review')
    const later = await api.createDraft({ title: 'Later course' }, approvedOwner)
    const published = await api.setStatus({ courseId: later.data!.id, status: 'published' }, approvedOwner)
    expect(published.data?.status).toBe('published')
  })

  it('rejects invalid course status transitions', async () => {
    const api = requireCourseContract(await loadCourseContract<CourseAuthoring>(servicePath), 'course authoring')
    const draft = await api.createDraft({ title: 'Algebra' }, approvedOwner)
    const result = await api.setStatus({ courseId: draft.data!.id, status: 'taken_down' }, approvedOwner)
    expect(result.error?.code).toBe('invalid_course_status_transition')
  })

  it('soft-deletes courses and denies hard deletion after enrollment or while free-course counting applies', async () => {
    const api = requireCourseContract(await loadCourseContract<CourseAuthoring>(servicePath), 'course authoring')
    await expect(api.deleteCourse({ courseId: 'course-enrolled', enrolled: true, freeCountApplies: false }, approvedOwner))
      .resolves.toMatchObject({ error: { code: 'hard_delete_forbidden' } })
    await expect(api.deleteCourse({ courseId: 'free-course-counted', enrolled: false, freeCountApplies: true }, approvedOwner))
      .resolves.toMatchObject({ error: { code: 'hard_delete_forbidden' } })
    await expect(api.deleteCourse({ courseId: 'unused-paid-course', enrolled: false, freeCountApplies: false }, approvedOwner))
      .resolves.toMatchObject({ data: { deletedAt: expect.any(String) } })
  })

  it('counts a soft-deleted free-priced course toward the one-free-course limit', async () => {
    const api = requireCourseContract(await loadCourseContract<CourseAuthoring>(servicePath), 'course authoring')
    await expect(api.countFreeCourses({ ownerId: approvedOwner.userId, includeSoftDeleted: true })).resolves.toBe(1)
  })
})
