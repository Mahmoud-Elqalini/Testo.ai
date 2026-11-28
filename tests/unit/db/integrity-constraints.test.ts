import { afterEach, describe, expect, it } from 'vitest'
import { adminClient } from '../helpers/supabase-admin'
import { createAttemptFixture } from '../edge-functions/attempt-test-context'

describe('database integrity constraints (local Supabase)', () => {
  let fixture: Awaited<ReturnType<typeof createAttemptFixture>> | undefined
  let generatedStudentIds: string[] = []
  let generatedStudentEmails: string[] = []

  const authChunkSize = 10
  const authMaxAttempts = 4
  const authRetryDelaysMs = [250, 500, 1000]
  const perGroupStudentCap = 500

  function isTransientAuthFailure(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false
    const value = error as { status?: unknown; name?: unknown; message?: unknown }
    if (typeof value.status === 'number') {
      return value.status === 408 || value.status === 429 || value.status >= 500
    }
    const name = typeof value.name === 'string' ? value.name : ''
    const message = typeof value.message === 'string' ? value.message.toLowerCase() : ''
    return name === 'AuthRetryableFetchError' || name === 'TypeError' ||
      /network|fetch|timed out|timeout|socket/i.test(message)
  }

  function isDuplicateAuthUser(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false
    const value = error as { message?: unknown }
    return typeof value.message === 'string' &&
      /already (been )?(registered|exists)|user already/i.test(value.message)
  }

  async function findGeneratedUserIds(emails: string[]): Promise<Map<string, string>> {
    const remainingEmails = new Set(emails)
    const found = new Map<string, string>()
    const perPage = 1000
    let page = 1

    while (remainingEmails.size > 0) {
      const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage })
      if (error) throw new Error(`Could not reconcile generated Auth users on page ${page}.`, { cause: error })
      for (const user of data.users) {
        if (user.email && remainingEmails.has(user.email)) {
          found.set(user.email, user.id)
          remainingEmails.delete(user.email)
        }
      }
      if (data.users.length < perPage) break
      page += 1
    }

    return found
  }

  async function createGeneratedStudent(email: string): Promise<string> {
    let lastError: unknown

    for (let attempt = 1; attempt <= authMaxAttempts; attempt += 1) {
      try {
        const { data, error } = await adminClient.auth.admin.createUser({
          email,
          password: 'Manjam-integrity-cap-test-password-123!',
          email_confirm: true,
        })
        if (!error && data.user) return data.user.id
        lastError = error ?? new Error('Auth did not return the generated user.')

        if (error && isDuplicateAuthUser(error)) {
          const recovered = await findGeneratedUserIds([email])
          const recoveredId = recovered.get(email)
          if (recoveredId) return recoveredId
          throw new Error(`Generated Auth user ${email} was reported as duplicate but could not be recovered.`, { cause: error })
        }
        if (!isTransientAuthFailure(error)) {
          throw new Error(`Could not create generated Auth user ${email}.`, { cause: error })
        }
      } catch (error) {
        lastError = error
        if (isDuplicateAuthUser(error)) {
          const recovered = await findGeneratedUserIds([email])
          const recoveredId = recovered.get(email)
          if (recoveredId) return recoveredId
          throw new Error(`Generated Auth user ${email} was reported as duplicate but could not be recovered.`, { cause: error })
        }
        if (!isTransientAuthFailure(error)) throw error
      }

      if (attempt < authMaxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, authRetryDelaysMs[attempt - 1]))
      }
    }

    const recovered = await findGeneratedUserIds([email])
    const recoveredId = recovered.get(email)
    if (recoveredId) return recoveredId
    throw new Error(`Auth createUser failed after ${authMaxAttempts} attempts for ${email}.`, { cause: lastError })
  }

  async function deleteGeneratedStudent(id: string): Promise<void> {
    let lastError: unknown
    for (let attempt = 1; attempt <= authMaxAttempts; attempt += 1) {
      try {
        const { error } = await adminClient.auth.admin.deleteUser(id)
        if (!error || (typeof error.status === 'number' && error.status === 404)) return
        lastError = error
        if (!isTransientAuthFailure(error)) {
          throw new Error(`Could not delete generated Auth user ${id}.`, { cause: error })
        }
      } catch (error) {
        lastError = error
        if (typeof error === 'object' && error !== null && 'status' in error && error.status === 404) return
        if (!isTransientAuthFailure(error)) throw error
      }

      if (attempt < authMaxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, authRetryDelaysMs[attempt - 1]))
      }
    }

    throw new Error(`Auth deleteUser failed after ${authMaxAttempts} attempts for ${id}.`, { cause: lastError })
  }

  async function deleteGeneratedStudents(): Promise<void> {
    let recovered = new Map<string, string>()
    const failures: unknown[] = []
    try {
      recovered = await findGeneratedUserIds(generatedStudentEmails)
    } catch (error) {
      failures.push(error)
    }
    const ids = Array.from(new Set([...generatedStudentIds, ...recovered.values()]))
    const deleteFailures: unknown[] = []

    for (let index = 0; index < ids.length; index += authChunkSize) {
      const results = await Promise.allSettled(ids.slice(index, index + authChunkSize).map(deleteGeneratedStudent))
      for (const result of results) {
        if (result.status === 'rejected') deleteFailures.push(result.reason)
      }
    }
    failures.push(...deleteFailures)

    // Auth deletion cascades through profiles to group membership and attempts.
    // Verify those side effects using only this test's generated user ids.
    for (let index = 0; index < ids.length; index += 100) {
      const idChunk = ids.slice(index, index + 100)
      try {
        const [profiles, memberships, attempts] = await Promise.all([
          adminClient.from('profiles').select('id').in('id', idChunk),
          adminClient.from('group_students').select('student_id').in('student_id', idChunk),
          adminClient.from('exam_attempts').select('student_id').in('student_id', idChunk),
        ])
        for (const [label, result] of [['profiles', profiles], ['group memberships', memberships], ['attempts', attempts]] as const) {
          if (result.error) failures.push(new Error(`Could not verify generated-user ${label} cleanup.`, { cause: result.error }))
          else if (result.data.length > 0) failures.push(new Error(`${result.data.length} generated-user ${label} rows remain after Auth cleanup.`))
        }
      } catch (error) {
        failures.push(new Error('Could not verify generated-user cascade cleanup.', { cause: error }))
      }
    }

    try {
      const remainingUsers = await findGeneratedUserIds(generatedStudentEmails)
      if (remainingUsers.size > 0) failures.push(new Error(`${remainingUsers.size} generated Auth users remain after cleanup.`))
    } catch (error) {
      failures.push(error)
    }
    generatedStudentIds = []
    generatedStudentEmails = []
    if (failures.length > 0) throw new AggregateError(failures, `Generated-user cleanup failed in ${failures.length} place(s).`)
  }

  afterEach(async () => {
    const cleanupErrors: unknown[] = []
    try {
      await deleteGeneratedStudents()
    } catch (error) {
      cleanupErrors.push(error)
    }
    if (fixture) {
      const currentFixture = fixture
      fixture = undefined
      try {
        await currentFixture.cleanup()
      } catch (error) {
        cleanupErrors.push(error)
      }
    }
    if (cleanupErrors.length > 0) {
      throw new AggregateError(cleanupErrors, `Integrity test teardown failed in ${cleanupErrors.length} place(s).`)
    }
  }, 480_000)

  it('rejects invalid exam and question scalar values while accepting valid values', async () => {
    fixture = await createAttemptFixture()
    const commonExam = {
      start_time: new Date(Date.now() + 60_000).toISOString(),
      duration_minutes: 30,
      owner_id: fixture.admin.userId,
    }

    const emptyTitle = await adminClient.from('exams').insert({ ...commonExam, title: '\t\n' })
    const longTitle = await adminClient.from('exams').insert({ ...commonExam, title: 'x'.repeat(201) })
    const longDescription = await adminClient.from('exams').insert({ ...commonExam, title: 'Valid title', description: 'x'.repeat(10001) })
    expect([emptyTitle.error?.code, longTitle.error?.code, longDescription.error?.code]).toEqual(['23514', '23514', '23514'])

    const validExam = await adminClient.from('exams').insert({ ...commonExam, title: 'Valid title', description: 'x'.repeat(10000) }).select('id').single()
    expect(validExam.error).toBeNull()

    const invalidText = await adminClient.from('questions').insert({ exam_id: fixture.examId, type: 'essay', text: '\t\n', points: 1, order: 2 })
    const longText = await adminClient.from('questions').insert({ exam_id: fixture.examId, type: 'essay', text: 'x'.repeat(5001), points: 1, order: 2 })
    const excessivePoints = await adminClient.from('questions').insert({ exam_id: fixture.examId, type: 'essay', text: 'Valid', points: 1001, order: 2 })
    expect([invalidText.error?.code, longText.error?.code, excessivePoints.error?.code]).toEqual(['23514', '23514', '23514'])

    const validQuestion = await adminClient.from('questions').insert({
      exam_id: fixture.examId,
      type: 'essay',
      text: 'Valid essay',
      points: 1000,
      order: 2,
      reference_answers: [{ id: 'r', text: 'Reference' }],
    })
    expect(validQuestion.error).toBeNull()
  }, 30_000)

  it('enforces the MCQ shape and answer length while allowing valid essays', async () => {
    fixture = await createAttemptFixture({ withEssayQuestion: true })
    const baseQuestion = { exam_id: fixture.examId, type: 'mcq', text: 'Valid MCQ', points: 1, order: 3 }
    const invalidMcqs = [
      { mcq_choices: { id: 'a', text: 'A' }, correct_choice: 'a' },
      { mcq_choices: [{ id: 'a', text: 'A' }], correct_choice: 'a' },
      { mcq_choices: [{ id: 'a', text: '' }, { id: 'b', text: 'B' }], correct_choice: 'a' },
      { mcq_choices: [{ id: 'a', text: 'A' }, { id: 'a', text: 'B' }], correct_choice: 'a' },
      { mcq_choices: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], correct_choice: 'missing' },
      { mcq_choices: Array.from({ length: 11 }, (_, index) => ({ id: `c${index}`, text: `Choice ${index}` })), correct_choice: 'c0' },
    ]
    for (const value of invalidMcqs) {
      const result = await adminClient.from('questions').insert({ ...baseQuestion, ...value })
      expect(result.error?.code).toBe('23514')
    }

    const essay = await adminClient.from('questions').insert({
      exam_id: fixture.examId,
      type: 'essay',
      text: 'Essay without choices',
      points: 1,
      order: 4,
      mcq_choices: null,
      correct_choice: null,
    })
    expect(essay.error).toBeNull()

    const longAnswer = await adminClient.from('answers').insert({
      attempt_id: fixture.attemptId,
      question_id: fixture.essayQuestionId!,
      essay_answer: 'x'.repeat(10001),
    })
    const validAnswer = await adminClient.from('answers').insert({
      attempt_id: fixture.attemptId,
      question_id: fixture.essayQuestionId!,
      essay_answer: 'x'.repeat(10000),
    })
    expect(longAnswer.error?.code).toBe('23514')
    expect(validAnswer.error).toBeNull()
  }, 30_000)

  it('enforces the per-exam question cap on direct database writes', async () => {
    fixture = await createAttemptFixture()
    const rows = Array.from({ length: 200 }, (_, index) => ({
      exam_id: fixture!.examId,
      type: 'essay' as const,
      text: `Question ${index}`,
      points: 1,
      order: index + 2,
    }))
    const result = await adminClient.from('questions').insert(rows)
    expect(result.error?.code).toBe('P2401')
    const { count } = await adminClient.from('questions').select('id', { count: 'exact', head: true }).eq('exam_id', fixture.examId)
    expect(count).toBe(1)
  }, 30_000)

  it('enforces the per-owner group cap on direct database writes', async () => {
    fixture = await createAttemptFixture()
    const rows = Array.from({ length: 100 }, (_, index) => ({
      owner_id: fixture!.admin.userId,
      name: `Integrity test group ${index}`,
    }))
    const result = await adminClient.from('groups').insert(rows)
    expect(result.error?.code).toBe('P2401')
    const { count } = await adminClient.from('groups').select('id', { count: 'exact', head: true }).eq('owner_id', fixture.admin.userId)
    expect(count).toBe(1)
  }, 30_000)

  it('enforces the per-group student cap on direct database writes', async () => {
    fixture = await createAttemptFixture()
    const testRunId = crypto.randomUUID()
    const chunkSize = authChunkSize
    for (let offset = 0; offset < perGroupStudentCap; offset += chunkSize) {
      const batchEmails = Array.from({ length: Math.min(chunkSize, perGroupStudentCap - offset) }, (_, index) =>
        `integrity-cap-${testRunId}-${offset + index}@testo.local`)
      generatedStudentEmails.push(...batchEmails)
      const results = await Promise.allSettled(batchEmails.map(createGeneratedStudent))
      const failures: unknown[] = []
      for (const result of results) {
        if (result.status === 'fulfilled') generatedStudentIds.push(result.value)
        else failures.push(result.reason)
      }
      if (failures.length > 0) throw new AggregateError(failures, `Could not create all Auth users in chunk at offset ${offset}.`)
    }
    expect(generatedStudentIds).toHaveLength(perGroupStudentCap)

    const atLimit = await adminClient.from('group_students').insert(generatedStudentIds.slice(0, perGroupStudentCap - 1).map((student_id) => ({
      group_id: fixture!.groupId,
      student_id,
    })))
    expect(atLimit.error).toBeNull()
    let triggeredAttemptCount = 0
    for (let index = 0; index < perGroupStudentCap - 1; index += 100) {
      const studentIdChunk = generatedStudentIds.slice(index, Math.min(index + 100, perGroupStudentCap - 1))
      const { count, error } = await adminClient
        .from('exam_attempts')
        .select('id', { count: 'exact', head: true })
        .in('student_id', studentIdChunk)
      expect(error).toBeNull()
      triggeredAttemptCount += count ?? 0
    }
    expect(triggeredAttemptCount).toBe(perGroupStudentCap - 1)

    const overLimit = await adminClient.from('group_students').insert({
      group_id: fixture.groupId,
      student_id: generatedStudentIds[perGroupStudentCap - 1],
    })
    expect(overLimit.error?.code).toBe('P2401')
  }, 480_000)
})
