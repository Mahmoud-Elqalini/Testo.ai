import { describe, expect, it } from 'vitest'
import { loadCourseContract, requireCourseContract } from './008-course-contract-loader'

type UploadInput = { courseId: string; fileName: string; contentType: string; sizeBytes: number; downloadAllowed: boolean }
type StorageService = {
  createMaterialUpload(input: UploadInput, actor: { userId: string; courseOwnerId: string }, config?: { maxMaterialBytes?: number }): Promise<{ uploadUrl: string; method: string; storageProvider: string; downloadAllowed: boolean }>
  createMaterialDownload(input: { assetId: string; downloadAllowed: boolean }, actor: { userId: string; courseOwnerId: string; activeLearner: boolean }): Promise<{ url: string }>
}
const servicePath = 'src/lib/services/course-material-storage-service.ts'
const owner = { userId: 'owner-a', courseOwnerId: 'owner-a' }

describe('course material storage contract (T004)', () => {
  it('allows the course owner to request a presigned direct-to-R2 upload', async () => {
    const api = requireCourseContract(await loadCourseContract<StorageService>(servicePath), 'course material storage')
    const grant = await api.createMaterialUpload({ courseId: 'course-a', fileName: 'notes.pdf', contentType: 'application/pdf', sizeBytes: 1024, downloadAllowed: true }, owner)
    expect(new URL(grant.uploadUrl).protocol).toBe('https:')
    expect(grant).toMatchObject({ method: 'PUT', storageProvider: 'r2', downloadAllowed: true })
  })

  it('denies upload grants to a non-owner', async () => {
    const api = requireCourseContract(await loadCourseContract<StorageService>(servicePath), 'course material storage')
    await expect(api.createMaterialUpload({ courseId: 'course-a', fileName: 'notes.pdf', contentType: 'application/pdf', sizeBytes: 1024, downloadAllowed: true }, { userId: 'owner-b', courseOwnerId: 'owner-a' }))
      .rejects.toMatchObject({ code: 'not_course_owner' })
  })

  it('uses a configurable 50 MB default and rejects a file above the active limit', async () => {
    const api = requireCourseContract(await loadCourseContract<StorageService>(servicePath), 'course material storage')
    const base = { courseId: 'course-a', fileName: 'notes.pdf', contentType: 'application/pdf', downloadAllowed: true }
    await expect(api.createMaterialUpload({ ...base, sizeBytes: 50 * 1024 * 1024 }, owner)).resolves.toBeDefined()
    await expect(api.createMaterialUpload({ ...base, sizeBytes: 50 * 1024 * 1024 + 1 }, owner)).rejects.toMatchObject({ code: 'material_too_large' })
    await expect(api.createMaterialUpload({ ...base, sizeBytes: 60 * 1024 * 1024 }, owner, { maxMaterialBytes: 64 * 1024 * 1024 })).resolves.toBeDefined()
  })

  it('enforces download_allowed for an active learner', async () => {
    const api = requireCourseContract(await loadCourseContract<StorageService>(servicePath), 'course material storage')
    await expect(api.createMaterialDownload({ assetId: 'asset-a', downloadAllowed: false }, { userId: 'learner-a', courseOwnerId: 'owner-a', activeLearner: true }))
      .rejects.toMatchObject({ code: 'download_not_allowed' })
  })
})
