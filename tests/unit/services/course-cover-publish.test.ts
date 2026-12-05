import { describe, expect, it } from 'vitest'
import { loadCourseContract, requireCourseContract } from './008-course-contract-loader'

type CoverService = {
  publishCourse(input: { courseId: string; originalCoverAssetId: string; ownerId: string }): Promise<{ status: string; publicCoverAssetId: string }>
  publicCourseCover(courseId: string): Promise<{ assetId: string; url: string } | null>
  unpublishCourse(courseId: string): Promise<void>
  takeDownCourse(courseId: string): Promise<void>
}
const servicePath = 'src/lib/services/course-cover-service.ts'

describe('published course cover privacy (T070)', () => {
  it('creates a sanitized public derivative only at publication and keeps the original private', async () => {
    const api = requireCourseContract(await loadCourseContract<CoverService>(servicePath), 'course cover')
    expect(await api.publicCourseCover('draft-course')).toBeNull()
    const published = await api.publishCourse({ courseId: 'course-a', originalCoverAssetId: 'private-original', ownerId: 'owner-a' })
    expect(published.status).toBe('published')
    expect(published.publicCoverAssetId).not.toBe('private-original')
    const projection = await api.publicCourseCover('course-a')
    expect(projection).toMatchObject({ assetId: published.publicCoverAssetId })
    expect(projection).not.toHaveProperty('originalAssetId')
  })

  it('removes the public derivative projection when a course is unpublished', async () => {
    const api = requireCourseContract(await loadCourseContract<CoverService>(servicePath), 'course cover')
    await api.publishCourse({ courseId: 'course-a', originalCoverAssetId: 'private-original', ownerId: 'owner-a' })
    await api.unpublishCourse('course-a')
    expect(await api.publicCourseCover('course-a')).toBeNull()
  })

  it('removes the public derivative projection on takedown while preserving the private original', async () => {
    const api = requireCourseContract(await loadCourseContract<CoverService>(servicePath), 'course cover')
    await api.publishCourse({ courseId: 'course-a', originalCoverAssetId: 'private-original', ownerId: 'owner-a' })
    await api.takeDownCourse('course-a')
    expect(await api.publicCourseCover('course-a')).toBeNull()
  })
})
