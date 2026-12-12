import 'server-only'
import { AwsClient } from 'aws4fetch'

export const R2_URL_TTL_SECONDS = 300

export type R2ObjectMetadata = { contentType: string | null; contentLength: number | null }
export type R2Storage = {
  presignPut(input: { key: string; contentType: string; contentLength: number; expiresInSeconds?: number }): Promise<{ url: string; headers: Record<string, string> }>
  presignGet(input: { key: string; contentType: string; contentDisposition: 'inline' | 'attachment'; fileName?: string; expiresInSeconds?: number }): Promise<{ url: string }>
  headObject(input: { key: string }): Promise<R2ObjectMetadata | null>
  deleteObject(input: { key: string }): Promise<void>
}

type R2Config = { accountId: string; accessKeyId: string; secretAccessKey: string; bucketName: string }
const required = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET_NAME'] as const

export function getR2Config(env: Record<string, string | undefined> = process.env): R2Config {
  const values = required.map((name) => env[name]?.trim())
  const missing = required.filter((_, index) => !values[index])
  if (missing.length) throw new Error(`R2 storage configuration is missing: ${missing.join(', ')}`)
  return { accountId: values[0]!, accessKeyId: values[1]!, secretAccessKey: values[2]!, bucketName: values[3]! }
}

function objectUrl(config: R2Config, key: string) {
  const encodedKey = key.split('/').map((part) => encodeURIComponent(part)).join('/')
  return `https://${config.accountId}.r2.cloudflarestorage.com/${encodeURIComponent(config.bucketName)}/${encodedKey}`
}

function assertExpiry(seconds: number) {
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > R2_URL_TTL_SECONDS) throw new Error('R2 signed URL expiry must be between 1 and 300 seconds')
}

function encodeRfc5987(value: string) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)
}

function safeContentDisposition(disposition: 'inline' | 'attachment', fileName?: string) {
  if (disposition === 'inline') return 'inline'
  const safeName = (fileName ?? 'download').replace(/[\r\n"/\\]/g, '').replace(/[\u0000-\u001f\u007f]/g, '').trim() || 'download'
  const asciiFallback = safeName.replace(/[^\x20-\x7e]/g, '_').replace(/[^a-zA-Z0-9._ -]/g, '_').trim() || 'download'
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeRfc5987(safeName)}`
}

export function createR2Storage(options: { env?: Record<string, string | undefined>; fetcher?: typeof fetch } = {}): R2Storage {
  const config = getR2Config(options.env)
  const aws = new AwsClient({ accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey, service: 's3', region: 'auto' })
  const fetcher = options.fetcher ?? fetch

  return {
    async presignPut({ key, contentType, contentLength, expiresInSeconds = R2_URL_TTL_SECONDS }) {
      assertExpiry(expiresInSeconds)
      const url = new URL(objectUrl(config, key))
      url.searchParams.set('X-Amz-Expires', String(expiresInSeconds))
      const request = await aws.sign(url, {
        method: 'PUT',
        headers: { 'content-type': contentType, 'content-length': String(contentLength) },
        aws: { signQuery: true, allHeaders: true },
      })
      return { url: request.url, headers: { 'content-type': contentType } }
    },
    async presignGet({ key, contentType, contentDisposition, fileName, expiresInSeconds = R2_URL_TTL_SECONDS }) {
      assertExpiry(expiresInSeconds)
      const url = new URL(objectUrl(config, key))
      url.searchParams.set('X-Amz-Expires', String(expiresInSeconds))
      url.searchParams.set('response-content-type', contentType)
      url.searchParams.set('response-content-disposition', safeContentDisposition(contentDisposition, fileName))
      const request = await aws.sign(url, {
        method: 'GET',
        aws: { signQuery: true, allHeaders: true },
      })
      return { url: request.url }
    },
    async headObject({ key }) {
      const request = await aws.sign(objectUrl(config, key), { method: 'HEAD' })
      const response = await fetcher(request)
      if (response.status === 404) return null
      if (!response.ok) throw new Error(`R2 object verification failed with status ${response.status}`)
      const length = response.headers.get('content-length')
      return { contentType: response.headers.get('content-type'), contentLength: length === null ? null : Number(length) }
    },
    async deleteObject({ key }) {
      const request = await aws.sign(objectUrl(config, key), { method: 'DELETE' })
      const response = await fetcher(request)
      if (!response.ok && response.status !== 404) throw new Error(`R2 object deletion failed with status ${response.status}`)
    },
  }
}
