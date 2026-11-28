import { afterEach, describe, expect, it } from 'vitest'
import { adminClient } from '../helpers/supabase-admin'
import { createAttemptFixture, responseBody } from './attempt-test-context'

describe('submit-attempt Edge Function (local Supabase)', () => {
  let fixture: Awaited<ReturnType<typeof createAttemptFixture>> | undefined
  afterEach(async () => { if (fixture) { await fixture.cleanup(); fixture = undefined } })

  it('submits an in-progress attempt once and returns the original submission on retry', async () => {
    const sessionId = crypto.randomUUID()
    fixture = await createAttemptFixture({ status: 'in_progress', sessionId })
    const body = { attempt_id: fixture.attemptId, session_id: sessionId }
    const first = await fixture.student.client.functions.invoke('submit-attempt', { body })
    const second = await fixture.student.client.functions.invoke('submit-attempt', { body })
    expect(first.error).toBeNull()
    expect(first.data).toMatchObject({ attempt_id: fixture.attemptId, status: 'submitted', already_submitted: false })
    expect(second.error).toBeNull()
    expect(second.data).toMatchObject({ status: 'submitted', already_submitted: true, finished_at: first.data.finished_at })
    const { data: attempt } = await adminClient.from('exam_attempts').select('status').eq('id', fixture.attemptId).single()
    expect(attempt?.status).toBe('submitted')
  }, 30_000)

  it('returns an already auto-submitted attempt unchanged on retry', async () => {
    const sessionId = crypto.randomUUID()
    fixture = await createAttemptFixture({ status: 'auto_submitted', sessionId })
    const result = await fixture.student.client.functions.invoke('submit-attempt', { body: { attempt_id: fixture.attemptId, session_id: sessionId } })
    expect(result.error).toBeNull()
    expect(result.data).toMatchObject({ status: 'auto_submitted', already_submitted: true, finished_at: null })
  }, 30_000)

  it('auto-submits a late request at the deadline and keeps retries idempotent', async () => {
    const sessionId = crypto.randomUUID()
    fixture = await createAttemptFixture({ startsInMs: -2 * 60_000, durationMinutes: 1, status: 'in_progress', sessionId })
    const { data: exam } = await adminClient.from('exams').select('start_time,duration_minutes').eq('id', fixture.examId).single()
    const deadline = Date.parse(exam!.start_time) + exam!.duration_minutes * 60_000
    const body = { attempt_id: fixture.attemptId, session_id: sessionId }

    const first = await fixture.student.client.functions.invoke('submit-attempt', { body })
    const second = await fixture.student.client.functions.invoke('submit-attempt', { body })

    expect(first.error).toBeNull()
    expect(first.data).toMatchObject({ status: 'auto_submitted', already_submitted: false })
    expect(Date.parse(first.data.finished_at)).toBe(deadline)
    expect(second.error).toBeNull()
    expect(second.data).toMatchObject({ status: 'auto_submitted', already_submitted: true, finished_at: first.data.finished_at })
    const { data: attempt } = await adminClient.from('exam_attempts').select('status,finished_at').eq('id', fixture.attemptId).single()
    expect(attempt).toMatchObject({ status: 'auto_submitted', finished_at: first.data.finished_at })
  }, 30_000)

  it('denies submission with a stale session identifier', async () => {
    fixture = await createAttemptFixture()
    await fixture.student.client.functions.invoke('start-attempt', { body: { attempt_id: fixture.attemptId } })
    const result = await fixture.student.client.functions.invoke('submit-attempt', {
      body: { attempt_id: fixture.attemptId, session_id: crypto.randomUUID() },
    })
    expect(await responseBody(result.error)).toEqual({ status: 403, body: { error: 'access_denied', message: 'Access denied.' } })
  }, 30_000)
})
