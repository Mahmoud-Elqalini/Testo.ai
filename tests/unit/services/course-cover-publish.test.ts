import { describe, expect, it } from 'vitest'
import { publishCourseCover, getPublicCourseCover, unpublishCourseCover, takeDownCourseCover } from '../../../src/lib/services/course-cover-service'
import { decidePublicCover } from '../../../src/lib/courses/policy/course-cover'
import { createRecordingSupabaseMock } from './008-mock-supabase'

const fixture = (owner = 'owner-a') => createRecordingSupabaseMock({ courses: [{ id: 'course-a', owner_id: owner, status: 'draft', cover_asset_id: 'private-original', public_cover_asset_id: null }] })
describe('published course cover privacy (T070)', () => {
  it('exposes a sanitized derivative only for published courses', () => {
    expect(decidePublicCover({ status: 'draft', derivativeAssetId: 'sanitized-a' })).toBeNull()
    expect(decidePublicCover({ status: 'published', derivativeAssetId: 'sanitized-a' })).toMatchObject({ assetId: 'sanitized-a' })
  })
  it('loads cover rows and generates the derivative at publication', async () => {
    const mock = fixture()
    await expect(publishCourseCover(mock.client, 'owner-a', 'course-a')).resolves.toMatchObject({ status: 'published', publicCoverAssetId: expect.not.stringMatching('private-original') })
    expect(mock.queries).toContainEqual({ table: 'courses', op: 'select', filters: [{ column: 'id', value: 'course-a' }] })
    expect(mock.queries).toContainEqual(expect.objectContaining({ table: 'courses', op: 'update', filters: [{ column: 'id', value: 'course-a' }], payload: expect.objectContaining({ status: 'published', public_cover_asset_id: expect.any(String) }) }))
    await expect(getPublicCourseCover(mock.client, 'course-a')).resolves.not.toHaveProperty('originalAssetId')
    expect(mock.queries.filter((query) => query.table === 'courses' && query.op === 'select')).toContainEqual({ table: 'courses', op: 'select', filters: [{ column: 'id', value: 'course-a' }] })
  })
  it('rejects publication when the course is not owned by the session user', async () => {
    const mock = fixture('teacher-b')
    await expect(publishCourseCover(mock.client, 'owner-a', 'course-a')).rejects.toMatchObject({ code: 'not_course_owner' })
    expect(mock.queries).toContainEqual({ table: 'courses', op: 'select', filters: [{ column: 'id', value: 'course-a' }] })
  })
  it('removes public projection on unpublish and takedown', async () => {
    const unpublishMock = fixture()
    await expect(unpublishCourseCover(unpublishMock.client, 'owner-a', 'course-a')).resolves.toBeUndefined()
    expect(unpublishMock.queries).toContainEqual(expect.objectContaining({ table: 'courses', op: 'update', filters: [{ column: 'id', value: 'course-a' }], payload: expect.objectContaining({ status: 'unpublished', public_cover_asset_id: null }) }))
    const takedownMock = fixture()
    await expect(takeDownCourseCover(takedownMock.client, 'operator-a', 'course-a')).resolves.toBeUndefined()
    expect(takedownMock.queries).toContainEqual(expect.objectContaining({ table: 'courses', op: 'update', filters: [{ column: 'id', value: 'course-a' }], payload: expect.objectContaining({ status: 'taken_down', public_cover_asset_id: null }) }))
  })
})
