'use client'

import { useState } from 'react'
import { ChevronDown, ChevronRight, Loader2 } from 'lucide-react'
import type {
  AccountView,
  OperationAction,
  OperationDetailResponse,
  OperationRevealField,
  OperationView,
  SessionCheckView,
} from '../../api/contract'
import { describeError, riotAmApi, toApiError, type SimpleOperationAction } from '../api-client'
import { useAutoAdvance, useAutoAdvancePreference } from '../hooks/useAutoAdvance'
import {
  AUTO_STATUS_TEXT,
  REVEAL_FIELD_LABELS,
  SESSION_STATE_LABELS,
  SESSION_UNKNOWN_NOTICE,
  SESSION_VERIFICATION_NOTICE,
  actionKind,
  actionLabel,
  actionTone,
  codeRequestedFrom,
  formatDateTime,
  isAutoWaitError,
  operationGuidance,
  orderActions,
  usesManualEmail,
  type AutoPollAction,
} from '../view-model'
import { ApprovalDialog } from './ApprovalDialog'
import { ConfirmDialog } from './ConfirmDialog'
import { CredentialField } from './CredentialField'
import { MailboxMessages } from './MailboxMessages'
import { InlineError, Notice } from './Modal'
import { EventTimeline } from './OperationHistory'
import { ReconcileDialog } from './ReconcileDialog'
import { SetEmailDialog } from './SetEmailDialog'
import { SubmitCodeDialog } from './SubmitCodeDialog'
import { StatusStepper } from './StatusStepper'

type OpenDialog =
  | 'approve'
  | 'set-email'
  | 'submit-code'
  | 'reconcile'
  | 'cancel'
  | 'confirm-email-change'
  | 'confirm-password-change'
  | null

interface OperationPanelProps {
  account: AccountView
  detail: OperationDetailResponse
  refreshing: boolean
  providerIsMock: boolean | null
  /** Agent mode: sign-in is delegated to the agent process. */
  agentMode: boolean
  signal: number
  /** Local update with the action response (the SSE event refreshes everything else). */
  onOperation: (operation: OperationView) => void
  /** Something outside the operation may have changed (account list, history). */
  onChanged: () => void
}

const BUTTON_CLASS = {
  primary: 'flame-btn-small',
  neutral: 'ghost-btn',
  danger: 'bomba-btn-small',
} as const

/** Yeni e-posta ve yeni şifre üstteki “İşlemden sonra” kutusunda gösterilir (CredentialBoard). */
const SHOWN_ON_BOARD: readonly OperationRevealField[] = ['new_email', 'new_password']

