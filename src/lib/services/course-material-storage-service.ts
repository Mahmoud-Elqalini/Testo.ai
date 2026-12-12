import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { decideMaterialDownload, decideMaterialUpload } from '../courses/policy/course-material-storage'
import { createR2Storage, type R2Storage, R2_URL_TTL_SECONDS } from './r2-storage.server'

const MAX_MATERIAL_BYTES_DEFAULT = 50 * 1024 * 1024
const MAX_PENDING_MATERIAL_UPLOADS_DEFAULT = 20
const MATERIAL_UPLOAD_TTL_MS = 60 * 60 * 1000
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

async function getConfigurationValue(client: SupabaseClient, key: string) {
  const { data, error } = await client.from('configuration').select('value').eq('key', key).maybeSingle()
  if (error) throw new CourseMaterialError('configuration_read_failed')
  return data?.value
}

function positiveSafeInteger(value: unknown, fallback: number) {
  const configured = Number(value)
  return Number.isSafeInteger(configured) && configured > 0 ? configured : fallback
}

async function hasOperatorCapability(client: SupabaseClient, userId: string) {
  const { data, error } = await client.from('operator_capabilities').select('user_id').eq('user_id', userId).maybeSingle()
  if (error) throw new CourseMaterialError('authorization_check_failed')
  return Boolean(data)
}

export async function createMaterialUpload(client: SupabaseClient, sessionUserId: string, courseId: string, input: UploadInput, r2?: R2Storage) {
  const extension = MIME_EXTENSIONS[input.contentType]
  if (!extension) throw new CourseMaterialError('unsupported_material_type')
  const [{ data: course, error: courseError }, { data: approval, error: approvalError }, uploadsEnabled, configuredMaxBytes, configuredPendingLimit, pendingResult] = await Promise.all([
    client.from('courses').select('id, owner_id, status, deleted_at').eq('id', courseId).maybeSingle(),
    client.from('teacher_approvals').select('teacher_user_id').eq('teacher_user_id', sessionUserId).eq('status', 'approved').maybeSingle(),
    getConfigurationValue(client, 'uploads_enabled'),
    getConfigurationValue(client, 'max_material_bytes'),
    getConfigurationValue(client, 'max_pending_material_uploads_per_teacher'),
    client.from('course_assets').select('id').eq('created_by', sessionUserId).eq('state', 'uploading'),
  ])
  if (courseError || approvalError || pendingResult.error) throw new CourseMaterialError('authorization_check_failed')
  if (uploadsEnabled === false) throw new CourseMaterialError('uploads_disabled')
  if (!course || course.deleted_at || course.status === 'taken_down' || course.status === 'deleted') throw new CourseMaterialError('course_unavailable')
  const maxMaterialBytes = positiveSafeInteger(configuredMaxBytes, MAX_MATERIAL_BYTES_DEFAULT)
  const pendingLimit = positiveSafeInteger(configuredPendingLimit, MAX_PENDING_MATERIAL_UPLOADS_DEFAULT)
  if ((pendingResult.data?.length ?? 0) >= pendingLimit) throw new CourseMaterialError('pending_material_upload_limit')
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
  const { data: asset, error } = await client.from('course_assets').select('id, course_id, provider_object_key, content_type, original_file_name, download_allowed, state, kind, storage_provider').eq('id', assetId).maybeSingle()
  if (error || !asset || asset.state !== 'ready') throw new CourseMaterialError('material_not_found')
  if (asset.kind !== 'material' || asset.storage_provider !== 'r2') throw new CourseMaterialError('material_not_found')
  const [{ data: course, error: courseError }, isOperator] = await Promise.all([
    client.from('courses').select('id, owner_id, status, deleted_at').eq('id', asset.course_id).maybeSingle(),
    hasOperatorCapability(client, sessionUserId),
  ])
  if (courseError || !course) throw new CourseMaterialError('authorization_check_failed')
  if (course.deleted_at) throw new CourseMaterialError('material_not_found')
  const isOwner = course.owner_id === sessionUserId
  const allowed = decideMaterialDownload({ isOwner, isOperator, hasActiveEnrollment: false, downloadAllowed: Boolean(asset.download_allowed) })
  if (!allowed.allowed) throw new CourseMaterialError(allowed.reason ?? 'material_access_denied')
  const storage = r2 ?? createR2Storage()
  const contentType = String(asset.content_type)
  const disposition = allowed.disposition ?? 'inline'
  const signed = await storage.presignGet({ key: String(asset.provider_object_key), contentType, contentDisposition: disposition, fileName: String(asset.original_file_name ?? 'download'), expiresInSeconds: R2_URL_TTL_SECONDS })
  return { url: signed.url, expiresInSeconds: R2_URL_TTL_SECONDS, contentDisposition: disposition }
}

/** Retry-safe, scheduler-agnostic cleanup primitive for stale R2 material uploads. */
export async function cleanupStaleMaterialUploads(client: SupabaseClient, r2?: R2Storage, now = Date.now(), ttlMs = MATERIAL_UPLOAD_TTL_MS) {
  const cutoff = new Date(now - ttlMs).toISOString()
  const { data: staleAssets, error } = await client.from('course_assets')
    .select('id, provider_object_key, state')
    .eq('kind', 'material')
    .eq('storage_provider', 'r2')
    .in('state', ['uploading', 'delete_pending'])
    .lt('created_at', cutoff)
  if (error) throw new CourseMaterialError('material_cleanup_load_failed')
  const assets = staleAssets ?? []
  if (!assets.length) return { scanned: 0, deleted: 0, pending: 0 }
  const storage = r2 ?? createR2Storage()
  let deleted = 0
  let pending = 0
  for (const asset of assets) {
    if (asset.state === 'uploading') {
      const { error: markError } = await client.from('course_assets').update({ state: 'delete_pending' }).eq('id', asset.id)
      if (markError) { pending += 1; continue }
    }
    try {
      await storage.deleteObject({ key: String(asset.provider_object_key) })
      const { error: finishError } = await client.from('course_assets').update({ state: 'deleted' }).eq('id', asset.id)
      if (finishError) {
        console.error('R2 stale material cleanup remains pending', { assetId: asset.id, reason: 'database_update_failed' })
        pending += 1
      } else deleted += 1
    } catch {
      console.error('R2 stale material cleanup remains pending', { assetId: asset.id, reason: 'provider_delete_failed' })
      pending += 1
    }
  }
  return { scanned: assets.length, deleted, pending }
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
