export type MaterialAccessFacts = {
  isOwner: boolean
  isOperator: boolean
  hasActiveEnrollment: boolean
  downloadAllowed: boolean
}

export function decideMaterialUpload(facts: { isOwner: boolean; isApprovedTeacher: boolean; sizeBytes: number; maxMaterialBytes: number }) {
  if (!facts.isApprovedTeacher) return { allowed: false, reason: 'teacher_not_approved' }
  if (!facts.isOwner) return { allowed: false, reason: 'not_course_owner' }
  if (!Number.isSafeInteger(facts.sizeBytes) || facts.sizeBytes <= 0 || facts.sizeBytes > facts.maxMaterialBytes) return { allowed: false, reason: 'material_too_large' }
  return { allowed: true }
}

export function decideMaterialDownload(facts: MaterialAccessFacts) {
  if (facts.isOwner || facts.isOperator || facts.hasActiveEnrollment) {
    return { allowed: true, disposition: facts.downloadAllowed ? 'attachment' as const : 'inline' as const }
  }
  return { allowed: false, reason: 'material_access_denied' }
}
