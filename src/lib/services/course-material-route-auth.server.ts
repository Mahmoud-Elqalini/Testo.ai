import 'server-only'
import { createClient } from '../supabase/server'

export async function getCourseMaterialSession() {
  const client = await createClient()
  const { data: { user }, error } = await client.auth.getUser()
  if (error || !user) return null
  return { client, sessionUserId: user.id }
}
