import { spawnSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const root = process.cwd()
const fixturePath = resolve(root, 'supabase/tests/008-courses/fixture-setup.sql')
const probePath = resolve(root, 'supabase/tests/008-courses/phase-1-rls.sql')

function docker(args: string[], input?: string) {
  const result = spawnSync('docker', args, { cwd: root, encoding: 'utf8', input, maxBuffer: 8 * 1024 * 1024 })
  if (result.error) throw result.error
  return result
}

async function main() {
  const lookup = docker(['ps', '--filter', 'name=supabase_db_manjam', '--format', '{{.Names}}'])
  if (lookup.status !== 0) throw new Error(lookup.stderr || 'Unable to inspect the local Supabase database container')
  const container = lookup.stdout.trim().split(/\r?\n/).find(Boolean)
  if (!container) throw new Error('Local Supabase database container supabase_db_manjam is not running')

  const fixture = await readFile(fixturePath, 'utf8')
  const probes = await readFile(probePath, 'utf8')
  const sql = `BEGIN;\n${fixture}\n${probes}\nROLLBACK;\n`
  const result = docker(['exec', '-i', container, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-t', '-A'], sql)
  const output = `${result.stdout}${result.stderr}`
  if (result.status !== 0) throw new Error(output || `psql exited ${result.status}`)
  if (!output.includes('TEST_FIXTURE_READY|tables=8|rls=enabled|policies=0')) {
    throw new Error(`Fixture preflight did not confirm eight present RLS tables with no policies.\n${output}`)
  }

  const cases = [...output.matchAll(/CASE_RESULT\|([^|]+)\|(PASS|FAIL)\|([^\r\n]+)/g)].map((match) => ({
    caseId: match[1],
    status: match[2],
    detail: match[3],
  }))
  if (cases.length !== 26) throw new Error(`Expected 26 parsed RLS cases, received ${cases.length}.\n${output}`)

  const failed = cases.filter((item) => item.status === 'FAIL')
  console.log(JSON.stringify({
    fixture: 'present; RLS enabled; zero policies; transaction rolled back',
    caseCount: cases.length,
    passingDenialsAndServiceRoleAllow: cases.length - failed.length,
    expectedRedAllowPaths: failed,
  }, null, 2))
  if (failed.length === 0) throw new Error('Expected owner allow paths to fail before policies are implemented')
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error))
  process.exitCode = 1
})
