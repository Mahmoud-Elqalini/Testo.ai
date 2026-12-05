import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useRef, useState, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../../../src/lib/i18n/provider'

const invitations = vi.hoisted(() => ({
  create: vi.fn(),
  status: vi.fn(),
  rotate: vi.fn(),
  revoke: vi.fn(),
  redeem: vi.fn(),
}))

vi.mock('../../../src/lib/services/group-invitation-service', () => ({
  createGroupInvitation: invitations.create,
  getGroupInvitationStatus: invitations.status,
  rotateGroupInvitation: invitations.rotate,
  revokeGroupInvitation: invitations.revoke,
  redeemGroupInvitation: invitations.redeem,
}))

import GroupInvitation from '../../../src/components/admin/GroupInvitation'
import JoinGroupForm from '../../../src/components/student/JoinGroupForm'
import { JoinGroupDialog, JoinGroupSuccessNotice } from '../../../src/components/student/JoinGroupDialog'

const groupId = '6f2f0b7c-1994-4f9a-9f14-9f23acb2802d'
const expiresAt = '2026-10-28T12:00:00.000Z'

function renderWithI18n(element: ReactNode, initialLanguage: 'en' | 'ar' = 'en') {
  return render(<I18nProvider initialLanguage={initialLanguage}>{element}</I18nProvider>)
}

function JoinGroupDialogHarness() {
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [success, setSuccess] = useState(false)

  return <>
    <button ref={triggerRef} type="button" onClick={() => setOpen(true)}>Open join group dialog</button>
    {open && <JoinGroupDialog
      returnFocusRef={triggerRef}
      onClose={() => setOpen(false)}
      onSuccess={() => { setOpen(false); setSuccess(true) }}
    />}
    {success && <JoinGroupSuccessNotice />}
  </>
}

async function openJoinGroupDialog(title = 'Join a group') {
  const trigger = screen.getByRole('button', { name: 'Open join group dialog' })
  fireEvent.click(trigger)
  return {
    trigger,
    dialog: await screen.findByRole('dialog', { name: title }),
  }
}

const dialogCloseActions: [string, (dialog: HTMLElement) => void][] = [
  ['Escape', (dialog) => fireEvent.keyDown(dialog, { key: 'Escape' })],
  ['Cancel', () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))],
  ['X', () => fireEvent.click(screen.getByRole('button', { name: 'Close join group dialog' }))],
]

