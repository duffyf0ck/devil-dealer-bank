'use client'

import { useRef, useState } from 'react'
import { KeyRound, Loader2, Mail, Pencil, Trash2, Zap } from 'lucide-react'
import type { AccountView, OperationView } from '../../api/contract'
import { describeError, riotAmApi, toApiError } from '../api-client'
import { CHANGE_MODE_LABELS, CHANGE_MODES, type ChangeMode } from '../../domain/change-mode'
import { useAccountOperations, useOperation } from '../hooks/useOperation'
import {
  ACCOUNT_STATUS_LABELS,
  ACCOUNT_STATUS_TONES,
  STATUS_LABELS,
  STATUS_TONES,
  createIdempotencyKey,
  formatDateTime,
  operationGuidance,
} from '../view-model'
import { ConfirmDialog } from './ConfirmDialog'
import { CredentialField } from './CredentialField'
import { InlineError, Notice, Pill } from './Modal'
import { OperationHistory } from './OperationHistory'
import { ChangeHistory } from './ChangeHistory'
import { OperationPanel } from './OperationPanel'

interface AccountDetailsProps {
  /** Parent must key this component by account id so per-account state resets. */
  account: AccountView
  providerIsMock: boolean | null
  /** Agent mode: sign-in is delegated to the agent process. */
  agentMode: boolean
  signal: number
  onEdit: (account: AccountView) => void
  onDeleted: (accountId: string) => void
  onAccountsChanged: () => void
}

function MetaItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col" style={{ minWidth: 0 }}>
      <span className="font-mono" style={{ fontSize: 12, color: 'var(--mid-fg)' }}>
        {label}
      </span>
      <span className="font-mono" style={{ fontSize: 12, color: 'var(--text-dim)' }}>
        {value}
      </span>
    </div>
  )
}

function LastOperationSummary({ operation }: { operation: OperationView }) {
  const guidance = operationGuidance(operation)
  return (
    <div
      className="flex flex-col gap-1"
      style={{ border: '1px solid var(--border-dim)', borderRadius: 'var(--radius)', padding: '8px 10px' }}
    >
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-mono" style={{ fontSize: 11, color: 'var(--mid-fg)' }}>
          Son işlem
        </span>
        <Pill tone={STATUS_TONES[operation.status]}>{STATUS_LABELS[operation.status]}</Pill>
        <span className="font-mono" style={{ fontSize: 11, color: 'var(--mid-fg)' }}>
          {formatDateTime(operation.finishedAt ?? operation.updatedAt)}
        </span>
      </div>
      <p className="font-mono" style={{ fontSize: 11, color: 'var(--text-dim)', lineHeight: 1.6 }}>
        {guidance.body}
      </p>
    </div>
  )
}

const DELETE_DESCRIPTION =
  'Hesap, kayıtlı şifreli bilgileri ve işlem geçmişi kalıcı olarak silinir. Bu işlem geri alınamaz; Riot hesabının kendisi etkilenmez.'

