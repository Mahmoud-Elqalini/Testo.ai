'use client'

import { useEffect, useRef, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { X } from 'lucide-react'
import { useTranslation } from '@/lib/i18n/use-translation'
import JoinGroupForm from './JoinGroupForm'

export function JoinGroupDialog({
  onClose,
  onSuccess,
  returnFocusRef,
}: {
  onClose: () => void
  onSuccess: () => void
  returnFocusRef: RefObject<HTMLElement | null>
}) {
  const { t, language } = useTranslation()
  const dialogRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const backdropPressStarted = useRef(false)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    inputRef.current?.focus()
    return () => {
      document.body.style.overflow = previousOverflow
      returnFocusRef.current?.focus()
    }
  }, [returnFocusRef])

  useEffect(() => {
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  const keepFocusInside = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return
    const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)') ?? [])
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (!first || !last) return
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  const handleBackdropPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    backdropPressStarted.current = event.target === event.currentTarget
  }

  const handleBackdropPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const shouldClose = backdropPressStarted.current && event.target === event.currentTarget
    backdropPressStarted.current = false
    if (shouldClose) onClose()
  }

  return <div
    className="join-group-dialog-backdrop"
    onPointerDown={handleBackdropPointerDown}
    onPointerUp={handleBackdropPointerUp}
    onPointerCancel={() => { backdropPressStarted.current = false }}
  >
    <div
      ref={dialogRef}
      className="join-group-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="join-group-dialog-title"
      aria-describedby="join-group-dialog-description"
      dir={language === 'ar' ? 'rtl' : 'ltr'}
      onKeyDown={keepFocusInside}
    >
      <header className="flex items-start justify-between gap-4">
        <div>
          <h2 id="join-group-dialog-title" className="text-2xl font-bold">{t('student.joinGroup.title')}</h2>
          <p id="join-group-dialog-description" className="mt-3 text-muted">{t('student.joinGroup.description')}</p>
        </div>
        <button className="join-group-dialog-close" type="button" aria-label={t('student.joinGroup.close')} onClick={onClose}>
          <X size={20} aria-hidden="true" />
        </button>
      </header>
      <div className="mt-6">
        <JoinGroupForm inputRef={inputRef} dialog onCancel={onClose} onSuccess={onSuccess} />
      </div>
    </div>
  </div>
}

export function JoinGroupSuccessNotice() {
  const { t } = useTranslation()
  return <div className="course-search-toast join-group-toast" role="status" aria-live="polite" aria-atomic="true">
    {t('student.joinGroup.joined')}
  </div>
}
