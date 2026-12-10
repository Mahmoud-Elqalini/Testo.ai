import { describe, expect, it } from 'vitest'
import { createRecordingSupabaseMock } from './008-mock-supabase'
import { listOperators, canActAsOperator, recordPayoutApproval, recordDebtWriteOffApproval, checkBackupOperatorReady } from '../../../src/lib/services/operator-service'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

const operators = [
  { user_id: 'operator-primary', granted_at: '2026-12-01T00:00:00Z' },
  { user_id: 'operator-backup', granted_at: '2026-12-02T00:00:00Z' },
]

async function captureFailure(operation: () => unknown): Promise<unknown> {
  try {
    await operation()
  } catch (error) {
    return error
  }
  return undefined
}

describe('operator service operations (T090)', () => {
  it('lists operator capability rows from the database', async () => {
    const mock = createRecordingSupabaseMock({ operator_capabilities: operators })
    await expect(listOperators(mock.client)).resolves.toEqual([{ userId: 'operator-primary' }, { userId: 'operator-backup' }])
    expect(mock.queries).toContainEqual({ table: 'operator_capabilities', op: 'select', filters: [] })
  })
  it('authenticates a backup operator from the session capability row and permits the operator to act', async () => {
    const mock = createRecordingSupabaseMock({ operator_capabilities: operators, payouts: [{ id: 'payout-a', teacher_user_id: 'teacher-a', created_by: 'operator-primary', approved_by: null }] })
    await expect(canActAsOperator(mock.client, 'operator-backup')).resolves.toBe(true)
    expect(mock.queries).toContainEqual({ table: 'operator_capabilities', op: 'select', filters: [{ column: 'user_id', value: 'operator-backup' }] })
    await expect(recordPayoutApproval(mock.client, 'operator-backup', 'payout-a')).resolves.toBeUndefined()
    expect(mock.queries).toContainEqual(expect.objectContaining({ table: 'payouts', op: 'update', filters: [{ column: 'id', value: 'payout-a' }], payload: { approved_by: 'operator-backup' } }))
  })
  it('denies an account with no operator capability row', async () => {
    const mock = createRecordingSupabaseMock({ operator_capabilities: [] })
    await expect(canActAsOperator(mock.client, 'ordinary-user')).resolves.toBe(false)
    expect(mock.queries).toContainEqual({ table: 'operator_capabilities', op: 'select', filters: [{ column: 'user_id', value: 'ordinary-user' }] })
  })
  it('records write-off checker from the session on the ledger journal row', async () => {
    const mock = createRecordingSupabaseMock({ operator_capabilities: operators, ledger_journals: [{ id: 'writeoff-a', entry_type: 'teacher_debit_write_off', teacher_user_id: 'teacher-a', created_by: 'operator-primary', approved_by: null }] })
    await expect(recordDebtWriteOffApproval(mock.client, 'operator-backup', 'writeoff-a')).resolves.toBeUndefined()
    expect(mock.queries).toContainEqual(expect.objectContaining({ table: 'ledger_journals', op: 'update', filters: [{ column: 'id', value: 'writeoff-a' }], payload: { approved_by: 'operator-backup' } }))
  })
  it('records exactly one payout checker update for an independent operator', async () => {
    const mock = createRecordingSupabaseMock({ operator_capabilities: operators, payouts: [{ id: 'payout-independent', teacher_user_id: 'teacher-a', created_by: 'operator-primary', approved_by: null }] })
    await expect(recordPayoutApproval(mock.client, 'operator-backup', 'payout-independent')).resolves.toBeUndefined()
    expect(mock.queries.filter((query) => query.table === 'payouts' && query.op === 'update')).toHaveLength(1)
    expect(mock.queries).toContainEqual(expect.objectContaining({ table: 'payouts', op: 'update', filters: [{ column: 'id', value: 'payout-independent' }], payload: { approved_by: 'operator-backup' } }))
  })
  it('records exactly one write-off checker update for an independent operator', async () => {
    const mock = createRecordingSupabaseMock({ operator_capabilities: operators, ledger_journals: [{ id: 'writeoff-independent', entry_type: 'teacher_debit_write_off', teacher_user_id: 'teacher-a', created_by: 'operator-primary', approved_by: null }] })
    await expect(recordDebtWriteOffApproval(mock.client, 'operator-backup', 'writeoff-independent')).resolves.toBeUndefined()
    expect(mock.queries.filter((query) => query.table === 'ledger_journals' && query.op === 'update')).toHaveLength(1)
    expect(mock.queries).toContainEqual(expect.objectContaining({ table: 'ledger_journals', op: 'update', filters: [{ column: 'id', value: 'writeoff-independent' }], payload: { approved_by: 'operator-backup' } }))
  })
  it('checks backup readiness when a non-primary operator has a tested-action row', async () => {
    const mock = createRecordingSupabaseMock({ operator_capabilities: operators, audit_log: [{ actor_user_id: 'operator-backup', action: 'backup_operator_tested' }] })
    await expect(checkBackupOperatorReady(mock.client)).resolves.toBe(true)
    expect(mock.queries).toContainEqual({ table: 'operator_capabilities', op: 'select', filters: [] })
    expect(mock.queries).toContainEqual(expect.objectContaining({ table: 'audit_log', op: 'select', filters: expect.arrayContaining([{ column: 'action', value: 'backup_operator_tested' }]) }))
  })
  it('reports backup not ready when no tested-action row exists', async () => {
    const mock = createRecordingSupabaseMock({ operator_capabilities: operators, audit_log: [] })
    await expect(checkBackupOperatorReady(mock.client)).resolves.toBe(false)
    expect(mock.queries).toContainEqual(expect.objectContaining({ table: 'audit_log', op: 'select', filters: expect.arrayContaining([{ column: 'action', value: 'backup_operator_tested' }]) }))
  })
  it.each([
    ['the creator', 'operator-primary', 'operator-primary', 'teacher-a', 'maker_checker_violation'],
    ['a user without operator capability', 'ordinary-user', 'operator-primary', 'teacher-a', 'not_operator'],
    ['the payee teacher', 'teacher-a', 'operator-primary', 'teacher-a', 'maker_checker_violation'],
  ])('rejects payout approval when the session user is %s and records no payout update', async (_description, sessionUserId, createdBy, teacherUserId, code) => {
    const mock = createRecordingSupabaseMock({
      operator_capabilities: sessionUserId === 'ordinary-user' ? [] : sessionUserId === 'teacher-a' ? [...operators, { user_id: 'teacher-a', granted_at: '2026-12-03T00:00:00Z' }] : operators,
      payouts: [{ id: 'payout-review', created_by: createdBy, teacher_user_id: teacherUserId, approved_by: null }],
    })
    const failure = await captureFailure(() => recordPayoutApproval(mock.client, sessionUserId, 'payout-review'))
    expect.soft(failure).toMatchObject({ code })
    expect(mock.queries.some((query) => query.table === 'payouts' && query.op === 'update')).toBe(false)
  })
  it.each([
    ['the creator', 'operator-primary', 'operator-primary', 'teacher-a', 'maker_checker_violation'],
    ['a user without operator capability', 'ordinary-user', 'operator-primary', 'teacher-a', 'not_operator'],
    ['the affected teacher', 'teacher-a', 'operator-primary', 'teacher-a', 'maker_checker_violation'],
  ])('rejects write-off approval when the session user is %s and records no journal update', async (_description, sessionUserId, createdBy, teacherUserId, code) => {
    const mock = createRecordingSupabaseMock({
      operator_capabilities: sessionUserId === 'ordinary-user' ? [] : sessionUserId === 'teacher-a' ? [...operators, { user_id: 'teacher-a', granted_at: '2026-12-03T00:00:00Z' }] : operators,
      ledger_journals: [{ id: 'writeoff-review', entry_type: 'teacher_debit_write_off', created_by: createdBy, teacher_user_id: teacherUserId, approved_by: null }],
    })
    const failure = await captureFailure(() => recordDebtWriteOffApproval(mock.client, sessionUserId, 'writeoff-review'))
    expect.soft(failure).toMatchObject({ code })
    expect(mock.queries.some((query) => query.table === 'ledger_journals' && query.op === 'update')).toBe(false)
  })
  // Guard test: passing this only proves source contains no application writer; it is not red evidence.
  it('fails if application code writes operator_capabilities', async () => {
    const files: string[] = []
    const walk = async (dir: string): Promise<void> => { for (const entry of await readdir(dir, { withFileTypes: true })) { const path = join(dir, entry.name); if (entry.isDirectory()) await walk(path); else files.push(path) } }
    await walk('src')
    const offenders: string[] = []
    for (const file of files) {
      const source = await readFile(file, 'utf8')
      if (/operator_capabilities[\s\S]{0,160}\.(?:insert|update)\s*\(|\.(?:insert|update)\s*\([\s\S]{0,160}operator_capabilities/i.test(source)) offenders.push(file)
    }
    expect(offenders).toEqual([])
  }, 30_000)
})
