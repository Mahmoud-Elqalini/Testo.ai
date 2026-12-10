export function decideTeacherApproval(_facts: { operatorId: string; subjectId: string; isOperator: boolean }): boolean { throw new Error('not implemented') }
export function decideFirstCourseReview(_facts: { operatorId: string; courseOwnerId: string; isOperator: boolean }): boolean { throw new Error('not implemented') }
export function decideRefund(_facts: { operatorId: string; requesterId: string | null; buyerId: string; beneficiaryId: string; courseOwnerId: string; payeeId: string; isOperator: boolean }): boolean { throw new Error('not implemented') }
export function decideMakerChecker(_facts: { action: 'payout' | 'debt_write_off'; makerId: string; checkerId: string; payeeId: string; isOperator: boolean }): boolean { throw new Error('not implemented') }
export function decideFirstPayoutReadiness(_facts: { operatorCount: number; backupOperatorTested: boolean }): { allowed: boolean; reason?: string } { throw new Error('not implemented') }
