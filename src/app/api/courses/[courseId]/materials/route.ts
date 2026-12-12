import { CourseMaterialError, createMaterialUpload } from '@/lib/services/course-material-storage-service'
import { getCourseMaterialSession } from '@/lib/services/course-material-route-auth.server'

export async function POST(request: Request, context: { params: Promise<{ courseId: string }> }) {
  const session = await getCourseMaterialSession()
  if (!session) return Response.json({ error: 'unauthenticated' }, { status: 401, headers: { 'cache-control': 'no-store' } })
  let body: unknown
  try { body = await request.json() } catch {
    return Response.json({ error: 'invalid_request' }, { status: 400, headers: { 'cache-control': 'no-store' } })
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return Response.json({ error: 'invalid_request' }, { status: 400, headers: { 'cache-control': 'no-store' } })
  const input = body as Record<string, unknown>
  if (typeof input.fileName !== 'string' || typeof input.contentType !== 'string' || typeof input.sizeBytes !== 'number' || !Number.isSafeInteger(input.sizeBytes) || typeof input.downloadAllowed !== 'boolean') {
    return Response.json({ error: 'invalid_request' }, { status: 400, headers: { 'cache-control': 'no-store' } })
  }
  try {
    const { courseId } = await context.params
    const result = await createMaterialUpload(session.client, session.sessionUserId, courseId, {
      fileName: input.fileName,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
      downloadAllowed: input.downloadAllowed,
    })
    return Response.json(result, { headers: { 'cache-control': 'no-store' } })
  } catch (error) {
    const status = error instanceof CourseMaterialError
      ? error.code === 'uploads_disabled' ? 503
        : error.code === 'pending_material_upload_limit' ? 429
          : ['not_course_owner', 'teacher_not_approved', 'material_upload_not_allowed'].includes(error.code) || error.code.endsWith('_denied') ? 403 : 400
      : 500
    return Response.json({ error: error instanceof CourseMaterialError ? error.code : 'material_upload_failed' }, { status, headers: { 'cache-control': 'no-store' } })
  }
}
