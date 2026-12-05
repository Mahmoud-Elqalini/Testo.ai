import { describe, expect, it } from 'vitest'
import { createMaterialUpload, createMaterialDownload } from '../../../src/lib/services/course-material-storage-service'
import { decideMaterialUpload, decideMaterialDownload } from '../../../src/lib/courses/policy/course-material-storage'
import { asMockSupabaseClient } from './008-mock-supabase'

const fixture = () => asMockSupabaseClient({ from: (table: string) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: table === 'courses' ? { id: 'course-a', owner_id: 'owner-a' } : { id: 'asset-a', download_allowed: true }, error: null }) }) }) }) })
describe('course material storage contract (T004)', () => {
  it('loads ownership from the course row before requesting a presigned R2 upload', async () => {
    const client = fixture()
    await expect(createMaterialUpload(client, 'owner-a', 'course-a', { fileName: 'notes.pdf', contentType: 'application/pdf', sizeBytes: 1024, downloadAllowed: true })).resolves.toMatchObject({ method: 'PUT', storageProvider: 'r2' })
  })
  it('denies upload when the course row belongs to another session user', async () => {
    const client = asMockSupabaseClient({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: 'course-a', owner_id: 'teacher-b' }, error: null }) }) }) }) })
    await expect(createMaterialUpload(client, 'teacher-a', 'course-a', { fileName: 'notes.pdf', contentType: 'application/pdf', sizeBytes: 10, downloadAllowed: true })).rejects.toMatchObject({ code: 'not_course_owner' })
  })
  it('enforces the 50 MB default through policy facts', () => {
    expect(decideMaterialUpload({ isOwner: true, sizeBytes: 50 * 1024 * 1024, maxMaterialBytes: 50 * 1024 * 1024 })).toMatchObject({ allowed: true })
    expect(decideMaterialUpload({ isOwner: true, sizeBytes: 50 * 1024 * 1024 + 1, maxMaterialBytes: 50 * 1024 * 1024 })).toMatchObject({ allowed: false })
  })
  it('loads enrollment and download permission rows from the database', async () => {
    const client = fixture()
    await expect(createMaterialDownload(client, 'learner-a', 'asset-a')).resolves.toHaveProperty('url')
    expect(decideMaterialDownload({ isOwner: false, hasActiveEnrollment: true, downloadAllowed: false })).toMatchObject({ allowed: false })
  })
})
