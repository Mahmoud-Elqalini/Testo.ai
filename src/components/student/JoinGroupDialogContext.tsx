'use client'

import { createContext, useContext } from 'react'

export type JoinGroupDialogContextValue = {
  openJoinGroupDialog: (trigger: HTMLElement) => void
}

export const JoinGroupDialogContext = createContext<JoinGroupDialogContextValue | null>(null)

export function useJoinGroupDialog() {
  const context = useContext(JoinGroupDialogContext)
  if (!context) throw new Error('JoinGroupDialog must be used inside SiteNavigation')
  return context
}
