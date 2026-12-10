import { describe, expect, it } from 'vitest'
import { readFile } from 'node:fs/promises'
import { createUnder15Account, authenticateChildAlias, resolveWatermarkIdentity } from '../../../src/lib/services/under-15-account-service'
import { decideGuardianAlias, decideChildAccountActivation } from '../../../src/lib/courses/policy/under-15-account'
import { createRecordingSupabaseMock } from './008-mock-supabase'

const fixture = (guardianPresent = true) => createRecordingSupabaseMock({
  profiles: guardianPresent ? [{ id: 'guardian-a', email: 'guardian@example.test', date_of_birth: '1980-01-01' }, { id: 'child-a', email: 'guardian+child@example.test' }] : [{ id: 'child-a', email: 'guardian+child@example.test' }],
  guardian_learner_links: [{ id: 'link-a', guardian_user_id: 'guardian-a', learner_user_id: 'child-a', status: 'active' }],
  consent_records: [],
})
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
  it('loads guardian identity by the guardian session id and writes relationship and consent rows', async () => {
    const mock = fixture()
    await expect(createUnder15Account(mock.client, 'guardian-a', { childAlias: 'guardian+child@example.test', locale: 'en' })).resolves.toMatchObject({ status: 'pending_verification' })
    expect(mock.queries).toContainEqual({ table: 'profiles', op: 'select', filters: [{ column: 'id', value: 'guardian-a' }] })
    expect(mock.queries).toContainEqual(expect.objectContaining({ table: 'guardian_learner_links', op: 'insert', payload: expect.objectContaining({ guardian_user_id: 'guardian-a', learner_user_id: expect.any(String) }) }))
    expect(mock.queries).toContainEqual(expect.objectContaining({ table: 'consent_records', op: 'insert', payload: expect.objectContaining({ guardian_user_id: 'guardian-a', consent_actor_user_id: 'guardian-a' }) }))
  })
  it('rejects account creation if the guardian session has no profile row', async () => {
    const mock = fixture(false)
    await expect(createUnder15Account(mock.client, 'missing-guardian', { childAlias: 'guardian+child@example.test', locale: 'en' })).rejects.toMatchObject({ code: 'guardian_not_found' })
    expect(mock.queries).toContainEqual({ table: 'profiles', op: 'select', filters: [{ column: 'id', value: 'missing-guardian' }] })
  })
  it('authenticates by the alias and resolves watermark to guardian primary email', async () => {
    const mock = fixture()
    await expect(authenticateChildAlias(mock.client, 'child-a', 'guardian+child@example.test')).resolves.toMatchObject({ authenticated: true })
    expect(mock.queries).toContainEqual({ table: 'profiles', op: 'select', filters: [{ column: 'id', value: 'child-a' }] })
    await expect(resolveWatermarkIdentity(mock.client, 'child-a')).resolves.toBe('guardian@example.test')
    expect(mock.queries).toContainEqual({ table: 'guardian_learner_links', op: 'select', filters: [{ column: 'learner_user_id', value: 'child-a' }, { column: 'status', value: 'active' }] })
    expect(mock.queries).toContainEqual({ table: 'profiles', op: 'select', filters: [{ column: 'id', value: 'guardian-a' }] })
  })
  // Guard test: this is not red evidence; provider alias support is never detected by application code.
  it('does not attempt provider-support detection', async () => { expect(await readFile('src/lib/services/under-15-account-service.ts', 'utf8')).not.toMatch(/provider.*support|supports.*alias/i) })
})
