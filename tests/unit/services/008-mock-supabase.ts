import type { SupabaseClient } from '@supabase/supabase-js'

export type MockQueryRecord = {
  table: string
  op: 'select' | 'insert' | 'update' | 'delete'
  filters: Array<{ column: string; value: unknown; operator?: 'lt' | 'in' }>
  payload?: Record<string, unknown> | Array<Record<string, unknown>>
}

export type RecordingSupabaseMock = {
  client: SupabaseClient
  rows: Record<string, Array<Record<string, unknown>>>
  queries: MockQueryRecord[]
}

/** Small per-test fluent mock. Insert/update results are the persisted row values. */
export function createRecordingSupabaseMock(seed: Record<string, Array<Record<string, unknown>>> = {}): RecordingSupabaseMock {
  const rows = Object.fromEntries(Object.entries(seed).map(([table, records]) => [table, records.map((row) => ({ ...row }))])) as RecordingSupabaseMock['rows']
  const queries: MockQueryRecord[] = []
  let generatedId = 0

  const client = {
    from(table: string) {
      if (!rows[table]) rows[table] = []
      let op: MockQueryRecord['op'] = 'select'
      let payload: MockQueryRecord['payload']
      const filters: MockQueryRecord['filters'] = []
      const query = {
        select() { if (op === 'select') op = 'select'; return query },
        insert(value: MockQueryRecord['payload']) { op = 'insert'; payload = value; return query },
        update(value: Record<string, unknown>) { op = 'update'; payload = value; return query },
        delete() { op = 'delete'; return query },
        eq(column: string, value: unknown) { filters.push({ column, value }); return query },
        lt(column: string, value: unknown) { filters.push({ column, value, operator: 'lt' }); return query },
        in(column: string, value: unknown[]) { filters.push({ column, value, operator: 'in' }); return query },
        async maybeSingle() { const result = await execute(); return { data: result.data[0] ?? null, error: result.error } },
        async single() { const result = await execute(); return { data: result.data[0] ?? null, error: result.error } },
        then<TResult1 = { data: Array<Record<string, unknown>>; error: null }, TResult2 = never>(
          onfulfilled?: ((value: { data: Array<Record<string, unknown>>; error: null }) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
        ) { return execute().then(onfulfilled, onrejected) },
      }

      async function execute() {
        queries.push({ table, op, filters: filters.map((filter) => ({ ...filter })), ...(payload === undefined ? {} : { payload: Array.isArray(payload) ? payload.map((row) => ({ ...row })) : { ...payload } }) })
        const matches = (row: Record<string, unknown>) => filters.every(({ column, value, operator }) => {
          if (operator === 'lt') return String(row[column] ?? '') < String(value)
          if (operator === 'in') return Array.isArray(value) && value.includes(row[column])
          return row[column] === value
        })
        if (op === 'insert') {
          const inserts = (Array.isArray(payload) ? payload : [payload ?? {}]).map((row) => ({ ...row, ...(!('id' in row) ? { id: `${table}-mock-${++generatedId}` } : {}) }))
          rows[table].push(...inserts)
          return { data: inserts, error: null }
        }
        if (op === 'update') {
          const changed = rows[table].filter(matches)
          for (const row of changed) Object.assign(row, payload)
          return { data: changed.map((row) => ({ ...row })), error: null }
        }
        if (op === 'delete') {
          const deleted = rows[table].filter(matches)
          rows[table] = rows[table].filter((row) => !matches(row))
          return { data: deleted.map((row) => ({ ...row })), error: null }
        }
        return { data: rows[table].filter(matches).map((row) => ({ ...row })), error: null }
      }

      return query
    },
  }

  return { client: client as unknown as SupabaseClient, rows, queries }
}