export function OperationPanel({
  account,
  detail,
  refreshing,
  providerIsMock,
  agentMode,
  signal,
  onOperation,
  onChanged,
}: OperationPanelProps) {
  const { operation, events } = detail
  const [busyAction, setBusyAction] = useState<OperationAction | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<OpenDialog>(null)
  const [reportsVerification, setReportsVerification] = useState(false)
  const [sessionCheck, setSessionCheck] = useState<SessionCheckView | null>(null)
  const [showEvents, setShowEvents] = useState(false)
  const [autoAdvance, setAutoAdvance] = useAutoAdvancePreference()
  // Auto mode gave up on this operation (the panel is keyed by operation id, so this resets per operation).
  const [autoHalted, setAutoHalted] = useState(false)

  const actions = orderActions(operation.allowedActions)
  const manualEmail = usesManualEmail(operation)
  const otherFields = operation.revealableFields.filter(field => !SHOWN_ON_BOARD.includes(field))
  const guidance = operationGuidance(operation, manualEmail, agentMode)

  const applyResult = (next: OperationView) => {
    onOperation(next)
    onChanged()
  }

  /** `followUp`: the next automatic step, run right away when the server offers it. */
  const perform = async (
    action: OperationAction,
    call: () => Promise<OperationView>,
    followUp?: SimpleOperationAction,
  ): Promise<boolean> => {
    setBusyAction(action)
    setError(null)
    let next: OperationView | null = null
    let ok = false
    try {
      next = await call()
      applyResult(next)
      ok = true
    } catch (err) {
      setError(describeError(err))
      // The server may have moved the operation (e.g. session expiry → AUTHENTICATION_REQUIRED): resync.
      if (toApiError(err).status !== 0) onChanged()
    } finally {
      setBusyAction(null)
    }
    if (next && followUp) continueWith(next, followUp)
    return ok
  }

  const runDirect = (action: SimpleOperationAction, followUp?: SimpleOperationAction): Promise<boolean> =>
    perform(action, async () => (await riotAmApi.runAction(operation.id, action)).operation, followUp)

  /** Approval → e-mail form, e-mail confirmed → password form: the automatic chain. */
  const continueWith = (next: OperationView, step: SimpleOperationAction) => {
    if (!next.allowedActions.includes(step)) return
    // Registered with the auto mode so it never starts the same step a second time.
    if (step === 'auto-password-change') claimAutoStep(next, step)
    void runDirect(step)
  }

  const runCheckSession = (): Promise<boolean> =>
    perform('check-session', async () => {
      const result = await riotAmApi.checkSession(operation.id, { userReportsVerification: reportsVerification })
      setSessionCheck(result.session)
      setReportsVerification(false)
      return result.operation
    })

  /** One silent automatic attempt: no busy state; expected "not yet" answers are deliberately not errors. */
  const autoPoll = async (action: AutoPollAction) => {
    try {
      let next: OperationView
      if (action === 'check-session') {
        const result = await riotAmApi.checkSession(operation.id, { userReportsVerification: false })
        setSessionCheck(result.session)
        next = result.operation
      } else {
        next = (await riotAmApi.runAction(operation.id, action)).operation
      }
      if (next.version !== operation.version || next.status !== operation.status) {
        applyResult(next)
        if (action === 'confirm-email-change') continueWith(next, 'auto-password-change')
      }
    } catch (err) {
      // Expected while the operator has not signed in with the new credentials / Riot's mail has not arrived yet.
      if (isAutoWaitError(action, toApiError(err).code)) return
      throw err
    }
  }

  const { polling, claim: claimAutoStep } = useAutoAdvance({
    enabled: autoAdvance && !autoHalted,
    operation,
    providerIsMock,
    dialogOpen: dialog !== null,
    busy: busyAction !== null,
    codeRequested: codeRequestedFrom(events, operation),
    run: runDirect,
    poll: autoPoll,
    openDialog: setDialog,
    onHalt: failure => {
      setAutoHalted(true)
      if (failure !== null) setError(describeError(failure))
    },
  })

  const onActionClick = (action: OperationAction) => {
    switch (actionKind(action)) {
      case 'check-session':
        void runCheckSession()
        return
      case 'approve':
        setDialog('approve')
        return
      case 'set-email':
        setDialog('set-email')
        return
      case 'submit-code':
        setDialog('submit-code')
        return
      case 'reconcile':
        setDialog('reconcile')
        return
      case 'confirm':
        setDialog(action === 'cancel' ? 'cancel' : 'confirm-password-change')
        return
      case 'direct':
        // An operator-entered address has no inbox the system can check: ask for explicit confirmation.
        if (action === 'confirm-email-change' && manualEmail) {
          setDialog('confirm-email-change')
          return
        }
        void runDirect(action as SimpleOperationAction, action === 'confirm-email-change' ? 'auto-password-change' : undefined)
        return
    }
  }

  const closeDialogWith = (next: OperationView) => {
    setDialog(null)
    applyResult(next)
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 flex-wrap">
        <h3 className="section-head" style={{ paddingTop: 0 }}>
          Açık işlem
        </h3>
        <span className="font-mono" style={{ fontSize: 11, color: 'var(--mid-fg)' }}>
          deneme {operation.attempt}/{operation.maxAttempts} · başlangıç {formatDateTime(operation.startedAt)}
        </span>
        {refreshing ? <Loader2 size={12} className="animate-spin" aria-label="Güncelleniyor" style={{ color: 'var(--mid-fg)' }} /> : null}
      </div>

      <StatusStepper operation={operation} />

      <Notice tone={operation.status === 'FAILED' ? 'var(--pink)' : 'var(--purple)'} title={guidance.title}>
        {guidance.body}
      </Notice>

      <label className="flex items-center gap-2 font-mono" style={{ fontSize: 11, color: 'var(--text-dim)' }}>
        <input
          type="checkbox"
          checked={autoAdvance}
          onChange={event => {
            setAutoAdvance(event.target.checked)
            setAutoHalted(false)
          }}
        />
        Otomatik ilerle
      </label>

      {autoAdvance && autoHalted ? (
        <p className="font-mono" style={{ fontSize: 11, color: 'var(--gold)' }}>
          Otomatik ilerleme bu işlem için durduruldu; adımları düğmelerden sürdürebilirsiniz.
        </p>
      ) : null}

      {autoAdvance && !autoHalted && polling ? (
        <p className="font-mono" role="status" style={{ fontSize: 11, color: 'var(--mid-fg)' }}>
          {AUTO_STATUS_TEXT[polling]}
        </p>
      ) : null}

      {sessionCheck ? (
        <p className="font-mono" style={{ fontSize: 11, color: sessionCheck.state === 'AUTHENTICATED' ? 'var(--green)' : 'var(--gold)' }}>
          Son oturum kontrolü: {SESSION_STATE_LABELS[sessionCheck.state]} · {formatDateTime(sessionCheck.checkedAt)}
        </p>
      ) : null}

      {sessionCheck?.state === 'VERIFICATION_REQUIRED' ? (
        <Notice tone="var(--gold)" title="Riot doğrulama bekliyor">
          {SESSION_VERIFICATION_NOTICE}
        </Notice>
      ) : null}

      {sessionCheck?.state === 'UNKNOWN' ? (
        <Notice tone="var(--gold)" title="Riot sayfası tanınamadı">
          {SESSION_UNKNOWN_NOTICE}
        </Notice>
      ) : null}

      {otherFields.length > 0 ? (
        <div className="flex flex-col gap-1" style={{ border: '1px solid var(--border-dim)', borderRadius: 'var(--radius)', padding: '8px 10px' }}>
          {otherFields.map(field => (
            <CredentialField
              key={`${operation.id}:${field}`}
              label={REVEAL_FIELD_LABELS[field]}
              hint={null}
              available
              copyKey={`op-${operation.id}-${field}`}
              fetchValue={async () => (await riotAmApi.revealOperation(operation.id, { field })).value}
            />
          ))}
        </div>
      ) : null}

      {actions.length > 0 ? (
        <div className="flex flex-col gap-2">
          {actions.includes('check-session') ? (
            <label className="flex items-center gap-2 font-mono" style={{ fontSize: 11, color: 'var(--text-dim)' }}>
              <input
                type="checkbox"
                checked={reportsVerification}
                onChange={event => setReportsVerification(event.target.checked)}
              />
              Giriş yaptım; Riot ek doğrulama istiyor (e-posta kodu / 2FA)
            </label>
          ) : null}
          <div className="flex gap-2 flex-wrap" role="group" aria-label="İşlem adımları için eylemler">
            {actions.map(action => (
              <button
                key={action}
                type="button"
                className={BUTTON_CLASS[actionTone(action)]}
                onClick={() => onActionClick(action)}
                disabled={busyAction !== null}
                aria-busy={busyAction === action}
              >
                {busyAction === action ? <Loader2 size={12} className="animate-spin" aria-hidden="true" /> : null}
                {actionLabel(action, operation)}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <InlineError message={error} />

      {operation.mailboxId && !operation.isTerminal ? <MailboxMessages operationId={operation.id} signal={signal} /> : null}

      <div className="flex flex-col gap-2">
        <button
          type="button"
          className="ghost-btn"
          style={{ alignSelf: 'flex-start' }}
          onClick={() => setShowEvents(value => !value)}
          aria-expanded={showEvents}
          aria-controls={`riot-am-events-${operation.id}`}
        >
          {showEvents ? <ChevronDown size={12} aria-hidden="true" /> : <ChevronRight size={12} aria-hidden="true" />}
          Olaylar ({events.length})
        </button>
        {showEvents ? (
          <div id={`riot-am-events-${operation.id}`}>
            <EventTimeline events={events} />
          </div>
        ) : null}
      </div>

      {dialog === 'approve' ? (
        <ApprovalDialog
          account={account}
          operation={operation}
          providerIsMock={providerIsMock}
          manualEmail={manualEmail}
          onClose={() => setDialog(null)}
          onApproved={next => {
            closeDialogWith(next)
            continueWith(next, 'auto-email-change')
          }}
        />
      ) : null}
      {dialog === 'set-email' ? (
        <SetEmailDialog operation={operation} onClose={() => setDialog(null)} onSaved={closeDialogWith} />
      ) : null}
      {dialog === 'submit-code' ? (
        <SubmitCodeDialog
          operation={operation}
          manualEmail={manualEmail}
          onClose={() => setDialog(null)}
          onSubmitted={closeDialogWith}
        />
      ) : null}
      {dialog === 'confirm-email-change' ? (
        <ConfirmDialog
          title="E-posta değişikliğini onayla"
          confirmLabel="E-postayı değiştirdim"
          description={`Riot penceresinde hesabın e-postasını ${operation.newEmailHint ?? 'girdiğiniz adres'} olarak değiştirip Riot’un o adrese gönderdiği doğrulamayı tamamladıysanız onaylayın. Bu adresin gelen kutusu sistem tarafından kontrol edilemez.`}
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            const result = await riotAmApi.runAction(operation.id, 'confirm-email-change')
            closeDialogWith(result.operation)
            continueWith(result.operation, 'auto-password-change')
          }}
        />
      ) : null}
      {dialog === 'reconcile' ? (
        <ReconcileDialog operation={operation} onClose={() => setDialog(null)} onReconciled={closeDialogWith} />
      ) : null}
      {dialog === 'cancel' ? (
        <ConfirmDialog
          title="İşlemi iptal et"
          danger
          confirmLabel="İşlemi iptal et"
          description="Devam eden adımlar durdurulur ve bu işlem için geçici gizli veriler silinir. Riot hesabında zaten yaptığınız değişiklikler geri alınmaz."
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            const result = await riotAmApi.runAction(operation.id, 'cancel')
            closeDialogWith(result.operation)
          }}
        />
      ) : null}
      {dialog === 'confirm-password-change' ? (
        <ConfirmDialog
          title="Şifre değişikliğini onayla"
          confirmLabel="Şifreyi değiştirdim"
          description="Riot penceresinde şifreyi üretilen yeni şifreyle gerçekten değiştirdiyseniz onaylayın. Önceki şifre, son doğrulama tamamlanana kadar şifreli olarak saklanır."
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            const result = await riotAmApi.runAction(operation.id, 'confirm-password-change')
            closeDialogWith(result.operation)
          }}
        />
      ) : null}
    </div>
  )
}
