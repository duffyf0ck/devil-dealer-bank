'use client'

import { useState, type FormEvent } from 'react'
import type { SessionView } from '../../api/contract'
import { describeError, riotAmApi } from '../api-client'
import { FieldLabel, InlineError, Modal } from './Modal'

interface ReauthDialogProps {
  open: boolean
  onCancel: () => void
  onSuccess: (session: SessionView) => void
}

/** Re-enter the operator password to open the short reveal window (POST /auth/reauth). */
export function ReauthDialog({ open, onCancel, onSuccess }: ReauthDialogProps) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const close = () => {
    setPassword('')
    setError(null)
    onCancel()
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!password || busy) return
    setBusy(true)
    setError(null)
    try {
      const session = await riotAmApi.reauth({ password })
      setPassword('')
      onSuccess(session)
    } catch (err) {
      setError(describeError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={next => {
        if (!next) close()
      }}
      title="KİMLİK DOĞRULAMA"
      accent="var(--gold)"
      description="Gizli bilgileri görüntülemek veya kopyalamak için operatör şifrenizi yeniden girin. Doğrulama kısa bir süre geçerlidir."
    >
      <form onSubmit={submit} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <FieldLabel htmlFor="riot-am-reauth-password">Operatör şifresi</FieldLabel>
          <input
            id="riot-am-reauth-password"
            className="pixel-input w-full"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={event => setPassword(event.target.value)}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'riot-am-reauth-error' : undefined}
            autoFocus
            required
          />
        </div>
        <InlineError id="riot-am-reauth-error" message={error} />
        <div className="flex gap-2">
          <button type="button" className="ghost-btn flex-1" onClick={close}>
            VAZGEÇ
          </button>
          <button type="submit" className="flame-btn-small flex-1" disabled={busy || !password}>
            {busy ? 'DOĞRULANIYOR…' : 'DOĞRULA'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
