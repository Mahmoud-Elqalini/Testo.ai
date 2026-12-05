import type { SupabaseClient } from '@supabase/supabase-js'
export function publishCourseCover(_client: SupabaseClient, _sessionUserId: string, _courseId: string): Promise<{ status: string; publicCoverAssetId: string }> { throw new Error('not implemented') }
export function getPublicCourseCover(_client: SupabaseClient, _courseId: string): Promise<{ assetId: string; url: string } | null> { throw new Error('not implemented') }
export function unpublishCourseCover(_client: SupabaseClient, _sessionUserId: string, _courseId: string): Promise<void> { throw new Error('not implemented') }
export function takeDownCourseCover(_client: SupabaseClient, _sessionUserId: string, _courseId: string): Promise<void> { throw new Error('not implemented') }
