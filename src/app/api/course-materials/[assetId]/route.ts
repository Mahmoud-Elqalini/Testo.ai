import { CourseMaterialError, createMaterialDelete, createMaterialDownload } from '@/lib/services/course-material-storage-service'
import { getCourseMaterialSession } from '@/lib/services/course-material-route-auth.server'

function errorResponse(error: unknown, fallback: string) {
  const known = error instanceof CourseMaterialError
  const status = known
    ? ['not_course_owner', 'teacher_not_approved', 'material_upload_not_allowed'].includes(error.code) || error.code.includes('denied') ? 403 : error.code === 'material_not_found' ? 404 : 400
    : 500
  return Response.json({ error: known ? error.code : fallback }, { status, headers: { 'cache-control': 'no-store' } })
}

export async function GET(_request: Request, context: { params: Promise<{ assetId: string }> }) {
  const session = await getCourseMaterialSession()
  if (!session) return Response.json({ error: 'unauthenticated' }, { status: 401, headers: { 'cache-control': 'no-store' } })
  try {
    const { assetId } = await context.params
    return Response.json(await createMaterialDownload(session.client, session.sessionUserId, assetId), { headers: { 'cache-control': 'no-store' } })
  } catch (error) { return errorResponse(error, 'material_access_failed') }
}

export async function DELETE(_request: Request, context: { params: Promise<{ assetId: string }> }) {
  const session = await getCourseMaterialSession()
  if (!session) return Response.json({ error: 'unauthenticated' }, { status: 401, headers: { 'cache-control': 'no-store' } })
  try {
    const { assetId } = await context.params
    return Response.json(await createMaterialDelete(session.client, session.sessionUserId, assetId), { headers: { 'cache-control': 'no-store' } })
  } catch (error) { return errorResponse(error, 'material_delete_failed') }
}
