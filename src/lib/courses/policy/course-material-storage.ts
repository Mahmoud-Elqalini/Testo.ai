export function decideMaterialUpload(_facts: { isOwner: boolean; sizeBytes: number; maxMaterialBytes: number }): { allowed: boolean; reason?: string } { throw new Error('not implemented') }
export function decideMaterialDownload(_facts: { isOwner: boolean; hasActiveEnrollment: boolean; downloadAllowed: boolean }): { allowed: boolean; reason?: string } { throw new Error('not implemented') }
