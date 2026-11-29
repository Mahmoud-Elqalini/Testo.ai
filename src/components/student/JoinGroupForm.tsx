'use client'

import { useState, type FormEvent, type RefObject } from 'react'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/form-field'
import { useTranslation } from '@/lib/i18n/use-translation'
import { redeemGroupInvitation } from '@/lib/services/group-invitation-service'

type JoinGroupFormProps = {
  inputRef?: RefObject<HTMLInputElement | null>
  onSuccess?: () => void
  onCancel?: () => void
  dialog?: boolean
}

export default function JoinGroupForm({ inputRef, onSuccess, onCancel, dialog = false }: JoinGroupFormProps) {
  const { t } = useTranslation()
  const fieldId = dialog ? 'group-invitation-code-dialog' : 'group-invitation-code'
  const helpId = dialog ? 'group-invitation-help-dialog' : 'group-invitation-help'
  const [code, setCode] = useState('')
  const [working, setWorking] = useState(false)
  const [message, setMessage] = useState('')
  const [joined, setJoined] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!code.trim() || working) return
    setWorking(true)
    setMessage('')
    setJoined(false)
    const result = await redeemGroupInvitation(code.trim())
    if (result.error) {
      setMessage(t('student.joinGroup.error'))
    } else if (!result.data) {
      setMessage(t('student.joinGroup.invalidCode'))
    } else {
      setCode('')
      setJoined(true)
      setMessage(t('student.joinGroup.joined'))
      if (onSuccess) onSuccess()
    }
    setWorking(false)
  }

  return <form onSubmit={(event) => void submit(event)} className="space-y-5">
    <FormField
      ref={inputRef}
      id={fieldId}
      name="invitationCode"
      type="text"
      dir="ltr"
      autoComplete="off"
      autoCapitalize="none"
      spellCheck={false}
      maxLength={64}
      value={code}
      onChange={(event) => setCode(event.target.value)}
      label={t('student.joinGroup.codeLabel')}
      placeholder={t('student.joinGroup.codePlaceholder')}
      required
      aria-describedby={helpId}
      aria-invalid={!!message && !joined}
    />
    <p id={helpId} className="-mt-3 text-sm text-muted">{t('student.joinGroup.help')}</p>
    {message && <p role={joined ? 'status' : 'alert'} className={joined ? 'text-sm text-success-text' : 'text-sm text-danger-text'}>{message}</p>}
    <div className={`flex gap-3${dialog ? ' join-group-dialog-actions justify-end pt-2' : ' flex-col-reverse'}`}>
      {dialog && <Button type="button" variant="secondary" onClick={onCancel}>{t('common.cancel')}</Button>}
      <Button type="submit" loading={working} disabled={!code.trim()} fullWidth={!dialog}>{t('student.joinGroup.submit')}</Button>
    </div>
  </form>
}
