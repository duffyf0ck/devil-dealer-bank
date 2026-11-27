'use client'

import { useState, type FormEvent, type ReactNode } from 'react'
import { describeError } from '../api-client'
import { confirmationMatches } from '../view-model'
import { FieldLabel, InlineError, Modal } from './Modal'

interface ConfirmDialogProps {
  title: string
  description: ReactNode
  confirmLabel: string
  danger?: boolean
  /** When set, the user must type this exact text to enable the confirm button. */
  requireText?: string
  onConfirm: () => Promise<void>
  onClose: () => void
}

/** Mount only while open; errors from onConfirm are shown inline and keep the dialog open. */
export function ConfirmDialog({ title, description, confirmLabel, danger, requireText, onConfirm, onClose }: ConfirmDialogProps) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const accent = danger ? 'var(--pink)' : 'var(--purple)'
  const ready = requireText === undefined || confirmationMatches(typed, requireText)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    setError(null)
    try {
      await onConfirm()
    } catch (err) {
      setError(describeError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onOpenChange={next => {
        if (!next && !busy) onClose()
      }}
      title={title}
      accent={accent}
      description={description}
    >
      <form onSubmit={submit} className="flex flex-col gap-3">
        {requireText !== undefined ? (
          <div className="flex flex-col gap-1">
            <FieldLabel htmlFor="riot-am-confirm-text">
              Onaylamak için <span style={{ color: 'var(--text)', textTransform: 'none' }}>{requireText}</span> yazın
            </FieldLabel>
            <input
              id="riot-am-confirm-text"
              className="pixel-input w-full"
              value={typed}
              onChange={event => setTyped(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              style={{ textTransform: 'none' }}
              autoFocus
            />
          </div>
        ) : null}
        <InlineError message={error} />
        <div className="flex gap-2">
          <button type="button" className="ghost-btn flex-1" onClick={onClose} disabled={busy}>
            VAZGEÇ
          </button>
          <button
            type="submit"
            className={danger ? 'bomba-btn-small flex-1' : 'flame-btn-small flex-1'}
            disabled={!ready || busy}
            style={{ padding: '10px 14px' }}
          >
            {busy ? 'İŞLENİYOR…' : confirmLabel}
          </button>
        </div>
      </form>
    </Modal>
  )
}
