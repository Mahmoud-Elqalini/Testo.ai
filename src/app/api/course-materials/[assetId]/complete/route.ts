import { CourseMaterialError, completeMaterialUpload } from '@/lib/services/course-material-storage-service'
import { getCourseMaterialSession } from '@/lib/services/course-material-route-auth.server'

export async function POST(_request: Request, context: { params: Promise<{ assetId: string }> }) {
  const session = await getCourseMaterialSession()
  if (!session) return Response.json({ error: 'unauthenticated' }, { status: 401, headers: { 'cache-control': 'no-store' } })
  try {
    const { assetId } = await context.params
    return Response.json(await completeMaterialUpload(session.client, session.sessionUserId, assetId), { headers: { 'cache-control': 'no-store' } })
  } catch (error) {
    const status = error instanceof CourseMaterialError
      ? ['not_course_owner', 'teacher_not_approved', 'material_upload_not_allowed'].includes(error.code) || error.code.includes('denied') ? 403 : error.code === 'material_not_found' ? 404 : 400
      : 500
    return Response.json({ error: error instanceof CourseMaterialError ? error.code : 'material_finalize_failed' }, { status, headers: { 'cache-control': 'no-store' } })
  }
}
