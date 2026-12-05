export function decideRegistration(_facts: { kind: 'learner' | 'teacher' | 'guardian'; dateOfBirth: string; now: string }): { allowed: boolean; reason?: string } { throw new Error('not implemented') }
export function decideGuardianAction(_facts: { action: 'create_account' | 'link_account' | 'consent' | 'pay'; guardianDateOfBirth: string; learnerDateOfBirth: string; now: string }): { allowed: boolean; reason?: string } { throw new Error('not implemented') }
export function decideConsentAndPayment(_facts: { learnerDateOfBirth: string; actorDateOfBirth: string; isLinkedGuardian: boolean; now: string }): { mayConsent: boolean; mayPay: boolean } { throw new Error('not implemented') }
export function decidePublisherEligibility(_facts: { dateOfBirth: string; isApproved: boolean; now: string }): { allowed: boolean; reason?: string } { throw new Error('not implemented') }
export function decideSelfReview(_facts: { operatorId: string; subjectId: string; isOperator: boolean }): boolean { throw new Error('not implemented') }
export function projectPublicProfile(_profile: Record<string, unknown>): Record<string, unknown> { throw new Error('not implemented') }
