import type { SupabaseClient } from '@supabase/supabase-js'

export function listOperators(_client: SupabaseClient): Promise<Array<{ userId: string }>> { throw new Error('not implemented') }
export function canActAsOperator(_client: SupabaseClient, _sessionUserId: string): Promise<boolean> { throw new Error('not implemented') }
export function recordPayoutApproval(_client: SupabaseClient, _sessionUserId: string, _payoutId: string): Promise<void> { throw new Error('not implemented') }
export function recordDebtWriteOffApproval(_client: SupabaseClient, _sessionUserId: string, _writeOffId: string): Promise<void> { throw new Error('not implemented') }
export function checkBackupOperatorReady(_client: SupabaseClient): Promise<boolean> { throw new Error('not implemented') }
