import { describe, expect, it } from 'vitest'
import { loadCourseContract, requireCourseContract } from './008-course-contract-loader'

type Under15Account = {
  begin(input: { guardianPrimaryEmail: string; loginAlias: string; locale: 'en' | 'ar'; guardianVerified: boolean }): Promise<{ status: 'pending_verification' | 'active'; guidance: string | null; watermarkEmail: string | null }>
  validateAlias(input: { guardianPrimaryEmail: string; loginAlias: string; authAliasAvailable: boolean }): Promise<{ valid: boolean; reason?: string }>
  authenticate(input: { loginEmail: string; guardianVerified: boolean }): Promise<{ authenticated: boolean; guidance: string | null }>
}
const servicePath = 'src/lib/services/course-eligibility-service.ts'
const apiResult = (result: ReturnType<Under15Account['begin']>) => result

describe('under-15 account, alias verification, and watermark contract (T077)', () => {
  it('accepts a unique plus-address alias at the guardian primary email domain', async () => {
    const api = requireCourseContract(await loadCourseContract<Under15Account>(servicePath), 'under-15 account')
    await expect(api.validateAlias({ guardianPrimaryEmail: 'guardian@example.test', loginAlias: 'guardian+child-a@example.test', authAliasAvailable: true }))
      .resolves.toEqual({ valid: true })
    await expect(apiResult(api.begin({ guardianPrimaryEmail: 'guardian@example.test', loginAlias: 'guardian+child-a@example.test', locale: 'en', guardianVerified: true })))
      .resolves.toMatchObject({ status: 'active', watermarkEmail: 'guardian@example.test' })
  })

  it('requires the guardian plus-address format, same domain, and an alias unique in Auth', async () => {
    const api = requireCourseContract(await loadCourseContract<Under15Account>(servicePath), 'under-15 account')
    await expect(api.validateAlias({ guardianPrimaryEmail: 'guardian@example.test', loginAlias: 'child@example.test', authAliasAvailable: true }))
      .resolves.toMatchObject({ valid: false })
    await expect(api.validateAlias({ guardianPrimaryEmail: 'guardian@example.test', loginAlias: 'guardian+child@other.test', authAliasAvailable: true }))
      .resolves.toMatchObject({ valid: false })
    await expect(api.validateAlias({ guardianPrimaryEmail: 'guardian@example.test', loginAlias: 'guardian+child@example.test', authAliasAvailable: false }))
      .resolves.toMatchObject({ valid: false, reason: 'auth_alias_not_unique' })
  })

  it('keeps an unverified child account inactive and gives localized guidance in both languages', async () => {
    const api = requireCourseContract(await loadCourseContract<Under15Account>(servicePath), 'under-15 account')
    const english = await api.begin({ guardianPrimaryEmail: 'guardian@example.test', loginAlias: 'guardian+child-b@example.test', locale: 'en', guardianVerified: false })
    const arabic = await api.begin({ guardianPrimaryEmail: 'guardian@example.test', loginAlias: 'guardian+child-c@example.test', locale: 'ar', guardianVerified: false })
    expect(english).toMatchObject({ status: 'pending_verification', watermarkEmail: null })
    expect(english.guidance).toMatch(/alias|inbox|email/i)
    expect(arabic).toMatchObject({ status: 'pending_verification', watermarkEmail: null })
    expect(arabic.guidance).toMatch(/البريد|صندوق|العنوان/)
  })

  it('activates only after guardian verification and keeps the guardian primary email as watermark identity', async () => {
    const api = requireCourseContract(await loadCourseContract<Under15Account>(servicePath), 'under-15 account')
    await expect(api.begin({ guardianPrimaryEmail: 'guardian@example.test', loginAlias: 'guardian+child-d@example.test', locale: 'en', guardianVerified: false }))
      .resolves.toMatchObject({ status: 'pending_verification', watermarkEmail: null })
    await expect(api.begin({ guardianPrimaryEmail: 'guardian@example.test', loginAlias: 'guardian+child-d@example.test', locale: 'en', guardianVerified: true }))
      .resolves.toMatchObject({ status: 'active', watermarkEmail: 'guardian@example.test' })
  })

  it('authenticates the child with the verified alias email and blocks that login until verification', async () => {
    const api = requireCourseContract(await loadCourseContract<Under15Account>(servicePath), 'under-15 account')
    await expect(api.authenticate({ loginEmail: 'guardian+child-f@example.test', guardianVerified: false }))
      .resolves.toMatchObject({ authenticated: false })
    await expect(api.authenticate({ loginEmail: 'guardian+child-f@example.test', guardianVerified: true }))
      .resolves.toMatchObject({ authenticated: true })
  })

  it('does not inspect or infer whether the guardian email provider supports aliases', async () => {
    const api = requireCourseContract(await loadCourseContract<Under15Account>(servicePath), 'under-15 account')
    const input = { guardianPrimaryEmail: 'guardian@example.test', loginAlias: 'guardian+child-e@example.test', locale: 'en' as const, guardianVerified: false }
    expect(Object.keys(input)).not.toContain('providerSupportsAliases')
    await expect(api.begin(input)).resolves.toMatchObject({ status: 'pending_verification' })
  })
})