describe('group invitation components', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('lets an admin create and display a code only for the current operation', async () => {
    invitations.status.mockResolvedValue({ data: { exists: false, created_at: null, expires_at: null, revoked_at: null }, error: null })
    invitations.create.mockResolvedValue({ data: { code: 'ab'.repeat(16), expires_at: expiresAt }, error: null })
    const firstRender = renderWithI18n(<GroupInvitation groupId={groupId} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Create invitation code' }))
    expect(await screen.findByText('ab'.repeat(16))).toBeInTheDocument()
    expect(invitations.create).toHaveBeenCalledWith(groupId)
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    fireEvent.click(screen.getByRole('button', { name: 'Copy code' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('ab'.repeat(16)))
    expect(await screen.findByText('Code copied.')).toBeInTheDocument()

    firstRender.unmount()
    renderWithI18n(<GroupInvitation groupId={groupId} />)
    await waitFor(() => expect(invitations.status).toHaveBeenCalled())
    expect(screen.queryByText('ab'.repeat(16))).not.toBeInTheDocument()
  }, 15_000)

  it('rotates and revokes the active code only after confirmation', async () => {
    invitations.status.mockResolvedValue({
      data: { exists: true, created_at: expiresAt, expires_at: '2026-11-28T12:00:00.000Z', revoked_at: null }, error: null,
    })
    invitations.rotate.mockResolvedValue({ data: { code: 'cd'.repeat(16), expires_at: expiresAt }, error: null })
    invitations.revoke.mockResolvedValue({ data: true, error: null })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderWithI18n(<GroupInvitation groupId={groupId} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Rotate code' }))
    expect(await screen.findByText('cd'.repeat(16))).toBeInTheDocument()
    expect(invitations.rotate).toHaveBeenCalledWith(groupId)
    fireEvent.click(screen.getByRole('button', { name: 'Revoke code' }))
    await waitFor(() => expect(invitations.revoke).toHaveBeenCalledWith(groupId))
  }, 15_000)

  it('shows a generic failure and success for student redemption', async () => {
    invitations.redeem.mockResolvedValueOnce({ data: false, error: null }).mockResolvedValueOnce({ data: true, error: null })
    renderWithI18n(<JoinGroupForm />)
    const codeInput = await screen.findByLabelText('Invitation code')
    fireEvent.change(codeInput, { target: { value: 'not-a-real-code' } })
    fireEvent.click(screen.getByRole('button', { name: 'Join group' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This code is invalid or no longer available.')
    expect(invitations.redeem).toHaveBeenCalledWith('not-a-real-code')

    fireEvent.change(codeInput, { target: { value: 'ab'.repeat(16) } })
    fireEvent.click(screen.getByRole('button', { name: 'Join group' }))
    expect(await screen.findByRole('status')).toHaveTextContent('You joined the group successfully.')
    expect(codeInput).toHaveValue('')
  }, 15_000)

  it('autofocuses the code input and traps focus inside the dialog', async () => {
    renderWithI18n(<JoinGroupDialogHarness />)
    const { dialog } = await openJoinGroupDialog()
    const input = screen.getByRole('textbox', { name: 'Invitation code' })
    const close = screen.getByRole('button', { name: 'Close join group dialog' })

    await waitFor(() => expect(input).toHaveFocus())
    fireEvent.change(input, { target: { value: 'focus-test' } })
    const lastFocusable = screen.getByRole('textbox', { name: 'Invitation code' })
    lastFocusable.focus()
    fireEvent.keyDown(lastFocusable, { key: 'Tab' })
    expect(close).toHaveFocus()
    close.focus()
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true })
    expect(lastFocusable).toHaveFocus()
    expect(dialog).toContainElement(input)
  })

  it.each(dialogCloseActions)('closes with %s and returns focus to the trigger', async (_method, close) => {
    renderWithI18n(<JoinGroupDialogHarness />)
    const { trigger, dialog } = await openJoinGroupDialog()
    close(dialog)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(trigger).toHaveFocus()
  })

  it('closes on a backdrop press that starts and ends there only', async () => {
    renderWithI18n(<JoinGroupDialogHarness />)
    const { trigger, dialog } = await openJoinGroupDialog()
    const backdrop = dialog.parentElement!
    const input = screen.getByRole('textbox', { name: 'Invitation code' })

    fireEvent.pointerDown(input, { pointerId: 1 })
    fireEvent.pointerUp(backdrop, { pointerId: 1 })
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    fireEvent.pointerDown(backdrop, { pointerId: 2 })
    fireEvent.pointerUp(backdrop, { pointerId: 2 })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(trigger).toHaveFocus()
  })

  it('disables submit while empty and preserves the code after an error', async () => {
    invitations.redeem.mockResolvedValueOnce({ data: false, error: null })
    renderWithI18n(<JoinGroupDialogHarness />)
    await openJoinGroupDialog()
    const input = screen.getByRole('textbox', { name: 'Invitation code' })
    const submit = screen.getByRole('button', { name: 'Join group' })

    expect(submit).toBeDisabled()
    fireEvent.change(input, { target: { value: 'keep-this-code' } })
    expect(submit).toBeEnabled()
    fireEvent.click(submit)
    expect(await screen.findByRole('alert')).toHaveTextContent('This code is invalid or no longer available.')
    expect(input).toHaveValue('keep-this-code')
    expect(input).toHaveClass('text-text')
    expect(input).not.toHaveClass('dark:text-muted')
    expect(input).toHaveClass('placeholder:text-muted')
  })

  it('closes after success and announces the localized message outside the dialog', async () => {
    invitations.redeem.mockResolvedValueOnce({ data: true, error: null })
    renderWithI18n(<JoinGroupDialogHarness />)
    await openJoinGroupDialog()
    const input = screen.getByRole('textbox', { name: 'Invitation code' })
    fireEvent.change(input, { target: { value: 'valid-code' } })
    fireEvent.click(screen.getByRole('button', { name: 'Join group' }))

    const status = await screen.findByRole('status')
    expect(status).toHaveTextContent('You joined the group successfully.')
    expect(status.closest('[role="dialog"]')).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('announces dialog success in Arabic', async () => {
    invitations.redeem.mockResolvedValueOnce({ data: true, error: null })
    renderWithI18n(<JoinGroupDialogHarness />, 'ar')
    await openJoinGroupDialog('الانضمام إلى مجموعة')
    fireEvent.change(screen.getByRole('textbox', { name: 'رمز الدعوة' }), { target: { value: 'valid-code' } })
    fireEvent.click(screen.getByRole('button', { name: 'انضمام إلى المجموعة' }))

    expect(await screen.findByRole('status')).toHaveTextContent('انضممت إلى المجموعة بنجاح.')
  })
})
