import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/services/course-material-storage-service', () => {
  class CourseMaterialError extends Error {
    constructor(readonly code: string) { super(code) }
  }
  return {
    CourseMaterialError,
    createMaterialUpload: vi.fn(),
    createMaterialDownload: vi.fn(),
    createMaterialDelete: vi.fn(),
    completeMaterialUpload: vi.fn(),
  }
})

vi.mock('@/lib/services/course-material-route-auth.server', () => ({
  getCourseMaterialSession: vi.fn(),
}))

import { POST as createUpload } from '@/app/api/courses/[courseId]/materials/route'
import { CourseMaterialError, createMaterialUpload } from '@/lib/services/course-material-storage-service'
import { getCourseMaterialSession } from '@/lib/services/course-material-route-auth.server'

const mockedCreateUpload = vi.mocked(createMaterialUpload)
const mockedGetSession = vi.mocked(getCourseMaterialSession)
const context = { params: Promise.resolve({ courseId: 'course-a' }) }

function request(body: unknown) {
  return new Request('https://manjam.test/api/courses/course-a/materials', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('course material upload route input and errors', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockedGetSession.mockResolvedValue({ client: {} as never, sessionUserId: 'owner-a' })
  })

  it('returns 400 invalid_request for malformed JSON', async () => {
    const response = await createUpload(new Request('https://manjam.test/api/courses/course-a/materials', { method: 'POST', body: '{' }), context)
    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({ error: 'invalid_request' })
    expect(mockedCreateUpload).not.toHaveBeenCalled()
  })

  it.each([['fractional', 1.5], ['non-finite', Number.POSITIVE_INFINITY], ['unsafe integer', Number.MAX_SAFE_INTEGER + 1]])('rejects %s sizeBytes as invalid_request', async (_label, sizeBytes) => {
    const body = { fileName: 'notes.pdf', contentType: 'application/pdf', sizeBytes, downloadAllowed: true }
    const req = { json: async () => body } as Request
    const response = await createUpload(req, context)
    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({ error: 'invalid_request' })
    expect(mockedCreateUpload).not.toHaveBeenCalled()
  })

  it.each(['teacher_not_approved', 'material_upload_not_allowed'])('maps %s to 403', async (code) => {
    mockedCreateUpload.mockRejectedValue(new CourseMaterialError(code))
    const response = await createUpload(request({ fileName: 'notes.pdf', contentType: 'application/pdf', sizeBytes: 12, downloadAllowed: true }), context)
    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toEqual({ error: code })
  })
})
