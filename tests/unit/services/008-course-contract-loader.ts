import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect } from 'vitest'

export async function loadCourseContract<T>(relativePath: string): Promise<T | null> {
  const absolutePath = resolve(process.cwd(), relativePath)
  if (!existsSync(absolutePath)) return null
  return await import(pathToFileURL(absolutePath).href) as T
}

export function requireCourseContract<T>(value: T | null, contractName: string): T {
  expect(value, `${contractName} implementation is not present yet`).not.toBeNull()
  return value as T
}
