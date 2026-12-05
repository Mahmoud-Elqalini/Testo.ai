import type { SupabaseClient } from '@supabase/supabase-js'
export function createMaterialUpload(_client: SupabaseClient, _sessionUserId: string, _courseId: string, _input: { fileName: string; contentType: string; sizeBytes: number; downloadAllowed: boolean }): Promise<{ uploadUrl: string; method: 'PUT'; storageProvider: 'r2'; downloadAllowed: boolean }> { throw new Error('not implemented') }
export function createMaterialDownload(_client: SupabaseClient, _sessionUserId: string, _assetId: string): Promise<{ url: string }> { throw new Error('not implemented') }
