'use client'

import { useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { Field, REQUIRED_MESSAGE, focusField } from '@/components/workspace/form-field'
import { mailNeedsPassword } from '@/lib/mail-domain'

const MAIL_DOMAIN = process.env.NEXT_PUBLIC_MAIL_DOMAIN || 'vinegarr.com'
/** Genel şifre yalnızca yerel `.env.local` dosyasında durur; kaynak koda yazılmaz. */
const DEFAULT_PASSWORD = process.env.NEXT_PUBLIC_DEFAULT_PASSWORD ?? ''
const EMPTY = { username: '', password: '', current_email: '', current_email_password: '', target_password: DEFAULT_PASSWORD, notes: '' }
type Values = typeof EMPTY

/** Formdaki sırayla */
const REQUIRED = ['username', 'password', 'current_email', 'current_email_password'] as const
type RequiredKey = typeof REQUIRED[number]
const FULL_ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

interface RawAccountFormProps {
  onClose: () => void
  onSaved: (username: string) => void
}

/** Agent kuyruğuna kayıt ekler. Stok kartı açmaz. */
export function RawAccountForm({ onClose, onSaved }: RawAccountFormProps) {
  const [form, setForm] = useState<Values>(EMPTY)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [checked, setChecked] = useState(false)

  const problemOf = (key: RequiredKey): string | false => {
    if (!form[key].trim()) {
      if (key === 'current_email_password' && !mailNeedsPassword(form.current_email)) return false
      return REQUIRED_MESSAGE
    }
    return key === 'current_email' && !FULL_ADDRESS.test(form.current_email.trim()) && 'Tam adres yaz (ör. ad@gmail.com); 2FA kodu bu adresten okunur'
  }
  const input = (key: keyof Values, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input className="pixel-input" value={form[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))} autoComplete="off" spellCheck={false} name={key} {...extra} />
  )
  const requiredField = (label: string, key: RequiredKey, extra?: React.InputHTMLAttributes<HTMLInputElement>) => {
    const problem = checked && problemOf(key)
    return (
      <Field label={label} required error={problem} errorId={`hata-${key}`}>
        {input(key, { 'aria-required': true, 'aria-invalid': problem ? true : undefined, 'aria-describedby': problem ? `hata-${key}` : undefined, ...extra })}
      </Field>
    )
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const wrong = REQUIRED.filter(problemOf)
    if (wrong.length > 0) {
      setChecked(true)
      setError(wrong.length === 1 ? 'Bir alan düzeltilmeli.' : `${wrong.length} alan düzeltilmeli.`)
      focusField(e.currentTarget, wrong[0])
      return
    }
    setError('')
    setSaving(true)
    try {
      const res = await fetch('/api/raw-accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, notes: form.notes || null }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        setError(data?.error ?? `Eklenemedi (sunucu ${res.status})`)
        return
      }
      onSaved(form.username.trim())
      setForm(EMPTY)
      setChecked(false)
    } catch {
      setError('Eklenemedi: panele bağlanılamadı. Bilgilerin formda duruyor, tekrar dene.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="ws-panel" onSubmit={submit} noValidate>
      <header className="ws-panel-head">
        <div>
          <h2>Kuyruğa ekle</h2>
          <p className="ws-sub">Stok kartı açmaz; kartı Hesaplar ekranından eklersin.</p>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Formu kapat" title="Kapat"><X size={15} aria-hidden="true" /></button>
      </header>
      <div className="ws-panel-body">
        <section>
          <h3>Mevcut bilgiler</h3>
          <div className="ws-fields">
            {requiredField('Riot kullanıcı adı', 'username')}
            {requiredField('Şifre', 'password')}
            {requiredField('Mail', 'current_email', { inputMode: 'email', placeholder: 'ad@gmail.com' })}
            {mailNeedsPassword(form.current_email) ? requiredField('Mail şifresi', 'current_email_password') : <Field label="Mail şifresi">{input('current_email_password', { placeholder: "Yopmail'de şifre yok" })}</Field>}
          </div>
        </section>
        <section>
          <h3>Yeni bilgiler</h3>
          <div className="ws-fields">
            <Field label="Yeni şifre">{input('target_password', { placeholder: DEFAULT_PASSWORD })}</Field>
            <div className="ws-field ws-field-wide"><span>Yeni mail</span><output className="ws-output">{form.username.trim() || 'kullanıcı'}@{MAIL_DOMAIN}</output></div>
          </div>
          <Field label="Not">
            <textarea className="pixel-input" rows={2} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
          </Field>
        </section>
      </div>
      <footer className="ws-panel-foot">
        {error ? <p className="ws-error" role="alert">{error}</p> : null}
        <button type="button" onClick={onClose} className="ghost-btn">Vazgeç</button>
        <button type="submit" disabled={saving} className="flame-btn-small">{saving ? 'Ekleniyor' : 'Kuyruğa ekle'}</button>
      </footer>
    </form>
  )
}
