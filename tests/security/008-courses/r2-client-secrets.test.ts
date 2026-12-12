import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = process.cwd()
const bundleRoots = ['.next/static', 'dist/client', '.vinext/client', '.cloudflare/output/v0/workers/default/assets'].map((entry) => path.join(root, entry)).filter((entry) => {
  try { return statSync(entry).isDirectory() } catch { return false }
})

function filesUnder(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const file = path.join(directory, name)
    return statSync(file).isDirectory() ? filesUnder(file) : [file]
  })
}

describe('R2 client secret boundary', () => {
  it('keeps R2 credentials out of every built browser bundle and NEXT_PUBLIC variables', () => {
    expect(bundleRoots.length, 'Run the production build before checking browser bundles').toBeGreaterThan(0)
    const files = bundleRoots.flatMap(filesUnder).filter((file) => /\.(?:js|mjs|html|css|json)$/i.test(file))
    const contents = files.map((file) => readFileSync(file, 'utf8')).join('\n')
    const envNames = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET_NAME']
    for (const name of envNames) {
      expect(contents, `${name} must not occur in browser bundles`).not.toContain(name)
      expect(process.env[`NEXT_PUBLIC_${name}`], `${name} must not have a NEXT_PUBLIC variable`).toBeUndefined()
      const secret = process.env[name]
      if (secret) expect(contents, `${name} value must not occur in browser bundles`).not.toContain(secret)
    }
  })
})
