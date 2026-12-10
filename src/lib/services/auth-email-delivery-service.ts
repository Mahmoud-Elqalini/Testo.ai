export function checkEmailDomainReadiness(_domain: string): Promise<{ spf: boolean; dkim: boolean; dmarc: boolean }> { throw new Error('not implemented') }
export function recordAuthDeliveryFailure(_event: { occurredAt: string; detail: string }): Promise<{ recorded: boolean }> { throw new Error('not implemented') }
export function isLiveSignupAllowed(_readiness: { smtpConfigured: boolean; confirmationEnabled: boolean; domainReady: boolean }): Promise<boolean> { throw new Error('not implemented') }
