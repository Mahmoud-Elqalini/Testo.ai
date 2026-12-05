import type { SupabaseClient } from '@supabase/supabase-js'
export function getPrivateProfileProjection(_client: SupabaseClient, _sessionUserId: string): Promise<Record<string, unknown>> { throw new Error('not implemented') }
export function canPublishCourse(_client: SupabaseClient, _sessionUserId: string, _courseId: string): Promise<boolean> { throw new Error('not implemented') }
export function acceptTeacherTerms(_client: SupabaseClient, _sessionUserId: string, _termsVersion: string): Promise<{ termsVersion: string; acceptedAt: string }> { throw new Error('not implemented') }
export function canReviewApplication(_client: SupabaseClient, _sessionUserId: string, _applicationId: string): Promise<boolean> { throw new Error('not implemented') }
export function submitTeacherApplication(_client: SupabaseClient, _sessionUserId: string): Promise<{ status: string; reviewPath: string }> { throw new Error('not implemented') }
