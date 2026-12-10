import { describe, expect, it } from 'vitest'
import { createMaterialUpload, createMaterialDownload } from '../../../src/lib/services/course-material-storage-service'
import { decideMaterialUpload, decideMaterialDownload } from '../../../src/lib/courses/policy/course-material-storage'
import { createRecordingSupabaseMock } from './008-mock-supabase'

const fixture = (courseOwner = 'owner-a') => createRecordingSupabaseMock({
  courses: [{ id: 'course-a', owner_id: courseOwner, status: 'published' }],
  course_assets: [{ id: 'asset-a', course_id: 'course-a', download_allowed: true }],
  enrollments: [{ id: 'enrollment-a', course_id: 'course-a', learner_user_id: 'learner-a', status: 'active' }],
  configuration: [{ key: 'max_material_bytes', value: 50 * 1024 * 1024 }],
})
describe('course material storage contract (T004)', () => {
  it('loads ownership from the course row before requesting a presigned R2 upload', async () => {
    const mock = fixture()
    await expect(createMaterialUpload(mock.client, 'owner-a', 'course-a', { fileName: 'notes.pdf', contentType: 'application/pdf', sizeBytes: 1024, downloadAllowed: true })).resolves.toMatchObject({ method: 'PUT', storageProvider: 'r2' })
    expect(mock.queries).toContainEqual({ table: 'courses', op: 'select', filters: [{ column: 'id', value: 'course-a' }] })
    expect(mock.queries).toContainEqual(expect.objectContaining({ table: 'course_assets', op: 'insert', payload: expect.objectContaining({ course_id: 'course-a', download_allowed: true }) }))
  })
  it('denies upload when the course row belongs to another session user', async () => {
    const mock = fixture('teacher-b')
    await expect(createMaterialUpload(mock.client, 'teacher-a', 'course-a', { fileName: 'notes.pdf', contentType: 'application/pdf', sizeBytes: 10, downloadAllowed: true })).rejects.toMatchObject({ code: 'not_course_owner' })
    expect(mock.queries).toContainEqual({ table: 'courses', op: 'select', filters: [{ column: 'id', value: 'course-a' }] })
  })
  it('enforces the 50 MB default through policy facts', () => {
    expect(decideMaterialUpload({ isOwner: true, sizeBytes: 50 * 1024 * 1024, maxMaterialBytes: 50 * 1024 * 1024 })).toMatchObject({ allowed: true })
    expect(decideMaterialUpload({ isOwner: true, sizeBytes: 50 * 1024 * 1024 + 1, maxMaterialBytes: 50 * 1024 * 1024 })).toMatchObject({ allowed: false })
  })
  it('loads enrollment and download permission rows from the database', async () => {
    const mock = fixture()
    await expect(createMaterialDownload(mock.client, 'learner-a', 'asset-a')).resolves.toHaveProperty('url')
    expect(mock.queries).toContainEqual({ table: 'course_assets', op: 'select', filters: [{ column: 'id', value: 'asset-a' }] })
    expect(mock.queries).toContainEqual({ table: 'enrollments', op: 'select', filters: [{ column: 'learner_user_id', value: 'learner-a' }, { column: 'course_id', value: 'course-a' }, { column: 'status', value: 'active' }] })
    expect(decideMaterialDownload({ isOwner: false, hasActiveEnrollment: true, downloadAllowed: false })).toMatchObject({ allowed: false })
  })
})
