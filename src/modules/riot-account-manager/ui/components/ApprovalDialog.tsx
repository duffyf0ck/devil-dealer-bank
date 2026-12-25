'use client'

import { useState, type FormEvent } from 'react'
import { ArrowRight } from 'lucide-react'
import type { AccountView, OperationView } from '../../api/contract'
import { describeError, riotAmApi } from '../api-client'
import { confirmationMatches } from '../view-model'
import { CredentialField } from './CredentialField'
import { FieldLabel, InlineError, Modal, Notice } from './Modal'

interface ApprovalDialogProps {
  account: AccountView
  operation: OperationView
  /** null = provider health unknown. */
  providerIsMock: boolean | null
  /** The new address was typed by the operator: no provider mailbox, no inbox check. */
  manualEmail: boolean
  onClose: () => void
  onApproved: (operation: OperationView) => void
}

function ChangeRow({ label, from, to, head = false }: { label: string; from: string; to: string; head?: boolean }) {
  return (
    <div
      className="grid gap-2 items-center font-mono"
      style={{ gridTemplateColumns: '72px minmax(0,1fr) 16px minmax(0,1fr)', fontSize: 12 }}
    >
      <span style={{ color: 'var(--mid-fg)', fontSize: 11 }}>{label}</span>
      <span style={{ color: head ? '#4ADE80' : 'var(--text-dim)', fontWeight: head ? 600 : 400, overflowWrap: 'anywhere' }}>{from}</span>
      {head ? <span /> : <ArrowRight size={12} aria-label="değişecek" style={{ color: 'var(--gold)' }} />}
      <span style={{ color: head ? '#FBBF24' : 'var(--text)', fontWeight: head ? 600 : 400, overflowWrap: 'anywhere' }}>{to}</span>
    </div>
  )
}

/** Shows the planned changes and records explicit approval (typed Riot username). Mount only while open. */
export function ApprovalDialog({ account, operation, providerIsMock, manualEmail, onClose, onApproved }: ApprovalDialogProps) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const matches = confirmationMatches(typed, account.riotUsername)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!matches || busy) return
    setBusy(true)
    setError(null)
    try {
      const result = await riotAmApi.approve(operation.id, { confirmUsername: typed.trim() })
      onApproved(result.operation)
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
      title="Planlanan değişiklikler"
      description="Onay vermeden Riot hesabında hiçbir şey değişmez. Değişiklikleri Riot’un resmi sayfasında siz uygularsınız; sistem her adımı doğrulamadan başarılı saymaz."
    >
      <form onSubmit={submit} className="flex flex-col gap-3">
        <div
          className="flex flex-col gap-2"
          style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '10px 12px' }}
        >
          <div className="font-mono" style={{ fontSize: 12, color: 'var(--text)' }}>
            {account.riotUsername} <span style={{ color: 'var(--mid-fg)' }}>· {account.region}</span>
          </div>
          <ChangeRow label="" from="Şu an" to="İşlemden sonra" head />
          <ChangeRow label="E-posta" from={account.currentEmailHint ?? 'kayıtlı değil'} to={operation.newEmailHint ?? '—'} />
          <ChangeRow
            label="Şifre"
            from={account.hasPassword ? 'şu anki şifre' : 'kayıtlı değil'}
            to={operation.hasNewPassword ? 'yeni güçlü şifre' : 'henüz üretilmedi'}
          />
        </div>

        {operation.revealableFields.includes('new_email') ? (
          <CredentialField
            key={`approve-email-${operation.id}`}
            label="Yeni e-posta"
            hint={operation.newEmailHint}
            available
            copyKey={`approve-new-email-${operation.id}`}
            fetchValue={async () => (await riotAmApi.revealOperation(operation.id, { field: 'new_email' })).value}
          />
        ) : null}
        {operation.revealableFields.includes('new_password') ? (
          <CredentialField
            key={`approve-password-${operation.id}`}
            label="Yeni şifre"
            hint={null}
            available
            copyKey={`approve-new-password-${operation.id}`}
            fetchValue={async () => (await riotAmApi.revealOperation(operation.id, { field: 'new_password' })).value}
          />
        ) : null}

        <ol
          className="font-mono flex flex-col gap-1"
          style={{ fontSize: 11, color: 'var(--text-dim)', lineHeight: 1.6, listStyle: 'decimal', paddingLeft: 18 }}
        >
          <li>Onaydan hemen sonra sistem yeni e-postayı Riot penceresindeki forma girip gönderir (pencereden izleyebilirsiniz).</li>
          {manualEmail ? (
            <li>Riot kod isterse kod kendi adresinize gelir; “Riot kodunu gir” ile girersiniz. Değişikliği pencerede görünce siz onaylarsınız.</li>
          ) : (
            <li>Riot kod isterse “Riot kodunu gir” ile girersiniz. Sistem, Riot’tan gelen doğrulama e-postasını görmeden e-posta değişikliğini kabul etmez.</li>
          )}
          <li>E-posta onaylanınca sistem şifreyi de otomatik değiştirir; önceki şifre işlem bitene kadar şifreli saklanır.</li>
          <li>Son adımda izole oturum temizlenir; yeni bilgilerle siz giriş yaparsınız ve giriş doğrulanır.</li>
          <li>Form bulunamazsa ilgili adımı Riot penceresinde elle yapıp onaylayabilirsiniz.</li>
        </ol>

        {providerIsMock && !manualEmail ? (
          <Notice tone="var(--gold)" title="Mock sağlayıcı">
            Bu adres posta alamaz; sunucu onayı reddedecek. Gerçek bir e-posta sağlayıcısı yapılandırılmalı.
          </Notice>
        ) : null}

        <div className="flex flex-col gap-1">
          <FieldLabel htmlFor="riot-am-approve-username">
            Onaylamak için Riot kullanıcı adını yazın:{' '}
            <span style={{ color: 'var(--text)', textTransform: 'none' }}>{account.riotUsername}</span>
          </FieldLabel>
          <input
            id="riot-am-approve-username"
            className="pixel-input w-full"
            value={typed}
            onChange={event => setTyped(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            style={{ textTransform: 'none' }}
            autoFocus
          />
        </div>

        <InlineError message={error} />

        <div className="flex gap-2">
          <button type="button" className="ghost-btn flex-1" onClick={onClose} disabled={busy}>
            Vazgeç
          </button>
          <button type="submit" className="flame-btn-small flex-1" disabled={!matches || busy} style={{ padding: '10px 14px' }}>
            {busy ? 'Onaylanıyor…' : 'Değişiklikleri onayla'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
