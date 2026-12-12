import { describe, expect, it } from 'vitest'
import { createMaterialUpload, createMaterialDownload, createMaterialDelete, completeMaterialUpload, cleanupStaleMaterialUploads } from '../../../src/lib/services/course-material-storage-service'
import type { R2Storage } from '../../../src/lib/services/r2-storage.server'
import { decideMaterialUpload, decideMaterialDownload } from '../../../src/lib/courses/policy/course-material-storage'
import { createRecordingSupabaseMock } from './008-mock-supabase'

const approved = [{ teacher_user_id: 'owner-a', status: 'approved' }, { teacher_user_id: 'teacher-b', status: 'approved' }, { teacher_user_id: 'operator-a', status: 'approved' }]
const fixture = (courseOwner = 'owner-a', extras: Record<string, Array<Record<string, unknown>>> = {}) => createRecordingSupabaseMock({
  courses: [{ id: 'course-a', owner_id: courseOwner, status: 'published' }],
  teacher_approvals: approved,
  operator_capabilities: [{ user_id: 'operator-a' }],
  course_assets: [{ id: 'asset-a', course_id: 'course-a', kind: 'material', storage_provider: 'r2', created_by: 'owner-a', provider_object_key: 'courses/course-a/asset-a.pdf', content_type: 'application/pdf', size_bytes: 100, state: 'ready', download_allowed: true }],
  configuration: [
    { key: 'max_material_bytes', value: 50 * 1024 * 1024 },
    { key: 'uploads_enabled', value: true },
    { key: 'max_pending_material_uploads_per_teacher', value: 20 },
  ],
  ...extras,
})
const storage = () => {
  const calls: Array<{ operation: string; input: Record<string, unknown> }> = []
  return {
    calls,
    storage: {
      async presignPut(input) { calls.push({ operation: 'presignPut', input }); return { url: 'https://r2.test/upload', headers: { 'content-type': input.contentType } } },
      async presignGet(input) { calls.push({ operation: 'presignGet', input }); return { url: 'https://r2.test/read' } },
      async headObject(input) { calls.push({ operation: 'headObject', input }); return { contentType: 'application/pdf', contentLength: 100 } },
      async deleteObject(input) { calls.push({ operation: 'deleteObject', input }) },
    } satisfies R2Storage,
  }
}
describe('course material storage contract (T004)', () => {
  it('loads ownership from the course row before requesting a presigned R2 upload', async () => {
    const mock = fixture()
    const r2 = storage()
    await expect(createMaterialUpload(mock.client, 'owner-a', 'course-a', { fileName: 'notes.pdf', contentType: 'application/pdf', sizeBytes: 1024, downloadAllowed: true }, r2.storage)).resolves.toMatchObject({ method: 'PUT', storageProvider: 'r2' })
    expect(mock.queries).toContainEqual({ table: 'courses', op: 'select', filters: [{ column: 'id', value: 'course-a' }] })
    expect(mock.queries).toContainEqual(expect.objectContaining({ table: 'teacher_approvals', op: 'select', filters: [{ column: 'teacher_user_id', value: 'owner-a' }, { column: 'status', value: 'approved' }] }))
    expect(mock.queries).toContainEqual(expect.objectContaining({ table: 'course_assets', op: 'insert', payload: expect.objectContaining({ course_id: 'course-a', download_allowed: true, original_file_name: 'notes.pdf', content_type: 'application/pdf', size_bytes: 1024, state: 'uploading' }) }))
    const key = String(r2.calls[0]?.input.key)
    expect(key).toMatch(/^courses\/course-a\/[0-9a-f-]+\.pdf$/i)
    expect(key).not.toContain('notes')
    expect(r2.calls[0]?.input.expiresInSeconds).toBeLessThanOrEqual(300)
    expect(r2.calls[0]?.input.contentLength).toBe(1024)
  })
  it('denies upload when the course row belongs to another session user', async () => {
    const mock = fixture('owner-a')
    await expect(createMaterialUpload(mock.client, 'teacher-b', 'course-a', { fileName: 'notes.pdf', contentType: 'application/pdf', sizeBytes: 10, downloadAllowed: true }, storage().storage)).rejects.toMatchObject({ code: 'not_course_owner' })
    expect(mock.queries).toContainEqual({ table: 'courses', op: 'select', filters: [{ column: 'id', value: 'course-a' }] })
  })
  it('enforces the 50 MB default through policy facts', () => {
    expect(decideMaterialUpload({ isOwner: true, isApprovedTeacher: true, sizeBytes: 50 * 1024 * 1024, maxMaterialBytes: 50 * 1024 * 1024 })).toMatchObject({ allowed: true })
    expect(decideMaterialUpload({ isOwner: true, isApprovedTeacher: true, sizeBytes: 50 * 1024 * 1024 + 1, maxMaterialBytes: 50 * 1024 * 1024 })).toMatchObject({ allowed: false })
  })
  it('denies learners in Phase 1 without querying enrollment state', async () => {
    const mock = fixture('owner-a', { course_assets: [{ id: 'asset-a', course_id: 'course-a', kind: 'material', storage_provider: 'r2', created_by: 'owner-a', provider_object_key: 'courses/course-a/asset-a.pdf', content_type: 'application/pdf', size_bytes: 100, state: 'ready', download_allowed: false }] })
    const r2 = storage()
    await expect(createMaterialDownload(mock.client, 'learner-a', 'asset-a', r2.storage)).rejects.toMatchObject({ code: 'material_access_denied' })
    expect(mock.queries).toContainEqual({ table: 'course_assets', op: 'select', filters: [{ column: 'id', value: 'asset-a' }] })
    expect(mock.queries.some((query) => query.table === 'enrollments')).toBe(false)
    expect(decideMaterialDownload({ isOwner: false, isOperator: false, hasActiveEnrollment: true, downloadAllowed: false })).toMatchObject({ allowed: true, disposition: 'inline' })
    expect(r2.calls).toHaveLength(0)
  })
  it('allows the course owner to view a private material inline', async () => {
    const mock = fixture('owner-a', { course_assets: [{ id: 'asset-a', course_id: 'course-a', kind: 'material', storage_provider: 'r2', created_by: 'owner-a', provider_object_key: 'courses/course-a/asset-a.pdf', content_type: 'application/pdf', size_bytes: 100, state: 'ready', download_allowed: false }] })
    const r2 = storage()
    await expect(createMaterialDownload(mock.client, 'owner-a', 'asset-a', r2.storage)).resolves.toMatchObject({ contentDisposition: 'inline' })
  })
  it('passes the private original filename to attachment signing', async () => {
    const mock = fixture('owner-a', { course_assets: [{ id: 'asset-a', course_id: 'course-a', kind: 'material', storage_provider: 'r2', created_by: 'owner-a', provider_object_key: 'courses/course-a/asset-a.pdf', content_type: 'application/pdf', size_bytes: 100, state: 'ready', download_allowed: true, original_file_name: 'ملف دراسي.pdf' }] })
    const r2 = storage()
    await expect(createMaterialDownload(mock.client, 'owner-a', 'asset-a', r2.storage)).resolves.toHaveProperty('url')
    expect(r2.calls[0]?.input).toMatchObject({ contentDisposition: 'attachment', fileName: 'ملف دراسي.pdf' })
  })
  it.each([
    ['other teacher', 'teacher-b', false],
    ['expired learner', 'learner-a', false],
    ['not enrolled learner', 'learner-b', false],
    ['operator', 'operator-a', true],
  ])('download permission: %s', async (_label, actor, allowed) => {
    const mock = fixture('owner-a')
    const r2 = storage()
    const result = await createMaterialDownload(mock.client, String(actor), 'asset-a', r2.storage).then(() => true, () => false)
    expect(result).toBe(allowed)
    expect(mock.queries.some((query) => query.table === 'enrollments')).toBe(false)
    if (allowed) expect(r2.calls[0]?.input.contentDisposition).toBe('attachment')
  })
  it('rejects unsupported types and invalid sizes before inserting or signing', async () => {
    const mock = fixture()
    const r2 = storage()
    await expect(createMaterialUpload(mock.client, 'owner-a', 'course-a', { fileName: 'bad.svg', contentType: 'image/svg+xml', sizeBytes: 10, downloadAllowed: false }, r2.storage)).rejects.toMatchObject({ code: 'unsupported_material_type' })
    await expect(createMaterialUpload(mock.client, 'owner-a', 'course-a', { fileName: 'large.pdf', contentType: 'application/pdf', sizeBytes: 50 * 1024 * 1024 + 1, downloadAllowed: false }, r2.storage)).rejects.toMatchObject({ code: 'material_too_large' })
    expect(r2.calls).toHaveLength(0)
    expect(mock.queries.filter((query) => query.table === 'course_assets' && query.op === 'insert')).toHaveLength(0)
  })
  it('denies an unapproved teacher and does not sign', async () => {
    const mock = fixture('owner-a', { teacher_approvals: [] })
    const r2 = storage()
    await expect(createMaterialUpload(mock.client, 'owner-a', 'course-a', { fileName: 'notes.pdf', contentType: 'application/pdf', sizeBytes: 10, downloadAllowed: false }, r2.storage)).rejects.toMatchObject({ code: 'teacher_not_approved' })
    expect(r2.calls).toHaveLength(0)
  })
  it('rejects upload when uploads_enabled is false', async () => {
    const mock = fixture('owner-a', { configuration: [{ key: 'uploads_enabled', value: false }, { key: 'max_material_bytes', value: 50 * 1024 * 1024 }] })
    const r2 = storage()
    await expect(createMaterialUpload(mock.client, 'owner-a', 'course-a', { fileName: 'notes.pdf', contentType: 'application/pdf', sizeBytes: 10, downloadAllowed: false }, r2.storage)).rejects.toMatchObject({ code: 'uploads_disabled' })
    expect(mock.queries.some((query) => query.table === 'course_assets' && query.op === 'insert')).toBe(false)
    expect(r2.calls).toHaveLength(0)
  })
  it('caps pending uploads per teacher using the configured value', async () => {
    const pending = Array.from({ length: 2 }, (_, index) => ({ id: `pending-${index}`, created_by: 'owner-a', kind: 'material', state: 'uploading' }))
    const mock = fixture('owner-a', { course_assets: pending, configuration: [{ key: 'uploads_enabled', value: true }, { key: 'max_pending_material_uploads_per_teacher', value: 2 }, { key: 'max_material_bytes', value: 50 * 1024 * 1024 }] })
    const r2 = storage()
    await expect(createMaterialUpload(mock.client, 'owner-a', 'course-a', { fileName: 'notes.pdf', contentType: 'application/pdf', sizeBytes: 10, downloadAllowed: false }, r2.storage)).rejects.toMatchObject({ code: 'pending_material_upload_limit' })
    expect(mock.queries).toContainEqual(expect.objectContaining({ table: 'course_assets', op: 'select', filters: [{ column: 'created_by', value: 'owner-a' }, { column: 'state', value: 'uploading' }] }))
    expect(r2.calls).toHaveLength(0)
  })
  it('uses a safe default of 20 pending material uploads when no limit is configured', async () => {
    const pending = Array.from({ length: 20 }, (_, index) => ({ id: `pending-${index}`, created_by: 'owner-a', kind: 'material', state: 'uploading' }))
    const mock = fixture('owner-a', { course_assets: pending, configuration: [{ key: 'uploads_enabled', value: true }, { key: 'max_material_bytes', value: 50 * 1024 * 1024 }] })
    await expect(createMaterialUpload(mock.client, 'owner-a', 'course-a', { fileName: 'notes.pdf', contentType: 'application/pdf', sizeBytes: 10, downloadAllowed: false }, storage().storage)).rejects.toMatchObject({ code: 'pending_material_upload_limit' })
  })
  it('marks the asset failed if URL signing fails after the row is created', async () => {
    const mock = fixture()
    const r2 = storage()
    const failingStorage: R2Storage = { ...r2.storage, async presignPut(input) { r2.calls.push({ operation: 'presignPut', input }); throw new Error('signing unavailable') } }
    await expect(createMaterialUpload(mock.client, 'owner-a', 'course-a', { fileName: 'notes.pdf', contentType: 'application/pdf', sizeBytes: 100, downloadAllowed: true }, failingStorage)).rejects.toMatchObject({ code: 'material_upload_signing_failed' })
    expect(mock.rows.course_assets.at(-1)?.state).toBe('failed')
    expect(r2.calls.map((call) => call.operation)).toEqual(['presignPut'])
  })
  it('deletes the object idempotently and records the asset state', async () => {
    const mock = fixture()
    const r2 = storage()
    await expect(createMaterialDelete(mock.client, 'owner-a', 'asset-a', r2.storage)).resolves.toMatchObject({ deleted: true })
    expect(r2.calls.map((call) => call.operation)).toEqual(['deleteObject'])
    expect(mock.queries).toContainEqual(expect.objectContaining({ table: 'course_assets', op: 'update', payload: expect.objectContaining({ state: 'deleted' }) }))
  })
  it('marks a material ready only after R2 confirms matching type and size', async () => {
    const mock = fixture()
    const r2 = storage()
    const uploaded = await createMaterialUpload(mock.client, 'owner-a', 'course-a', { fileName: 'notes.pdf', contentType: 'application/pdf', sizeBytes: 100, downloadAllowed: true }, r2.storage)
    await expect(completeMaterialUpload(mock.client, 'owner-a', uploaded.assetId, r2.storage)).resolves.toMatchObject({ state: 'ready' })
    expect(r2.calls.map((call) => call.operation)).toEqual(['presignPut', 'headObject'])
    expect(mock.rows.course_assets.find((row) => row.id === uploaded.assetId)?.state).toBe('ready')
  })
  it('keeps an interrupted upload resumable when the object is not present yet', async () => {
    const mock = fixture()
    const r2 = storage()
    const uploaded = await createMaterialUpload(mock.client, 'owner-a', 'course-a', { fileName: 'notes.pdf', contentType: 'application/pdf', sizeBytes: 100, downloadAllowed: true }, r2.storage)
    const missingObjectStorage: R2Storage = { ...r2.storage, async headObject(input) { r2.calls.push({ operation: 'headObject', input }); return null } }
    await expect(completeMaterialUpload(mock.client, 'owner-a', uploaded.assetId, missingObjectStorage)).rejects.toMatchObject({ code: 'uploaded_object_not_found' })
    expect(mock.rows.course_assets.find((row) => row.id === uploaded.assetId)?.state).toBe('uploading')
  })
  it('queues and removes an object whose confirmed size exceeds the configured cap', async () => {
    const mock = fixture()
    const r2 = storage()
    const uploaded = await createMaterialUpload(mock.client, 'owner-a', 'course-a', { fileName: 'notes.pdf', contentType: 'application/pdf', sizeBytes: 100, downloadAllowed: true }, r2.storage)
    const oversizedStorage: R2Storage = { ...r2.storage, async headObject(input) { r2.calls.push({ operation: 'headObject', input }); return { contentType: 'application/pdf', contentLength: 50 * 1024 * 1024 + 1 } } }
    await expect(completeMaterialUpload(mock.client, 'owner-a', uploaded.assetId, oversizedStorage)).rejects.toMatchObject({ code: 'material_too_large' })
    expect(r2.calls.map((call) => call.operation)).toEqual(['presignPut', 'headObject', 'deleteObject'])
    expect(mock.rows.course_assets.find((row) => row.id === uploaded.assetId)?.state).toBe('deleted')
  })
  it('keeps deletion retryable when R2 deletion fails', async () => {
    const mock = fixture()
    const r2 = storage()
    const failingStorage: R2Storage = { ...r2.storage, async deleteObject(input) { r2.calls.push({ operation: 'deleteObject', input }); throw new Error('provider unavailable') } }
    await expect(createMaterialDelete(mock.client, 'owner-a', 'asset-a', failingStorage)).rejects.toMatchObject({ code: 'material_delete_pending' })
    expect(mock.rows.course_assets.find((row) => row.id === 'asset-a')?.state).toBe('delete_pending')
    await expect(createMaterialDelete(mock.client, 'owner-a', 'asset-a', r2.storage)).resolves.toMatchObject({ deleted: true })
    expect(mock.rows.course_assets.find((row) => row.id === 'asset-a')?.state).toBe('deleted')
    expect(r2.calls.filter((call) => call.operation === 'deleteObject')).toHaveLength(2)
  })
  it('leaves concurrent repeated deletes in a completed, retry-safe state', async () => {
    const mock = fixture()
    const r2 = storage()
    const results = await Promise.all([
      createMaterialDelete(mock.client, 'owner-a', 'asset-a', r2.storage),
      createMaterialDelete(mock.client, 'owner-a', 'asset-a', r2.storage),
    ])
    expect(results).toEqual([{ deleted: true }, { deleted: true }])
    expect(mock.rows.course_assets.find((row) => row.id === 'asset-a')?.state).toBe('deleted')
    expect(r2.calls.every((call) => call.operation === 'deleteObject')).toBe(true)
  })
  it('cleans stale uploads and retries failed object deletion without touching fresh uploads', async () => {
    const stale = '2026-01-01T00:00:00.000Z'
    const fresh = '2026-01-01T01:30:00.000Z'
    const mock = fixture('owner-a', { course_assets: [
      { id: 'stale-a', course_id: 'course-a', kind: 'material', storage_provider: 'r2', provider_object_key: 'old-a.pdf', created_by: 'owner-a', state: 'uploading', created_at: stale },
      { id: 'stale-b', course_id: 'course-a', kind: 'material', storage_provider: 'r2', provider_object_key: 'old-b.pdf', created_by: 'owner-a', state: 'delete_pending', created_at: stale },
      { id: 'fresh', course_id: 'course-a', kind: 'material', storage_provider: 'r2', provider_object_key: 'fresh.pdf', created_by: 'owner-a', state: 'uploading', created_at: fresh },
    ] })
    const r2 = storage()
    const failingOnce: R2Storage = { ...r2.storage, async deleteObject(input) { r2.calls.push({ operation: 'deleteObject', input }); if (input.key === 'old-b.pdf') throw new Error('temporary provider failure') } }
    const first = await cleanupStaleMaterialUploads(mock.client, failingOnce, Date.parse('2026-01-01T02:00:00.000Z'))
    expect(first).toMatchObject({ deleted: 1, pending: 1 })
    expect(mock.rows.course_assets.find((row) => row.id === 'stale-a')?.state).toBe('deleted')
    expect(mock.rows.course_assets.find((row) => row.id === 'stale-b')?.state).toBe('delete_pending')
    expect(mock.rows.course_assets.find((row) => row.id === 'fresh')?.state).toBe('uploading')
    const second = await cleanupStaleMaterialUploads(mock.client, r2.storage, Date.parse('2026-01-01T02:00:00.000Z'))
    expect(second).toMatchObject({ deleted: 1, pending: 0 })
    expect(mock.rows.course_assets.find((row) => row.id === 'stale-b')?.state).toBe('deleted')
  })
})
