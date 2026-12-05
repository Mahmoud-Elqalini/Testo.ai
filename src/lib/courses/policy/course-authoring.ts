export function decideFirstCoursePublication(_facts: { priorCourseApproved: boolean; priorCourseInReview: boolean }): { allowed: boolean; reason?: string } { throw new Error('not implemented') }
export function decideHardDelete(_facts: { hasEnrollment: boolean; countsTowardFreeLimit: boolean }): { allowed: boolean; reason?: string } { throw new Error('not implemented') }
export function decideCourseAccess(_facts: { isOwner: boolean; hasActiveEnrollment: boolean; linkedGroupMember: boolean }): boolean { throw new Error('not implemented') }
export function decideGroupLink(_facts: { courseOwnerId: string; groupOwnerId: string }): { allowed: boolean; reason?: string } { throw new Error('not implemented') }
export function decideOwnerPurchase(_facts: { buyerId: string; courseOwnerId: string }): boolean { throw new Error('not implemented') }
export function decideCourseTransition(_facts: { from: string; to: string }): { allowed: boolean; reason?: string } { throw new Error('not implemented') }
