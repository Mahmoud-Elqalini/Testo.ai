import type { SupabaseClient } from '@supabase/supabase-js'
export function createCourseDraft(_client: SupabaseClient, _sessionUserId: string, _input: { title: string; linkedGroupId?: string | null }): Promise<{ id: string; status: string }> { throw new Error('not implemented') }
export function updateCourseDraft(_client: SupabaseClient, _sessionUserId: string, _courseId: string, _title: string): Promise<{ title: string }> { throw new Error('not implemented') }
export function addCourseLesson(_client: SupabaseClient, _sessionUserId: string, _courseId: string, _title: string): Promise<{ id: string }> { throw new Error('not implemented') }
export function publishCourse(_client: SupabaseClient, _sessionUserId: string, _courseId: string): Promise<{ status: string }> { throw new Error('not implemented') }
export function deleteCourse(_client: SupabaseClient, _sessionUserId: string, _courseId: string): Promise<{ deletedAt: string }> { throw new Error('not implemented') }
export function countFreeCourses(_client: SupabaseClient, _sessionUserId: string): Promise<number> { throw new Error('not implemented') }
