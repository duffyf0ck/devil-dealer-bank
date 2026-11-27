'use client'

import { useState, type FormEvent } from 'react'
import { LockKeyhole } from 'lucide-react'
import type { SessionView } from '../../api/contract'
import { describeError } from '../api-client'
import { MAX_EMAIL_LENGTH, MAX_SECRET_LENGTH } from '../constants'
import { FieldLabel, InlineError, Notice } from './Modal'

interface LoginGateProps {
  session: SessionView | null
  onLogin: (email: string, password: string) => Promise<unknown>
}

/** Operator sign-in for the module (Supabase Auth via POST /auth/login). */
export function LoginGate({ session, onLogin }: LoginGateProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    if (!email.trim() || !password) {
      setError('E-posta ve şifre zorunlu.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onLogin(email.trim(), password)
      setPassword('')
    } catch (err) {
      setPassword('')
      setError(describeError(err))
    } finally {
      setBusy(false)
    }
  }

  const moduleErrors = session && !session.moduleReady ? session.moduleErrors : []

  return (
    <section
      aria-labelledby="riot-am-login-title"
      style={{
        maxWidth: 420,
        margin: '24px auto 0',
        background: 'var(--card)',
        border: '1px solid var(--border)',
        borderRadius: 8,
        boxShadow: 'inset 2px 0 0 var(--purple)',
        padding: 20,
      }}
    >
      <div className="flex items-center gap-2" style={{ marginBottom: 12 }}>
        <LockKeyhole size={14} aria-hidden="true" style={{ color: 'var(--purple)' }} />
        <h2 id="riot-am-login-title" className="font-pixel" style={{ fontSize: 9, letterSpacing: '0.12em', color: 'var(--purple)' }}>
          OPERATÖR GİRİŞİ
        </h2>
      </div>
      <p className="font-mono" style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.6, marginBottom: 16 }}>
        Riot Account Manager’a erişmek için Supabase operatör hesabınızla giriş yapın. Oturum yalnızca bu modül için geçerlidir.
      </p>

      {moduleErrors.length > 0 ? (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="var(--pink)" title="MODÜL HAZIR DEĞİL">
            Eksik veya geçersiz yapılandırma:
            <ul style={{ marginTop: 4, paddingLeft: 16, listStyle: 'disc' }}>
              {moduleErrors.map(name => (
                <li key={name} style={{ color: 'var(--text)' }}>
                  {name}
                </li>
              ))}
            </ul>
          </Notice>
        </div>
      ) : null}

      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <div className="flex flex-col gap-1">
          <FieldLabel htmlFor="riot-am-login-email">E-posta</FieldLabel>
          <input
            id="riot-am-login-email"
            className="pixel-input w-full"
            type="email"
            autoComplete="username"
            inputMode="email"
            maxLength={MAX_EMAIL_LENGTH}
            value={email}
            onChange={event => setEmail(event.target.value)}
            style={{ textTransform: 'none' }}
            required
          />
        </div>
        <div className="flex flex-col gap-1">
          <FieldLabel htmlFor="riot-am-login-password">Şifre</FieldLabel>
          <input
            id="riot-am-login-password"
            className="pixel-input w-full"
            type="password"
            autoComplete="current-password"
            maxLength={MAX_SECRET_LENGTH}
            value={password}
            onChange={event => setPassword(event.target.value)}
            aria-describedby={error ? 'riot-am-login-error' : undefined}
            required
          />
        </div>
        <InlineError id="riot-am-login-error" message={error} />
        <button type="submit" className="flame-btn" style={{ padding: '10px 14px' }} disabled={busy}>
          {busy ? 'GİRİŞ YAPILIYOR…' : 'GİRİŞ YAP'}
        </button>
      </form>
    </section>
  )
}
