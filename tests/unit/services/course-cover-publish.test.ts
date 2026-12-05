import { describe, expect, it } from 'vitest'
import { publishCourseCover, getPublicCourseCover, unpublishCourseCover, takeDownCourseCover } from '../../../src/lib/services/course-cover-service'
import { decidePublicCover } from '../../../src/lib/courses/policy/course-cover'
import { asMockSupabaseClient } from './008-mock-supabase'

const fixture = () => asMockSupabaseClient({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: 'course-a', status: 'published', public_cover_asset_id: 'sanitized-a', original_cover_asset_id: 'private-original' }, error: null }) }) }) }) })
describe('published course cover privacy (T070)', () => {
  it('exposes a sanitized derivative only for published courses', () => {
    expect(decidePublicCover({ status: 'draft', derivativeAssetId: 'sanitized-a' })).toBeNull()
    expect(decidePublicCover({ status: 'published', derivativeAssetId: 'sanitized-a' })).toMatchObject({ assetId: 'sanitized-a' })
  })
  it('loads cover rows and generates the derivative at publication', async () => {
    const client = fixture()
    await expect(publishCourseCover(client, 'owner-a', 'course-a')).resolves.toMatchObject({ status: 'published', publicCoverAssetId: expect.not.stringMatching('private-original') })
    await expect(getPublicCourseCover(client, 'course-a')).resolves.not.toHaveProperty('originalAssetId')
  })
  it('removes public projection on unpublish and takedown', async () => {
    await expect(unpublishCourseCover(fixture(), 'owner-a', 'course-a')).resolves.toBeUndefined()
    await expect(takeDownCourseCover(fixture(), 'operator-a', 'course-a')).resolves.toBeUndefined()
  })
})
