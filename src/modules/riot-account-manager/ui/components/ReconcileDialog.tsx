'use client'

import { useState, type FormEvent } from 'react'
import type { OperationView, ReconcileRequest } from '../../api/contract'
import { describeError, riotAmApi } from '../api-client'
import { MAX_RECONCILE_NOTE_LENGTH } from '../constants'
import { clampNote } from '../view-model'
import { FieldLabel, InlineError, Modal, Notice } from './Modal'

type ChangeState = ReconcileRequest['emailState']

interface ReconcileDialogProps {
  operation: OperationView
  onClose: () => void
  onReconciled: (operation: OperationView) => void
}

function StateChoice({
  name,
  legend,
  value,
  onChange,
}: {
  name: string
  legend: string
  value: ChangeState | null
  onChange: (value: ChangeState) => void
}) {
  return (
    <fieldset className="flex flex-col gap-1" style={{ border: 'none', padding: 0, margin: 0 }}>
      <legend
        className="font-mono"
        style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.1em', color: 'var(--mid-fg)', textTransform: 'uppercase', marginBottom: 4 }}
      >
        {legend}
      </legend>
      <div className="flex gap-2 flex-wrap">
        {(['changed', 'unchanged'] as const).map(option => (
          <label
            key={option}
            className="flex items-center gap-2 font-mono"
            style={{
              fontSize: 12,
              color: value === option ? 'var(--text)' : 'var(--text-dim)',
              border: `1px solid ${value === option ? 'var(--purple)' : 'var(--border)'}`,
              borderRadius: 'var(--radius)',
              padding: '8px 10px',
              cursor: 'pointer',
            }}
          >
            <input type="radio" name={name} value={option} checked={value === option} onChange={() => onChange(option)} />
            {option === 'changed' ? 'Riot’ta değişti' : 'Değişmedi'}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Declares the real Riot state after an uncertain outcome. Mount only while open. */
export function ReconcileDialog({ operation, onClose, onReconciled }: ReconcileDialogProps) {
  const [emailState, setEmailState] = useState<ChangeState | null>(null)
  const [passwordState, setPasswordState] = useState<ChangeState | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ready = emailState !== null && passwordState !== null

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!emailState || !passwordState || busy) return
    setBusy(true)
    setError(null)
    try {
      const body: ReconcileRequest = { emailState, passwordState }
      if (note.trim()) body.note = note.trim()
      const result = await riotAmApi.reconcile(operation.id, body)
      onReconciled(result.operation)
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
      title="DURUMU UZLAŞTIR"
      accent="var(--gold)"
      description="İşlemin sonucu kesin değil. Riot’un resmi hesap sayfasında e-posta ve şifrenin gerçekten değişip değişmediğini kontrol edip aşağıda bildirin. Kayıtlar bu bildirime göre güncellenir; işlem otomatik olarak tekrarlanmaz."
    >
      <form onSubmit={submit} className="flex flex-col gap-3">
        <StateChoice name="riot-am-reconcile-email" legend="Hesabın e-postası" value={emailState} onChange={setEmailState} />
        <StateChoice name="riot-am-reconcile-password" legend="Hesabın şifresi" value={passwordState} onChange={setPasswordState} />
        {passwordState === 'changed' && !operation.hasNewPassword ? (
          <Notice tone="var(--pink)">
            Bu işlem için kayıtlı yeni şifre yok. Şifre gerçekten değiştiyse yeni şifreyi hesap düzenleme ekranından girin.
          </Notice>
        ) : null}
        <div className="flex flex-col gap-1">
          <FieldLabel htmlFor="riot-am-reconcile-note">Not (isteğe bağlı, şifre yazmayın)</FieldLabel>
          <textarea
            id="riot-am-reconcile-note"
            className="pixel-input w-full resize-none"
            value={note}
            maxLength={MAX_RECONCILE_NOTE_LENGTH}
            onChange={event => setNote(clampNote(event.target.value))}
            style={{ minHeight: 60, fontFamily: 'var(--font-mono)', fontSize: 12, textTransform: 'none', padding: '9px 12px' }}
          />
        </div>
        <InlineError message={error} />
        <div className="flex gap-2">
          <button type="button" className="ghost-btn flex-1" onClick={onClose} disabled={busy}>
            VAZGEÇ
          </button>
          <button type="submit" className="flame-btn-small flex-1" disabled={!ready || busy} style={{ padding: '10px 14px' }}>
            {busy ? 'KAYDEDİLİYOR…' : 'DURUMU KAYDET'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
