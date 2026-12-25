'use client'

import { useCallback, useState } from 'react'
import { LogOut, ShieldCheck, UserRound } from 'lucide-react'
import type { AccountView } from '../api/contract'
import { describeError } from './api-client'
import { AccountDetails } from './components/AccountDetails'
import { AccountList } from './components/AccountList'
import { AddAccountForm } from './components/AddAccountForm'
import { LoginGate } from './components/LoginGate'
import { Notice } from './components/Modal'
import { ProviderHealth } from './components/ProviderHealth'
import { useAccounts } from './hooks/useAccounts'
import { useModuleHealth } from './hooks/useModuleHealth'
import { useOperationStream } from './hooks/useOperationStream'
import { useRiotAmSession } from './hooks/useRiotAmSession'
import { ReauthProvider } from './reauth-context'
import { formatDateTime, pickAutoSelection } from './view-model'

type FormState = { mode: 'create' } | { mode: 'edit'; account: AccountView } | null

interface RiotAccountManagerTabProps {
  /** Sunucuda `RIOT_AM_TARGET_PASSWORD` tanımlı mı? Değeri değil, yalnızca var olduğu bilgisi gelir. */
  serverPassword?: boolean
}

/** Dashboard tab `riot-accounts`: session gate + account management + operation workflow. */
export function RiotAccountManagerTab({ serverPassword = false }: RiotAccountManagerTabProps) {
  const sessionState = useRiotAmSession()
  const { session } = sessionState

  if (sessionState.loading) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true" aria-label="Riot Account Manager yükleniyor">
        <div className="skel-card" style={{ minHeight: 72 }}>
          <div className="skel-line" style={{ width: '35%' }} />
          <div className="skel-line" style={{ width: '60%' }} />
        </div>
        <div className="skel-card" style={{ minHeight: 220 }}>
          <div className="skel-line" style={{ width: '50%' }} />
          <div className="skel-line" style={{ width: '80%' }} />
        </div>
      </div>
    )
  }

  if (!session) {
    return (
      <Notice tone="var(--pink)" title="Oturum durumu alınamadı">
        {sessionState.error ? describeError(sessionState.error) : 'Bilinmeyen hata.'}{' '}
        <button type="button" className="ghost-btn" onClick={sessionState.refresh} style={{ marginLeft: 6 }}>
          Tekrar dene
        </button>
      </Notice>
    )
  }

  if (!session.authenticated) {
    return <LoginGate session={session} onLogin={sessionState.login} />
  }

  return (
    <ReauthProvider onSession={sessionState.applySession}>
      <Dashboard
        serverPassword={serverPassword}
        localMode={session.localMode}
        emailHint={session.emailHint}
        expiresAt={session.expiresAt}
        reauthValidUntil={session.reauthValidUntil}
        moduleErrors={session.moduleReady ? [] : session.moduleErrors}
        onLogout={sessionState.logout}
      />
    </ReauthProvider>
  )
}

interface DashboardProps {
  serverPassword: boolean
  /** Single-operator mode: no login, so no session expiry, reveal window or logout to show. */
  localMode: boolean
  emailHint: string | null
  expiresAt: string | null
  reauthValidUntil: string | null
  moduleErrors: string[]
  onLogout: () => Promise<void>
}

function Dashboard({ serverPassword, localMode, emailHint, expiresAt, reauthValidUntil, moduleErrors, onLogout }: DashboardProps) {
  const [signal, setSignal] = useState(0)
  const bump = useCallback(() => setSignal(value => value + 1), [])
  const accountsState = useAccounts(true, signal)
  const healthState = useModuleHealth(true)
  const streamStatus = useOperationStream({ enabled: true, onEvent: bump, onResync: bump })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(null)
  const [logoutError, setLogoutError] = useState<string | null>(null)
  const [loggingOut, setLoggingOut] = useState(false)

  // Derived during render: keeps the operator's pick while it exists, else the account with an open operation.
  const effectiveId = pickAutoSelection(accountsState.accounts, selectedId)
  const selected = accountsState.accounts.find(account => account.id === effectiveId) ?? null
  const providerIsMock = healthState.health?.provider ? healthState.health.provider.isMock : null

  const logout = async () => {
    setLoggingOut(true)
    setLogoutError(null)
    try {
      await onLogout()
    } catch (err) {
      setLogoutError(describeError(err))
      setLoggingOut(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {localMode ? null : (
        <>
          <div className="flex items-center gap-3 flex-wrap font-mono" style={{ fontSize: 11, color: 'var(--text-dim)' }}>
            <span className="flex items-center gap-1">
              <UserRound size={12} aria-hidden="true" /> {emailHint ?? 'operatör'}
            </span>
            <span style={{ color: 'var(--mid-fg)' }}>oturum bitişi {formatDateTime(expiresAt)}</span>
            {reauthValidUntil ? (
              <span className="flex items-center gap-1" style={{ color: 'var(--green)' }}>
                <ShieldCheck size={12} aria-hidden="true" /> görüntüleme izni {formatDateTime(reauthValidUntil)} saatine kadar
              </span>
            ) : null}
            <span style={{ flex: 1 }} />
            <button type="button" className="ghost-btn" onClick={logout} disabled={loggingOut}>
              <LogOut size={12} aria-hidden="true" /> {loggingOut ? 'Çıkılıyor…' : 'Çıkış'}
            </button>
          </div>
          {logoutError ? <Notice tone="var(--pink)">{logoutError}</Notice> : null}
        </>
      )}

      {moduleErrors.length > 0 ? (
        <Notice tone="var(--pink)" title="Modül hazır değil">
          Eksik veya geçersiz yapılandırma: {moduleErrors.join(', ')}
        </Notice>
      ) : null}

      <ProviderHealth
        health={healthState.health}
        loading={healthState.loading}
        refreshing={healthState.refreshing}
        error={healthState.error}
        streamStatus={streamStatus}
        onRefresh={healthState.refresh}
      />

      <div className="grid gap-4 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(280px,360px)_minmax(0,1fr)]" style={{ alignItems: 'start' }}>
        <AccountList
          accounts={accountsState.accounts}
          loading={accountsState.loading}
          refreshing={accountsState.refreshing}
          error={accountsState.error}
          selectedId={selected?.id ?? null}
          onSelect={setSelectedId}
          onAdd={() => setForm({ mode: 'create' })}
          onRefresh={accountsState.refresh}
        />

        {selected ? (
          <AccountDetails
            key={selected.id}
            account={selected}
            providerIsMock={providerIsMock}
            agentMode={healthState.health?.agentMode === true}
            modeKnown={healthState.health !== null}
            serverPassword={serverPassword}
            signal={signal}
            onEdit={account => setForm({ mode: 'edit', account })}
            onDeleted={() => {
              setSelectedId(null)
              accountsState.refresh()
            }}
            onAccountsChanged={accountsState.refresh}
          />
        ) : (
          <div className="empty">
            <div className="h">Hesap seçin</div>
            <div className="s">Ayrıntıları, kayıtlı bilgileri ve işlem akışını görmek için soldan bir hesap seçin.</div>
          </div>
        )}
      </div>

      {form ? (
        <AddAccountForm
          account={form.mode === 'edit' ? form.account : null}
          agentMode={healthState.health?.agentMode === true}
          modeKnown={healthState.health !== null}
          serverPassword={serverPassword}
          onClose={() => setForm(null)}
          onSaved={account => {
            setForm(null)
            setSelectedId(account.id)
            accountsState.refresh()
          }}
        />
      ) : null}
    </div>
  )
}

export default RiotAccountManagerTab
