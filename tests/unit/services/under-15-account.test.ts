import { describe, expect, it } from 'vitest'
import { readFile } from 'node:fs/promises'
import { createUnder15Account, authenticateChildAlias, resolveWatermarkIdentity } from '../../../src/lib/services/under-15-account-service'
import { decideGuardianAlias, decideChildAccountActivation } from '../../../src/lib/courses/policy/under-15-account'
import { asMockSupabaseClient } from './008-mock-supabase'

const fixture = () => asMockSupabaseClient({ from: (table: string) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: table === 'profiles' ? { id: 'guardian-a', email: 'guardian@example.test', date_of_birth: '1980-01-01' } : { guardian_user_id: 'guardian-a', verified_at: '2026-12-01T00:00:00Z' }, error: null }) }) }), insert: () => ({ select: () => ({ single: async () => ({ data: { id: 'child-a', status: 'pending_verification' }, error: null }) }) }) }) })
describe('under-15 account, alias verification, and watermark (T077)', () => {
  it('accepts a unique guardian plus-address at the guardian email domain', () => { expect(decideGuardianAlias({ primaryEmail: 'guardian@example.test', loginAlias: 'guardian+child@example.test', aliasIsUnique: true })).toMatchObject({ valid: true }) })
  it('requires alias shape, same domain, and Auth uniqueness', () => {
    expect(decideGuardianAlias({ primaryEmail: 'guardian@example.test', loginAlias: 'child@example.test', aliasIsUnique: true })).toMatchObject({ valid: false })
    expect(decideGuardianAlias({ primaryEmail: 'guardian@example.test', loginAlias: 'guardian+child@other.test', aliasIsUnique: true })).toMatchObject({ valid: false })
    expect(decideGuardianAlias({ primaryEmail: 'guardian@example.test', loginAlias: 'guardian+child@example.test', aliasIsUnique: false })).toMatchObject({ valid: false })
  })
  it('activates only after the guardian verification row; unverified accounts get localized guidance', () => {
    const english = decideChildAccountActivation({ guardianEmailVerified: false, locale: 'en' })
    const arabic = decideChildAccountActivation({ guardianEmailVerified: false, locale: 'ar' })
    expect(english).toMatchObject({ status: 'pending_verification' })
    expect(english.guidance).toMatch(/alias|inbox|email/i)
    expect(arabic).toMatchObject({ status: 'pending_verification' })
    expect(arabic.guidance).toMatch(/البريد|صندوق|العنوان/)
    expect(decideChildAccountActivation({ guardianEmailVerified: true, locale: 'en' })).toMatchObject({ status: 'active' })
  })
  it('loads guardian, alias uniqueness, and verification from database rows', async () => { await expect(createUnder15Account(fixture(), 'guardian-a', { childAlias: 'guardian+child@example.test', locale: 'en' })).resolves.toMatchObject({ status: 'pending_verification' }) })
  it('authenticates by the alias and resolves watermark to guardian primary email', async () => {
    await expect(authenticateChildAlias(fixture(), 'child-a', 'guardian+child@example.test')).resolves.toMatchObject({ authenticated: true })
    await expect(resolveWatermarkIdentity(fixture(), 'child-a')).resolves.toBe('guardian@example.test')
  })
  it('does not attempt provider-support detection', async () => { expect(await readFile('src/lib/services/under-15-account-service.ts', 'utf8')).not.toMatch(/provider.*support|supports.*alias/i) })
})
