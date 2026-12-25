'use client'

import { useState, type FormEvent } from 'react'
import type { OperationView } from '../../api/contract'
import { describeError, riotAmApi } from '../api-client'
import { MAX_EMAIL_LENGTH } from '../constants'
import { FieldLabel, InlineError, Modal, Notice } from './Modal'

interface SetEmailDialogProps {
  operation: OperationView
  onClose: () => void
  onSaved: (operation: OperationView) => void
}

// Light client-side check; the server validates the address again.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Lets the operator move the account to an address they own instead of a generated mailbox. Mount only while open. */
export function SetEmailDialog({ operation, onClose, onSaved }: SetEmailDialogProps) {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const value = email.trim()
    if (!EMAIL_RE.test(value)) {
      setError('Geçerli bir e-posta adresi girin.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const result = await riotAmApi.setEmail(operation.id, { email: value })
      onSaved(result.operation)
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
      title="Kendi e-postamı gir"
      description="Hesap, sistemin ürettiği kutu yerine burada gireceğiniz adrese aktarılır."
    >
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <div className="flex flex-col gap-1">
          <FieldLabel htmlFor="riot-am-set-email">Yeni e-posta (hesabın geçeceği adres)</FieldLabel>
          <input
            id="riot-am-set-email"
            className="pixel-input w-full"
            type="email"
            inputMode="email"
            autoComplete="off"
            spellCheck={false}
            maxLength={MAX_EMAIL_LENGTH}
            value={email}
            onChange={event => setEmail(event.target.value)}
            aria-describedby={error ? 'riot-am-set-email-error' : undefined}
            style={{ textTransform: 'none' }}
            autoFocus
          />
        </div>

        <Notice tone="var(--gold)" title="Bu adrese erişiminiz olmalı">
          Riot doğrulama kodunu bu adrese gönderir. Sistem bu gelen kutusunu okuyamaz; kodu kendiniz alıp Riot penceresinde
          girersiniz ve değişikliği siz onaylarsınız.
        </Notice>

        <InlineError id="riot-am-set-email-error" message={error} />

        <div className="flex gap-2">
          <button type="button" className="ghost-btn flex-1" onClick={onClose} disabled={busy}>
            Vazgeç
          </button>
          <button type="submit" className="flame-btn-small flex-1" disabled={busy} style={{ padding: '10px 14px' }}>
            {busy ? 'Kaydediliyor…' : 'Adresi kaydet'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
