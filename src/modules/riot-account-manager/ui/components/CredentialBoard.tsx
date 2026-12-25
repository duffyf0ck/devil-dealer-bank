'use client'

import type { ReactNode } from 'react'
import { ArrowRight, Clock3, KeyRound, Mail, ShieldCheck } from 'lucide-react'
import type { AccountView, OperationView } from '../../api/contract'
import { CHANGE_MODE_LABELS } from '../../domain/change-mode'
import { riotAmApi } from '../api-client'
import type { PlannedChange } from '../planned-change'
import { CredentialField } from './CredentialField'

export const MAIL_DOMAIN = process.env.NEXT_PUBLIC_MAIL_DOMAIN ?? ''
/** Diğer formlarda da kullanılan standart şifre; panelin tarayıcı paketinde zaten vardır. */
export const STANDARD_PASSWORD = process.env.NEXT_PUBLIC_DEFAULT_PASSWORD ?? ''

interface CredentialBoxProps {
  /** `now`: hesapta bugün geçerli olan. `next`: işlemden sonra geçerli olacak. */
  when: 'now' | 'next'
  note: string
  headingLevel?: 'h3' | 'h4'
  children: ReactNode
}

/** "Şu an" düz yeşil, "İşlemden sonra" kesik sarı çerçeve: ayrım yalnız renge bırakılmaz. */
export function CredentialBox({ when, note, headingLevel: Heading = 'h3', children }: CredentialBoxProps) {
  const Icon = when === 'now' ? ShieldCheck : Clock3
  return (
    <section className="ram-box" data-when={when}>
      <header className="ram-box-head">
        <Heading><Icon size={16} aria-hidden="true" /> {when === 'now' ? 'Şu an' : 'İşlemden sonra'}</Heading>
        <p>{note}</p>
      </header>
      {children}
    </section>
  )
}

interface ItemProps {
  icon: ReactNode
  label: string
  value: string
  note?: string
  muted?: boolean
  /** Bu metnin satır sayısı kadar yer ayrılır: düğme üstüne gelince kutu uzayıp düğmeleri kaydırmasın. */
  reserve?: string | null
}

function Item({ icon, label, value, note, muted = false, reserve = null }: ItemProps) {
  return (
    <div className="ram-item" data-muted={muted || undefined}>
      <span className="ram-item-label">{icon} {label}</span>
      <div className="ram-item-row">
        <span className="ram-item-value" data-reserve={reserve?.replace('@', '\u200B@')}><span>{value}</span></span>
        {reserve ? <span className="ram-item-pad" aria-hidden="true" /> : null}
      </div>
      {note ? <span className="ram-item-note">{note}</span> : null}
    </div>
  )
}

const mailIcon = <Mail size={14} aria-hidden="true" />
const keyIcon = <KeyRound size={14} aria-hidden="true" />

interface PlannedItemsProps {
  plan: PlannedChange
  accountId: string
  /** Yeni bilgileri taşıyan açık işlem (agent'sız akış); yoksa null. */
  operation: Pick<OperationView, 'id' | 'revealableFields'> | null
}

