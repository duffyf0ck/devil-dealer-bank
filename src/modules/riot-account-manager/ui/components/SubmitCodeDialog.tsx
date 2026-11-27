'use client'

import { useState, type FormEvent } from 'react'
import type { OperationView } from '../../api/contract'
import { describeError, riotAmApi } from '../api-client'
import { FieldLabel, InlineError, Modal } from './Modal'

interface SubmitCodeDialogProps {
  operation: OperationView
  /** The new address was typed by the operator (the code arrives in their own inbox). */
  manualEmail: boolean
  onClose: () => void
  onSubmitted: (operation: OperationView) => void
}

const CODE_RE = /^[A-Za-z0-9]{4,12}$/

/** Collects a Riot verification code; the system types it into the open Riot window. Mount only while open. */
export function SubmitCodeDialog({ operation, manualEmail, onClose, onSubmitted }: SubmitCodeDialogProps) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const value = code.replace(/\s+/g, '')
    if (!CODE_RE.test(value)) {
      setError('Kod 4–12 harf veya rakamdan oluşmalı.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const result = await riotAmApi.submitCode(operation.id, { code: value })
      onSubmitted(result.operation)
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
      title="RIOT DOĞRULAMA KODU"
      description={
        manualEmail
          ? 'Riot’un gönderdiği kodu kendi gelen kutunuzdan (mevcut veya yeni adres) alıp girin; sistem kodu açık Riot penceresine yazar.'
          : 'Riot’un gönderdiği kodu girin; sistem kodu açık Riot penceresine yazar.'
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <div className="flex flex-col gap-1">
          <FieldLabel htmlFor="riot-am-code">Kod</FieldLabel>
          <input
            id="riot-am-code"
            className="pixel-input w-full"
            inputMode="numeric"
            autoComplete="one-time-code"
            spellCheck={false}
            maxLength={16}
            value={code}
            onChange={event => setCode(event.target.value)}
            aria-describedby={error ? 'riot-am-code-error' : undefined}
            style={{ textTransform: 'none', letterSpacing: '0.2em' }}
            autoFocus
          />
        </div>

        <InlineError id="riot-am-code-error" message={error} />

        <div className="flex gap-2">
          <button type="button" className="ghost-btn flex-1" onClick={onClose} disabled={busy}>
            VAZGEÇ
          </button>
          <button type="submit" className="flame-btn-small flex-1" disabled={busy} style={{ padding: '10px 14px' }}>
            {busy ? 'GİRİLİYOR…' : 'KODU GİR'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
