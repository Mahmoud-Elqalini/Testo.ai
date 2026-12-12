import { describe, expect, it } from 'vitest'
import { createR2Storage, getR2Config, R2_URL_TTL_SECONDS } from '../../../src/lib/services/r2-storage.server'

const env = {
  R2_ACCOUNT_ID: 'account-id',
  R2_ACCESS_KEY_ID: 'access-key',
  R2_SECRET_ACCESS_KEY: 'secret-key',
  R2_BUCKET_NAME: 'manjam-storage',
}

describe('private R2 signing', () => {
  it('fails fast with a clear list when credentials are missing', () => {
    expect(() => getR2Config({})).toThrow(/R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME/)
  })

  it('uses the R2 account endpoint and signs content type and length for PUT', async () => {
    const storage = createR2Storage({ env })
    const signed = await storage.presignPut({ key: 'courses/course-a/uuid-1.pdf', contentType: 'application/pdf', contentLength: 1024, expiresInSeconds: 120 })
    const url = new URL(signed.url)
    expect(url.hostname).toBe('account-id.r2.cloudflarestorage.com')
    expect(url.pathname).toBe('/manjam-storage/courses/course-a/uuid-1.pdf')
    expect(url.searchParams.get('X-Amz-Expires')).toBe('120')
    expect(decodeURIComponent(url.searchParams.get('X-Amz-SignedHeaders') ?? '')).toContain('content-type')
    expect(decodeURIComponent(url.searchParams.get('X-Amz-SignedHeaders') ?? '')).toContain('content-length')
    expect(signed.headers).toEqual({ 'content-type': 'application/pdf' })
    expect(R2_URL_TTL_SECONDS).toBe(300)
  })

  it('sets disposition on a short-lived GET URL without exposing credentials', async () => {
    const storage = createR2Storage({ env })
    const { url: signedUrl } = await storage.presignGet({ key: 'courses/course-a/uuid 1.pdf', contentType: 'application/pdf', contentDisposition: 'inline', expiresInSeconds: 300 })
    const url = new URL(signedUrl)
    expect(url.searchParams.get('X-Amz-Expires')).toBe('300')
    expect(url.searchParams.get('response-content-disposition')).toBe('inline')
    expect(url.pathname).toContain('uuid%201.pdf')
    expect(signedUrl).not.toContain(env.R2_SECRET_ACCESS_KEY)
  })

  it('encodes Arabic attachment names and preserves spaces in RFC 5987 form', async () => {
    const storage = createR2Storage({ env })
    const { url: signedUrl } = await storage.presignGet({ key: 'file.pdf', contentType: 'application/pdf', contentDisposition: 'attachment', fileName: 'ملف دراسي.pdf' })
    const disposition = new URL(signedUrl).searchParams.get('response-content-disposition')
    expect(disposition).toContain('filename="___ _____.pdf"')
    expect(disposition).toContain("filename*=UTF-8''%D9%85%D9%84%D9%81%20%D8%AF%D8%B1%D8%A7%D8%B3%D9%8A.pdf")
  })

  it('strips quotes, path separators, and header injection from attachment names', async () => {
    const storage = createR2Storage({ env })
    const { url: signedUrl } = await storage.presignGet({ key: 'file.pdf', contentType: 'application/pdf', contentDisposition: 'attachment', fileName: '../"report\\notes\r\nSet-Cookie: injected.pdf' })
    const disposition = new URL(signedUrl).searchParams.get('response-content-disposition') ?? ''
    expect(disposition).toContain('filename="..reportnotesSet-Cookie_ injected.pdf"')
    expect(disposition).not.toMatch(/[\r\n/\\]/)
    expect(disposition.match(/filename="([^"]*)"/)?.[1]).not.toContain('"')
    expect(disposition).not.toContain('Set-Cookie: injected')
  })

  it('rejects any signed URL TTL above five minutes', async () => {
    const storage = createR2Storage({ env })
    await expect(storage.presignGet({ key: 'key.pdf', contentType: 'application/pdf', contentDisposition: 'attachment', expiresInSeconds: 301 })).rejects.toThrow('between 1 and 300')
  })

  it('treats a missing object delete as idempotent', async () => {
    const requests: Request[] = []
    const storage = createR2Storage({ env, fetcher: async (request) => { requests.push(request as Request); return new Response(null, { status: 404 }) } })
    await expect(storage.deleteObject({ key: 'courses/a/missing.pdf' })).resolves.toBeUndefined()
    expect(requests[0]?.method).toBe('DELETE')
    expect(requests[0]?.headers.get('authorization')).toContain('AWS4-HMAC-SHA256')
  })
})
