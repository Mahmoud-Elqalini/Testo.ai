import type { SupabaseClient } from '@supabase/supabase-js'
export function createUnder15Account(_client: SupabaseClient, _guardianSessionUserId: string, _input: { childAlias: string; locale: 'en' | 'ar' }): Promise<{ status: 'pending_verification' | 'active' }> { throw new Error('not implemented') }
export function authenticateChildAlias(_client: SupabaseClient, _sessionUserId: string, _loginAlias: string): Promise<{ authenticated: boolean; guidance: string | null }> { throw new Error('not implemented') }
export function resolveWatermarkIdentity(_client: SupabaseClient, _childUserId: string): Promise<string> { throw new Error('not implemented') }
