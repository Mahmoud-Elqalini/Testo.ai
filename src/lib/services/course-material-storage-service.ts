import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { decideMaterialDownload, decideMaterialUpload } from '../courses/policy/course-material-storage'
import { createR2Storage, type R2Storage, R2_URL_TTL_SECONDS } from './r2-storage.server'

const MAX_MATERIAL_BYTES_DEFAULT = 50 * 1024 * 1024
const MIME_EXTENSIONS: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
}

export class CourseMaterialError extends Error {
  constructor(readonly code: string, message = code) { super(message); this.name = 'CourseMaterialError' }
}

type UploadInput = { fileName: string; contentType: string; sizeBytes: number; downloadAllowed: boolean }

async function getMaxMaterialBytes(client: SupabaseClient) {
  const { data } = await client.from('configuration').select('value').eq('key', 'max_material_bytes').maybeSingle()
  const configured = Number(data?.value ?? MAX_MATERIAL_BYTES_DEFAULT)
  return Number.isSafeInteger(configured) && configured > 0 ? configured : MAX_MATERIAL_BYTES_DEFAULT
}

async function hasOperatorCapability(client: SupabaseClient, userId: string) {
  const { data, error } = await client.from('operator_capabilities').select('user_id').eq('user_id', userId).maybeSingle()
  if (error) throw new CourseMaterialError('authorization_check_failed')
  return Boolean(data)
}

export async function createMaterialUpload(client: SupabaseClient, sessionUserId: string, courseId: string, input: UploadInput, r2?: R2Storage) {
  const extension = MIME_EXTENSIONS[input.contentType]
  if (!extension) throw new CourseMaterialError('unsupported_material_type')
  const [{ data: course, error: courseError }, { data: approval, error: approvalError }, maxMaterialBytes] = await Promise.all([
    client.from('courses').select('id, owner_id, status, deleted_at').eq('id', courseId).maybeSingle(),
    client.from('teacher_approvals').select('teacher_user_id').eq('teacher_user_id', sessionUserId).eq('status', 'approved').maybeSingle(),
    getMaxMaterialBytes(client),
  ])
  if (courseError || approvalError) throw new CourseMaterialError('authorization_check_failed')
  if (!course || course.deleted_at || course.status === 'taken_down' || course.status === 'deleted') throw new CourseMaterialError('course_unavailable')
  const policy = decideMaterialUpload({ isOwner: course.owner_id === sessionUserId, isApprovedTeacher: Boolean(approval), sizeBytes: input.sizeBytes, maxMaterialBytes })
  if (!policy.allowed) throw new CourseMaterialError(policy.reason ?? 'material_upload_denied')
  if (typeof input.fileName !== 'string' || input.fileName.length < 1 || input.fileName.length > 255 || /[\u0000-\u001f\u007f]/.test(input.fileName)) throw new CourseMaterialError('invalid_file_name')
  const storage = r2 ?? createR2Storage()

  const key = `courses/${courseId}/${crypto.randomUUID()}.${extension}`
  const { data: asset, error: insertError } = await client.from('course_assets').insert({
    course_id: courseId,
    kind: 'material',
    storage_provider: 'r2',
    provider_object_key: key,
    original_file_name: input.fileName,
    content_type: input.contentType,
    size_bytes: input.sizeBytes,
    download_allowed: Boolean(input.downloadAllowed),
    created_by: sessionUserId,
    state: 'uploading',
  }).select('id').single()
  if (insertError || !asset?.id) throw new CourseMaterialError('material_record_create_failed')

  try {
    const signed = await storage.presignPut({ key, contentType: input.contentType, contentLength: input.sizeBytes, expiresInSeconds: R2_URL_TTL_SECONDS })
    return { assetId: asset.id as string, uploadUrl: signed.url, method: 'PUT' as const, headers: signed.headers, storageProvider: 'r2' as const, expiresInSeconds: R2_URL_TTL_SECONDS, downloadAllowed: Boolean(input.downloadAllowed) }
  } catch {
    await client.from('course_assets').update({ state: 'failed' }).eq('id', asset.id)
    throw new CourseMaterialError('material_upload_signing_failed')
  }
}