export function AccountDetails({ account, providerIsMock, agentMode, signal, onEdit, onDeleted, onAccountsChanged }: AccountDetailsProps) {
  const operationState = useOperation(account.openOperationId, signal)
  const history = useAccountOperations(account.id, signal)
  const [startingMode, setStartingMode] = useState<ChangeMode | null>(null)
  const [startError, setStartError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  // Reused across retries of the same start intent so a lost response cannot create a second operation.
  const pendingStartKey = useRef<Partial<Record<ChangeMode, string>>>({})

  const refreshAll = () => {
    onAccountsChanged()
    history.refresh()
  }

  const startOperation = async (mode: ChangeMode) => {
    if (startingMode !== null) return
    const keys = pendingStartKey.current
    keys[mode] ??= createIdempotencyKey()
    setStartingMode(mode)
    setStartError(null)
    try {
      await riotAmApi.startOperation(account.id, { idempotencyKey: keys[mode] as string, mode })
      delete keys[mode]
      refreshAll()
    } catch (err) {
      if (toApiError(err).code !== 'NETWORK_ERROR') delete keys[mode]
      setStartError(describeError(err))
      refreshAll()
    } finally {
      setStartingMode(null)
    }
  }

  const detail = operationState.detail
  const lastOperation = history.operations[0] ?? null
  const busy = account.openOperationId !== null

  return (
    <article
      aria-labelledby="riot-am-account-title"
      className="flex flex-col gap-4"
      style={{
        background: 'var(--card)',
        border: '1px solid var(--border)',
        borderRadius: 6,
        padding: 16,
        minWidth: 0,
      }}
    >
      <header className="flex items-start gap-2 flex-wrap">
        <div className="flex flex-col gap-1" style={{ minWidth: 0, flex: 1 }}>
          <h2
            id="riot-am-account-title"
            className="font-mono"
            style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)', overflowWrap: 'anywhere' }}
          >
            {account.riotUsername}{' '}
            <span style={{ fontSize: 11, color: 'var(--mid-fg)', fontWeight: 500 }}>{account.region}</span>
          </h2>
          <div>
            <Pill tone={ACCOUNT_STATUS_TONES[account.lastKnownStatus]}>{ACCOUNT_STATUS_LABELS[account.lastKnownStatus]}</Pill>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className="ghost-btn"
            onClick={() => onEdit(account)}
            disabled={busy}
            title={busy ? 'Açık işlem varken düzenlenemez' : 'Düzenle'}
          >
            <Pencil size={12} aria-hidden="true" /> Düzenle
          </button>
          <button
            type="button"
            className="ghost-btn ghost-btn-pink"
            onClick={() => setConfirmDelete(true)}
            title={busy ? 'Açık işlem hesapla birlikte iptal edilir (onaya ulaşmadıysa)' : 'Sil'}
          >
            <Trash2 size={12} aria-hidden="true" /> Sil
          </button>
        </div>
      </header>

      <section aria-label="Kayıtlı bilgiler" className="flex flex-col gap-1">
        <CredentialField
          key={`${account.id}:current_email:${account.updatedAt}`}
          label="E-posta"
          hint={account.currentEmailHint}
          available={account.hasEmail}
          copyKey={`acc-${account.id}-email`}
          fetchValue={async () => (await riotAmApi.revealAccount(account.id, { field: 'current_email' })).value}
        />
        <CredentialField
          key={`${account.id}:current_password:${account.updatedAt}`}
          label="Şifre"
          hint={null}
          available={account.hasPassword}
          copyKey={`acc-${account.id}-password`}
          fetchValue={async () => (await riotAmApi.revealAccount(account.id, { field: 'current_password' })).value}
        />
      </section>

      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
        <MetaItem label="Son başarılı işlem" value={formatDateTime(account.lastSuccessAt)} />
        <MetaItem label="Eklendi" value={formatDateTime(account.createdAt)} />
        <MetaItem label="Güncellendi" value={formatDateTime(account.updatedAt)} />
      </div>

      <div className="divider" style={{ margin: 0 }} />

      {account.openOperationId ? (
        operationState.loading ? (
          <div className="skel-card" style={{ minHeight: 160 }} aria-busy="true" aria-label="İşlem yükleniyor">
            <div className="skel-line" style={{ width: '40%' }} />
            <div className="skel-line" style={{ width: '90%' }} />
            <div className="skel-line" style={{ width: '70%' }} />
          </div>
        ) : detail && detail.operation.id === account.openOperationId ? (
          <OperationPanel
            key={detail.operation.id}
            account={account}
            detail={detail}
            refreshing={operationState.refreshing}
            providerIsMock={providerIsMock}
            agentMode={agentMode}
            signal={signal}
            onOperation={operationState.applyOperation}
            onChanged={refreshAll}
          />
        ) : (
          <Notice tone="var(--pink)" title="İşlem alınamadı">
            {operationState.error ? describeError(operationState.error) : 'İşlem bilgisi yüklenemedi.'}{' '}
            <button type="button" className="ghost-btn" onClick={operationState.refresh} style={{ marginLeft: 6 }}>
              Tekrar dene
            </button>
          </Notice>
        )
      ) : (
        <section aria-label="Yeni işlem" className="flex flex-col gap-2">
          {lastOperation ? <LastOperationSummary operation={lastOperation} /> : null}
          <p className="font-mono" style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.6 }}>
            {agentMode
              ? 'Yeni işlem: kapsamı seçin. Giriş agent tarafından otomatik yapılır (şifre + e-posta 2FA kodu), captcha çıkarsa agent penceresinde çözülür; seçilen değişiklik (yalnız şifre, yalnız mail ya da ikisi) Riot’ta uygulanır.'
              : 'Yeni işlem: kapsamı seçin. Resmi Riot sayfası izole bir pencerede açılır, siz giriş yaparsınız; seçilen değişiklikleri Riot’ta siz uygularsınız.'}
          </p>
          <div className="flex gap-2 flex-wrap">
            {CHANGE_MODES.map(mode => {
              const Icon = mode === 'password' ? KeyRound : mode === 'email' ? Mail : Zap
              const active = startingMode === mode
              return (
                <button key={mode} type="button" className={mode === 'both' ? 'flame-btn-small' : 'ghost-btn'}
                  onClick={() => void startOperation(mode)} disabled={startingMode !== null}
                  title={`RAM: ${CHANGE_MODE_LABELS[mode].toLocaleLowerCase('tr')}`}>
                  {active ? <Loader2 size={12} className="animate-spin" aria-hidden="true" /> : <Icon size={12} aria-hidden="true" />}
                  {CHANGE_MODE_LABELS[mode]}
                </button>
              )
            })}
          </div>
          <InlineError message={startError} />
        </section>
      )}

      <div className="divider" style={{ margin: 0 }} />

      <OperationHistory operations={history.operations} loading={history.loading} error={history.error} />

      <ChangeHistory username={account.riotUsername} signal={signal} />

      {confirmDelete ? (
        <ConfirmDialog
          title="Hesabı sil"
          danger
          requireText={account.riotUsername}
          confirmLabel="Kalıcı olarak sil"
          description={
            busy
              ? `${DELETE_DESCRIPTION} Açık işlem henüz onay aşamasına gelmediyse hesapla birlikte iptal edilir; Riot’ta bir değişiklik başlamışsa sunucu silmeyi reddeder.`
              : DELETE_DESCRIPTION
          }
          onClose={() => setConfirmDelete(false)}
          onConfirm={async () => {
            await riotAmApi.deleteAccount(account.id, { confirmUsername: account.riotUsername })
            setConfirmDelete(false)
            onDeleted(account.id)
          }}
        />
      ) : null}
    </article>
  )
}
