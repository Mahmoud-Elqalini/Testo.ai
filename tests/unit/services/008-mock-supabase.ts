import type { SupabaseClient } from '@supabase/supabase-js'

/** Casts a per-test fluent-query fixture to the service boundary type. */
export function asMockSupabaseClient(value: unknown): SupabaseClient {
  return value as SupabaseClient
}
