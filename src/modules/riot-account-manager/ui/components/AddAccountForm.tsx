'use client'

import { useState, type FormEvent } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import {
  RIOT_REGIONS,
  type AccountView,
  type AddAccountRequest,
  type RiotRegion,
  type UpdateAccountRequest,
} from '../../api/contract'
import { describeError, riotAmApi } from '../api-client'
import { MAX_EMAIL_LENGTH, MAX_SECRET_LENGTH, MAX_USERNAME_LENGTH } from '../constants'
import { hasErrors, validateAccountForm, type AccountFormErrors } from '../view-model'
import { FieldLabel, InlineError, Modal, Notice } from './Modal'

interface AddAccountFormProps {
  /** Edit mode when an account is given. Mount only while open: state resets on every mount. */
  account: AccountView | null
  onClose: () => void
  onSaved: (account: AccountView) => void
}

export function AddAccountForm({ account, onClose, onSaved }: AddAccountFormProps) {
  const isEdit = account !== null
  const [riotUsername, setRiotUsername] = useState(account?.riotUsername ?? '')
  const [region, setRegion] = useState<string>(account?.region ?? 'EU')
  const [currentEmail, setCurrentEmail] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [currentEmailPassword, setCurrentEmailPassword] = useState('')
  const [clearEmail, setClearEmail] = useState(false)
  const [clearPassword, setClearPassword] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<AccountFormErrors>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const errors = validateAccountForm(
      { riotUsername, region, currentEmail: clearEmail ? '' : currentEmail, currentPassword: clearPassword ? '' : currentPassword },
      isEdit ? 'edit' : 'create',
    )
    setFieldErrors(errors)
    if (hasErrors(errors)) return

    const email = currentEmail.trim()
    setError(null)

    let save: () => Promise<{ account: AccountView }>
    if (account) {
      const body: UpdateAccountRequest = {}
      if (region !== account.region) body.region = region as RiotRegion
      if (clearEmail) body.currentEmail = null
      else if (email) body.currentEmail = email
      if (clearPassword) body.currentPassword = null
      else if (currentPassword) body.currentPassword = currentPassword
      if (currentEmailPassword) body.currentEmailPassword = currentEmailPassword
      if (Object.keys(body).length === 0) {
        setError('Kaydedilecek bir değişiklik yok.')
        return
      }
      save = () => riotAmApi.updateAccount(account.id, body)
    } else {
      const body: AddAccountRequest = { riotUsername: riotUsername.trim(), region: region as RiotRegion }
      if (email) body.currentEmail = email
      if (currentPassword) body.currentPassword = currentPassword
      if (currentEmailPassword) body.currentEmailPassword = currentEmailPassword
      save = () => riotAmApi.createAccount(body)
    }

    setBusy(true)
    try {
      const result = await save()
      setCurrentPassword('')
      setCurrentEmailPassword('')
      onSaved(result.account)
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
        if (!next) onClose()
      }}
      title={isEdit ? 'RIOT HESABINI DÜZENLE' : 'RIOT HESABI EKLE'}
      description={
        isEdit
          ? 'Boş bıraktığınız alanlar değişmez. Kayıtlı bilgiler sunucuda şifreli tutulur.'
          : 'Yalnızca size ait hesapları ekleyin. E-posta ve şifre isteğe bağlıdır; girilirse sunucuda AES-256-GCM ile şifrelenir.'
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <div className="grid gap-3" style={{ gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)' }}>
          <div className="flex flex-col gap-1">
            <FieldLabel htmlFor="riot-am-username">Riot kullanıcı adı *</FieldLabel>
            <input
              id="riot-am-username"
              className="pixel-input w-full"
              value={riotUsername}
              onChange={event => setRiotUsername(event.target.value)}
              maxLength={MAX_USERNAME_LENGTH}
              autoComplete="off"
              spellCheck={false}
              disabled={isEdit}
              aria-invalid={Boolean(fieldErrors.riotUsername)}
              aria-describedby={fieldErrors.riotUsername ? 'riot-am-username-error' : undefined}
              style={{ textTransform: 'none' }}
              required
            />
            <InlineError id="riot-am-username-error" message={fieldErrors.riotUsername} />
          </div>
          <div className="flex flex-col gap-1">
            <FieldLabel htmlFor="riot-am-region">Bölge</FieldLabel>
            <select
              id="riot-am-region"
              className="pixel-input w-full"
              value={region}
              onChange={event => setRegion(event.target.value)}
              aria-invalid={Boolean(fieldErrors.region)}
            >
              {RIOT_REGIONS.map(option => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <InlineError message={fieldErrors.region} />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <FieldLabel htmlFor="riot-am-email">{isEdit ? 'Yeni mevcut e-posta' : 'Mevcut e-posta'}</FieldLabel>
          <input
            id="riot-am-email"
            className="pixel-input w-full"
            type="email"
            inputMode="email"
            autoComplete="off"
            maxLength={MAX_EMAIL_LENGTH}
            value={currentEmail}
            onChange={event => setCurrentEmail(event.target.value)}
            disabled={clearEmail}
            placeholder={isEdit && account?.currentEmailHint ? account.currentEmailHint : 'isteğe bağlı'}
            aria-invalid={Boolean(fieldErrors.currentEmail)}
            aria-describedby={fieldErrors.currentEmail ? 'riot-am-email-error' : undefined}
            style={{ textTransform: 'none' }}
          />
          <InlineError id="riot-am-email-error" message={fieldErrors.currentEmail} />
          {isEdit && account?.hasEmail ? (
            <label className="flex items-center gap-2 font-mono" style={{ fontSize: 11, color: 'var(--text-dim)' }}>
              <input type="checkbox" checked={clearEmail} onChange={event => setClearEmail(event.target.checked)} />
              Kayıtlı e-postayı kaldır
            </label>
          ) : null}
        </div>

        <div className="flex flex-col gap-1">
          <FieldLabel htmlFor="riot-am-password">{isEdit ? 'Yeni mevcut şifre' : 'Mevcut şifre'}</FieldLabel>
          <div className="flex gap-2">
            <input
              id="riot-am-password"
              className="pixel-input w-full"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              maxLength={MAX_SECRET_LENGTH}
              value={currentPassword}
              onChange={event => setCurrentPassword(event.target.value)}
              disabled={clearPassword}
              placeholder="isteğe bağlı"
              aria-invalid={Boolean(fieldErrors.currentPassword)}
              style={{ textTransform: 'none' }}
            />
            <button
              type="button"
              className="icon-btn eye"
              style={{ height: 'auto', alignSelf: 'stretch', width: 44 }}
              onClick={() => setShowPassword(value => !value)}
              aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
              aria-pressed={showPassword}
            >
              {showPassword ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
            </button>
          </div>
          <InlineError message={fieldErrors.currentPassword} />
          {isEdit && account?.hasPassword ? (
            <label className="flex items-center gap-2 font-mono" style={{ fontSize: 11, color: 'var(--text-dim)' }}>
              <input type="checkbox" checked={clearPassword} onChange={event => setClearPassword(event.target.checked)} />
              Kayıtlı şifreyi kaldır
            </label>
          ) : null}
        </div>

        <div className="flex flex-col gap-1">
          <FieldLabel htmlFor="riot-am-mailpass">Mail şifresi (otomatik giriş · 2FA)</FieldLabel>
          <input
            id="riot-am-mailpass"
            className="pixel-input w-full"
            type="password"
            autoComplete="new-password"
            maxLength={MAX_SECRET_LENGTH}
            value={currentEmailPassword}
            onChange={event => setCurrentEmailPassword(event.target.value)}
            placeholder={isEdit ? 'değiştirmek için girin' : 'isteğe bağlı · Gmail uygulama şifresi'}
            style={{ textTransform: 'none' }}
          />
          <p className="font-mono" style={{ fontSize: 10, color: 'var(--text-dim)', lineHeight: 1.4 }}>
            Sistem giriş yaparken Riot&apos;un e-posta koduna buradan erişir. Gmail için normal şifre değil
            <strong> uygulama şifresi</strong> gerekir. Şifreli saklanır, hiçbir yere gösterilmez.
          </p>
        </div>

        {isEdit && account?.openOperationId ? (
          <Notice tone="var(--gold)">Hesapta açık bir işlem varken bilgiler değiştirilemez.</Notice>
        ) : null}

        <InlineError message={error} />

        <div className="flex gap-2" style={{ paddingTop: 4, borderTop: '1px dashed var(--border-dim)' }}>
          <button type="button" className="ghost-btn flex-1" onClick={onClose}>
            İPTAL
          </button>
          <button type="submit" className="flame-btn-small flex-1" disabled={busy} style={{ padding: '10px 14px' }}>
            {busy ? 'KAYDEDİLİYOR…' : isEdit ? 'GÜNCELLE' : 'KAYDET'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
