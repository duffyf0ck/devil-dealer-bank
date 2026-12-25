'use client'

import { useRef, useState } from 'react'
import { KeyRound, Loader2, Mail, Pencil, Trash2, Zap } from 'lucide-react'
import type { AccountView, OperationView } from '../../api/contract'
import { describeError, riotAmApi, toApiError } from '../api-client'
import { CHANGE_MODE_LABELS, CHANGE_MODES, type ChangeMode } from '../../domain/change-mode'
import { useChangeHistory } from '../hooks/useChangeHistory'
import { useAccountOperations, useOperation } from '../hooks/useOperation'
import { entryOfOperation, plannedChange } from '../planned-change'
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
import { CredentialBoard, MAIL_DOMAIN, STANDARD_PASSWORD } from './CredentialBoard'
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
  /** Sistem durumu okundu mu? Okunmadan `agentMode` bilinmez. */
  modeKnown: boolean
  /** Sunucuda standart şifrenin yerine geçen ayrı bir hedef şifre tanımlı. */
  serverPassword: boolean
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

/** Düğmenin altındaki satır: basmadan önce neyin aynı kalacağı görünsün. */
const SCOPE_EFFECT: Readonly<Record<ChangeMode, string>> = {
  password: 'Mail aynı kalır',
  email: 'Şifre aynı kalır',
  both: 'İkisi de değişir',
}

const DELETE_DESCRIPTION =
  'Hesap, kayıtlı şifreli bilgileri ve işlem geçmişi kalıcı olarak silinir. Bu işlem geri alınamaz; Riot hesabının kendisi etkilenmez.'

export function AccountDetails({
  account, providerIsMock, agentMode, modeKnown, serverPassword, signal, onEdit, onDeleted, onAccountsChanged,
}: AccountDetailsProps) {
  const operationState = useOperation(account.openOperationId, signal)
  const history = useAccountOperations(account.id, signal)
  const changes = useChangeHistory(account.riotUsername, signal)
  const [previewMode, setPreviewMode] = useState<ChangeMode | null>(null)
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
  const openOperation = detail && detail.operation.id === account.openOperationId ? detail.operation : null
  const plan = modeKnown
    ? plannedChange({
        account,
        agentMode,
        mailDomain: MAIL_DOMAIN,
        hasStandardPassword: STANDARD_PASSWORD !== '',
        serverPassword,
        operation: openOperation,
        entry: entryOfOperation(changes.entries, openOperation),
        previewMode: busy ? null : startingMode ?? previewMode,
      })
    : null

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

      <CredentialBoard account={account} plan={plan} operation={openOperation} />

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
        <section aria-labelledby="riot-am-new-operation" className="flex flex-col gap-2">
          <h3 id="riot-am-new-operation" className="section-head" style={{ paddingTop: 0 }}>Neyi değiştirelim?</h3>
          <div className="ram-scope" role="group" aria-labelledby="riot-am-new-operation">
            {CHANGE_MODES.map(mode => {
              const Icon = mode === 'password' ? KeyRound : mode === 'email' ? Mail : Zap
              return (
                <button key={mode} type="button" data-main={mode === 'both' || undefined}
                  onClick={() => void startOperation(mode)} disabled={startingMode !== null}
                  onPointerEnter={event => { if (event.pointerType === 'mouse') setPreviewMode(mode) }} onPointerLeave={() => setPreviewMode(null)}
                  onFocus={() => setPreviewMode(mode)} onBlur={() => setPreviewMode(null)}>
                  {startingMode === mode
                    ? <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                    : <Icon size={16} aria-hidden="true" />}
                  <span>{CHANGE_MODE_LABELS[mode]}</span>
                  <small>{SCOPE_EFFECT[mode]}</small>
                </button>
              )
            })}
          </div>
          <p className="font-mono" style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.6 }}>
            {agentMode
              ? 'Düğmeye basınca işlem hemen başlar. Girişi RAM Agent yapar (şifre + e-posta kodu); captcha çıkarsa onun penceresinde çözülür.'
              : 'Düğmeye basınca işlem başlar. Resmi Riot sayfası ayrı bir pencerede açılır, girişi ve değişikliği siz yaparsınız.'}
          </p>
          <InlineError message={startError} />
          {lastOperation ? <LastOperationSummary operation={lastOperation} /> : null}
        </section>
      )}

      <div className="divider" style={{ margin: 0 }} />

      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
        <MetaItem label="Son başarılı işlem" value={formatDateTime(account.lastSuccessAt)} />
        <MetaItem label="Eklendi" value={formatDateTime(account.createdAt)} />
        <MetaItem label="Güncellendi" value={formatDateTime(account.updatedAt)} />
      </div>

      <OperationHistory operations={history.operations} loading={history.loading} error={history.error} />

      <ChangeHistory entries={changes.entries} failed={changes.failed} onReload={changes.reload} />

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