/** Yeni e-posta ve yeni şifre satırları. */
export function PlannedItems({ plan, accountId, operation }: PlannedItemsProps) {
  const { email, password } = plan
  return (
    <>
      {email.kind === 'address' ? (
        <CredentialField
          key={`next-email:${email.address}`}
          stacked plain icon={mailIcon} label="Yeni e-posta" hint={email.address} available
          copyKey={`next-${accountId}-email`} fetchValue={async () => email.address}
          note={email.applied ? 'Riot’ta değişti, son doğrulama bekleniyor' : 'Kutu işlem sırasında açılır'}
        />
      ) : email.kind === 'ready' && operation?.revealableFields.includes('new_email') ? (
        <CredentialField
          key={`next-email:${operation.id}`}
          stacked icon={mailIcon} label="Yeni e-posta" hint={email.hint} available
          copyKey={`op-${operation.id}-new_email`}
          fetchValue={async () => (await riotAmApi.revealOperation(operation.id, { field: 'new_email' })).value}
          note={email.applied ? 'Riot’ta değişti, son doğrulama bekleniyor' : undefined}
        />
      ) : email.kind === 'ready' ? (
        <Item icon={mailIcon} label="Yeni e-posta" value={email.hint ?? 'hazır'} />
      ) : email.kind === 'already' ? (
        <Item icon={mailIcon} label="Yeni e-posta" value="Aynı kalır" note={`Zaten ${email.domain} adresinde`} muted />
      ) : email.kind === 'kept' ? (
        <Item icon={mailIcon} label="Yeni e-posta" value="Aynı kalır" note="Bu seçimde maile dokunulmaz" muted reserve={email.reserve} />
      ) : (
        <Item icon={mailIcon} label="Yeni e-posta" value="Henüz belli değil" note="İşlem sırasında üretilir ve burada görünür" muted />
      )}

      {password.kind === 'standard' ? (
        <CredentialField
          key="next-password:standard"
          stacked icon={keyIcon} label="Yeni şifre" hint={null} available
          copyKey={`next-${accountId}-password`} fetchValue={async () => STANDARD_PASSWORD}
          note="Ayarlardaki standart şifre"
        />
      ) : password.kind === 'ready' && operation?.revealableFields.includes('new_password') ? (
        <CredentialField
          key={`next-password:${operation.id}`}
          stacked icon={keyIcon} label="Yeni şifre" hint={null} available
          copyKey={`op-${operation.id}-new_password`}
          fetchValue={async () => (await riotAmApi.revealOperation(operation.id, { field: 'new_password' })).value}
          note={password.applied ? 'Riot’ta değişti, son doğrulama bekleniyor' : undefined}
        />
      ) : password.kind === 'ready' ? (
        <Item icon={keyIcon} label="Yeni şifre" value="Hazır" />
      ) : password.kind === 'server' ? (
        <Item icon={keyIcon} label="Yeni şifre" value="Sunucuda kayıtlı" note="RIOT_AM_TARGET_PASSWORD ayarındaki şifre" />
      ) : password.kind === 'missing' ? (
        <Item icon={keyIcon} label="Yeni şifre" value="Tanımlı değil" note="NEXT_PUBLIC_DEFAULT_PASSWORD ayarı boş; şifre değiştirilemez" />
      ) : password.kind === 'kept' ? (
        <Item icon={keyIcon} label="Yeni şifre" value="Aynı kalır" note="Bu seçimde şifreye dokunulmaz" muted />
      ) : (
        <Item icon={keyIcon} label="Yeni şifre" value="Henüz belli değil" note="İşlem sırasında üretilir ve burada görünür" muted />
      )}
    </>
  )
}

interface CredentialBoardProps {
  account: AccountView
  /** null: sistem durumu henüz bilinmiyor. */
  plan: PlannedChange | null
  operation: OperationView | null
}

function nextNote(plan: PlannedChange | null, operation: OperationView | null): string {
  const scope = plan?.mode ? CHANGE_MODE_LABELS[plan.mode] : null
  if (operation) {
    const state = operation.status === 'FAILED' ? 'İşlem tamamlanmadı' : 'İşlem sürüyor'
    return scope ? `${state} · ${scope}` : state
  }
  return scope ? `“${scope}” seçilirse` : 'Henüz uygulanmadı'
}

/** Hesabın bugünkü mail/şifresi ile işlemden sonra geçerli olacak mail/şifre yan yana. */
export function CredentialBoard({ account, plan, operation }: CredentialBoardProps) {
  return (
    <div className="ram-swap">
      <div className="ram-swap-grid">
        <CredentialBox when="now" note="Hesaba bununla girilir">
          <CredentialField
            key={`${account.id}:current_email:${account.updatedAt}`}
            stacked icon={mailIcon} label="Şu anki e-posta" hint={account.currentEmailHint} available={account.hasEmail}
            copyKey={`acc-${account.id}-email`}
            fetchValue={async () => (await riotAmApi.revealAccount(account.id, { field: 'current_email' })).value}
          />
          <CredentialField
            key={`${account.id}:current_password:${account.updatedAt}`}
            stacked icon={keyIcon} label="Şu anki şifre" hint={null} available={account.hasPassword}
            copyKey={`acc-${account.id}-password`}
            fetchValue={async () => (await riotAmApi.revealAccount(account.id, { field: 'current_password' })).value}
          />
        </CredentialBox>
        <ArrowRight className="ram-swap-arrow" size={20} aria-hidden="true" />
        <CredentialBox when="next" note={nextNote(plan, operation)}>
          {plan ? <PlannedItems plan={plan} accountId={account.id} operation={operation} /> : (
            <p className="ram-item-note" role="status">Sistem durumu bekleniyor…</p>
          )}
        </CredentialBox>
      </div>
    </div>
  )
}
