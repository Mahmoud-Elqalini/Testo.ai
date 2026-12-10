import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkEmailDomainReadiness, recordAuthDeliveryFailure, isLiveSignupAllowed } from '../../../src/lib/services/auth-email-delivery-service'

type Sections = Map<string, Record<string, string>>

function parseActiveTomlSections(source: string): Sections {
  const sections: Sections = new Map()
  let current = ''
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const section = line.match(/^\[([^\]]+)\]$/)
    if (section) { current = section[1]; sections.set(current, {}); continue }
    const assignment = line.match(/^([A-Za-z0-9_-]+)\s*=\s*(.*?)\s*(?:#.*)?$/)
    if (assignment && current) sections.get(current)![assignment[1]] = assignment[2].replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1')
  }
  return sections
}

function resolveConfiguredValue(value: string | undefined): string | undefined {
  if (!value) return undefined
  const environment = value.match(/^env\(([A-Z0-9_]+)\)$/)
  return environment ? process.env[environment[1]] : value
}

async function authConfig() {
  const content = await readFile(resolve(process.cwd(), 'supabase/config.toml'), 'utf8')
  return parseActiveTomlSections(content)
}

describe('Auth email delivery and live-signup gate (T091)', () => {
  it('fails the live gate because custom SMTP is commented out in supabase/config.toml', async () => {
    const sections = await authConfig()
    const smtp = sections.get('auth.email.smtp')
    expect(smtp, 'custom SMTP is not active: [auth.email.smtp] is currently commented out').toBeDefined()
    for (const key of ['host', 'port', 'user', 'admin_email', 'sender_name']) {
      expect(resolveConfiguredValue(smtp?.[key]), `active SMTP setting ${key} must be set`).toBeTruthy()
    }
  })

  // Configuration guard: the commented sample has no active plaintext SMTP secret; not RED evidence.
  it('never stores a literal SMTP password in active config', async () => {
    const smtp = (await authConfig()).get('auth.email.smtp')
    const password = smtp?.pass
    expect(password === undefined || /^env\([A-Z0-9_]+\)$/.test(password)).toBe(true)
  })

  // Configuration guard: the configured email throttle is below the signup/sign-in throttle; not RED evidence.
  it('has an email rate limit configured below the signup/sign-in request limit', async () => {
    const limits = (await authConfig()).get('auth.rate_limit')
    expect(Number(limits?.email_sent)).toBeGreaterThan(0)
    expect(Number(limits?.sign_in_sign_ups)).toBeGreaterThan(0)
    expect(Number(limits?.email_sent)).toBeLessThanOrEqual(Number(limits?.sign_in_sign_ups))
  })

  it('requires email confirmation before a new account can sign in', async () => {
    const email = (await authConfig()).get('auth.email')
    expect(email?.enable_confirmations).toBe('true')
  })

  it('checks SPF, DKIM, and DMARC through the readiness boundary without live DNS in unit tests', async () => {
    await expect(checkEmailDomainReadiness('example.test')).resolves.toEqual({ spf: true, dkim: true, dmarc: true })
  })

  it('records an Auth delivery failure through the monitoring hook', async () => {
    await expect(recordAuthDeliveryFailure({ occurredAt: '2026-12-10T12:00:00Z', detail: 'confirmation delivery failed' })).resolves.toEqual({ recorded: true })
  })

  it('keeps live signup disabled when delivery readiness is incomplete', async () => {
    await expect(isLiveSignupAllowed({ smtpConfigured: false, confirmationEnabled: false, domainReady: false })).resolves.toBe(false)
  })
})