export async function completeMaterialUpload(client: SupabaseClient, sessionUserId: string, assetId: string, r2?: R2Storage) {
  const { data: asset, error } = await client.from('course_assets').select('id, course_id, provider_object_key, content_type, size_bytes, state, created_by, kind, storage_provider').eq('id', assetId).maybeSingle()
  if (error || !asset) throw new CourseMaterialError('material_not_found')
  if (asset.kind !== 'material' || asset.storage_provider !== 'r2') throw new CourseMaterialError('material_not_found')
  if (asset.created_by !== sessionUserId || asset.state !== 'uploading') throw new CourseMaterialError('material_upload_not_allowed')
  const { data: course } = await client.from('courses').select('id, owner_id, status, deleted_at').eq('id', asset.course_id).maybeSingle()
  if (!course || course.owner_id !== sessionUserId) throw new CourseMaterialError('not_course_owner')
  if (course.deleted_at || course.status === 'taken_down') throw new CourseMaterialError('course_unavailable')
  const storage = r2 ?? createR2Storage()
  const actual = await storage.headObject({ key: String(asset.provider_object_key) })
  if (!actual) throw new CourseMaterialError('uploaded_object_not_found')
  const maxMaterialBytes = await getMaxMaterialBytes(client)
  if (actual.contentLength === null || actual.contentLength !== Number(asset.size_bytes) || actual.contentLength > maxMaterialBytes || actual.contentType !== asset.content_type) {
    await client.from('course_assets').update({ state: 'delete_pending' }).eq('id', assetId)
    try { await storage.deleteObject({ key: String(asset.provider_object_key) }); await client.from('course_assets').update({ state: 'deleted' }).eq('id', assetId) } catch {
      console.error('R2 material cleanup remains pending', { assetId, reason: 'uploaded_object_mismatch' })
    }
    throw new CourseMaterialError(actual.contentLength !== null && actual.contentLength > maxMaterialBytes ? 'material_too_large' : 'uploaded_object_mismatch')
  }
  const { error: updateError } = await client.from('course_assets').update({ state: 'ready' }).eq('id', assetId)
  if (updateError) throw new CourseMaterialError('material_finalize_failed')
  return { assetId, state: 'ready' as const }
}

export async function createMaterialDownload(client: SupabaseClient, sessionUserId: string, assetId: string, r2?: R2Storage) {
  const { data: asset, error } = await client.from('course_assets').select('id, course_id, provider_object_key, content_type, download_allowed, state, kind, storage_provider').eq('id', assetId).maybeSingle()
  if (error || !asset || asset.state !== 'ready') throw new CourseMaterialError('material_not_found')
  if (asset.kind !== 'material' || asset.storage_provider !== 'r2') throw new CourseMaterialError('material_not_found')
  const [{ data: course, error: courseError }, { data: enrollment, error: enrollmentError }, isOperator] = await Promise.all([
    client.from('courses').select('id, owner_id, status, deleted_at').eq('id', asset.course_id).maybeSingle(),
    client.from('enrollments').select('id, status, starts_at, ends_at').eq('learner_user_id', sessionUserId).eq('course_id', asset.course_id).eq('status', 'active').maybeSingle(),
    hasOperatorCapability(client, sessionUserId),
  ])
  if (courseError || enrollmentError || !course) throw new CourseMaterialError('authorization_check_failed')
  if (course.deleted_at) throw new CourseMaterialError('material_not_found')
  const now = Date.now()
  const active = Boolean(enrollment && Date.parse(String(enrollment.starts_at)) <= now && (!enrollment.ends_at || Date.parse(String(enrollment.ends_at)) > now))
  const isOwner = course.owner_id === sessionUserId
  const allowed = decideMaterialDownload({ isOwner, isOperator, hasActiveEnrollment: active && course.status !== 'taken_down', downloadAllowed: Boolean(asset.download_allowed) })
  if (!allowed.allowed) throw new CourseMaterialError(allowed.reason ?? 'material_access_denied')
  const storage = r2 ?? createR2Storage()
  const contentType = String(asset.content_type)
  const disposition = allowed.disposition ?? 'inline'
  const signed = await storage.presignGet({ key: String(asset.provider_object_key), contentType, contentDisposition: disposition, expiresInSeconds: R2_URL_TTL_SECONDS })
  return { url: signed.url, expiresInSeconds: R2_URL_TTL_SECONDS, contentDisposition: disposition }
}

export async function createMaterialDelete(client: SupabaseClient, sessionUserId: string, assetId: string, r2?: R2Storage) {
  const { data: asset, error } = await client.from('course_assets').select('id, course_id, provider_object_key, state, kind, storage_provider').eq('id', assetId).maybeSingle()
  if (error || !asset) throw new CourseMaterialError('material_not_found')
  if (asset.kind !== 'material' || asset.storage_provider !== 'r2') throw new CourseMaterialError('material_not_found')
  const [{ data: course }, isOperator] = await Promise.all([
    client.from('courses').select('id, owner_id').eq('id', asset.course_id).maybeSingle(),
    hasOperatorCapability(client, sessionUserId),
  ])
  if (!course || (course.owner_id !== sessionUserId && !isOperator)) throw new CourseMaterialError('material_delete_denied')
  if (asset.state === 'deleted') return { deleted: true }
  const storage = r2 ?? createR2Storage()
  const { error: markError } = await client.from('course_assets').update({ state: 'delete_pending' }).eq('id', assetId)
  if (markError) throw new CourseMaterialError('material_delete_state_failed')
  try {
    await storage.deleteObject({ key: String(asset.provider_object_key) })
  } catch {
    console.error('R2 material deletion remains pending', { assetId, reason: 'provider_delete_failed' })
    throw new CourseMaterialError('material_delete_pending')
  }
  const { error: finishError } = await client.from('course_assets').update({ state: 'deleted' }).eq('id', assetId)
  if (finishError) {
    console.error('R2 material deletion DB finalization remains pending', { assetId, reason: 'database_update_failed' })
    throw new CourseMaterialError('material_delete_pending')
  }
  return { deleted: true }
}
