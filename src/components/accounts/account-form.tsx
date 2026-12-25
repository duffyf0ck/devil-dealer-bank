'use client'

import { useRef, useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import type { Account, Region, Tag } from '@/types'
import { RANKS, REGIONS } from '@/lib/constants'
import { formatProfit } from '@/lib/account-view'
import { addNote, mailNeedsPassword, type PasteResult } from '@/lib/paste-account'
import { Field, REQUIRED_MESSAGE, focusField } from '@/components/workspace/form-field'
import { PasteBox, PasteToggle } from './paste-box'
import { SkinPicker } from './skin-picker'
import { TagPicker } from './tag-editor'

/** Genel şifre yalnızca yerel `.env.local` dosyasında durur; kaynak koda yazılmaz. */
const DEFAULT_PASSWORD = process.env.NEXT_PUBLIC_DEFAULT_PASSWORD ?? ''

interface FormValues {
  account_code: string
  username: string
  password: string
  email: string
  email_password: string
  rank: string
  region: Region
  level: string
  vp_balance: string
  has_battlepass: boolean
  buy_price_usd: string
  sell_price_usd: string
  notes: string
}

function initialValues(account: Account | null, code: string): FormValues {
  return {
    account_code: account?.account_code ?? code,
    username: account?.username ?? '',
    password: account?.password ?? '',
    email: account?.email ?? '',
    email_password: account?.email_password ?? '',
    rank: account?.rank ?? 'Gold',
    region: account?.region ?? 'EU',
    level: String(account?.level ?? 1),
    vp_balance: String(account?.vp_balance ?? 0),
    has_battlepass: account?.has_battlepass ?? false,
    buy_price_usd: account ? String(account.buy_price_usd) : '',
    sell_price_usd: account ? String(account.sell_price_usd) : '',
    notes: account?.notes ?? '',
  }
}

/** Formdaki sırayla */
const REQUIRED = ['username', 'password', 'email', 'email_password', 'account_code'] as const
type RequiredKey = typeof REQUIRED[number]

interface AccountFormProps {
  /** null: yeni hesap */
  account: Account | null
  suggestedCode: string
  /** Yapıştırma kutusu açık başlasın */
  startPasting?: boolean
  /** Bu kullanıcı adı başka bir kartta varsa o kart */
  findCard: (username: string) => Account | undefined
  onOpenCard: (id: string) => void
  tags: Tag[]
  onCreateTag: (name: string) => Promise<Tag | null>
  onDirty: () => void
  onClose: () => void
  onSaved: (account: Account) => void
}

export function AccountForm({ account, suggestedCode, startPasting = false, findCard, onOpenCard, tags, onCreateTag, onDirty, onClose, onSaved }: AccountFormProps) {
  const [form, setForm] = useState(() => initialValues(account, suggestedCode))
  const [skins, setSkins] = useState(() => account?.skins.map(s => s.display_name) ?? [])
  const [tagIds, setTagIds] = useState(() => account?.tags.map(t => t.id) ?? [])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [checked, setChecked] = useState(false)
  const [pasting, setPasting] = useState(startPasting)
  /** Son yapıştırmanın doldurduğu alanların önceki değerleri; yeni metin eskisinin üstüne karışmasın */
  const beforePaste = useRef<Partial<FormValues>>({})

  const boxHasPassword = mailNeedsPassword(form.email)
  const isMissing = (key: RequiredKey) => !form[key].trim() && (key !== 'email_password' || boxHasPassword)
  const twin = account ? undefined : findCard(form.username)

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    onDirty()
    setForm(f => ({ ...f, [key]: value }))
  }
  const fillFromPaste = ({ fields: { level, note, ...fields } }: PasteResult) => {
    const clean = { ...form, ...beforePaste.current }
    const filled: Partial<FormValues> = { ...fields, ...level && { level: String(level) }, ...note && { notes: addNote(clean.notes, note) } }
    beforePaste.current = Object.fromEntries((Object.keys(filled) as (keyof FormValues)[]).map(key => [key, clean[key]]))
    onDirty()
    setForm({ ...clean, ...filled })
  }
  const text = (key: { [K in keyof FormValues]: FormValues[K] extends string ? K : never }[keyof FormValues], extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input className="pixel-input" value={form[key]} onChange={e => set(key, e.target.value as FormValues[typeof key])} autoComplete="off" spellCheck={false} name={key} {...extra} />
  )
  const requiredField = (label: string, key: RequiredKey, extra?: React.InputHTMLAttributes<HTMLInputElement>, action?: React.ReactNode) => {
    const invalid = checked && isMissing(key)
    return (
      <Field label={label} required error={invalid && REQUIRED_MESSAGE} errorId={`hata-${key}`} action={action}>
        {text(key, { 'aria-required': true, 'aria-invalid': invalid || undefined, 'aria-describedby': invalid ? `hata-${key}` : undefined, ...extra })}
      </Field>
    )
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const missing = REQUIRED.filter(isMissing)
    if (missing.length > 0) {
      setChecked(true)
      setError(missing.length === 1 ? 'Bir zorunlu alan boş.' : `${missing.length} zorunlu alan boş.`)
      focusField(e.currentTarget, missing[0])
      return
    }
    setError('')
    setSaving(true)
    try {
      const res = await fetch(account ? `/api/accounts/${account.id}` : '/api/accounts', {
        method: account ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          level: Number(form.level) || 1,
          vp_balance: Number(form.vp_balance) || 0,
          buy_price_usd: Number(form.buy_price_usd) || 0,
          sell_price_usd: Number(form.sell_price_usd) || 0,
          skins,
          tag_ids: tagIds,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setError(data?.error ?? `Kaydedilemedi (sunucu ${res.status})`)
        return
      }
      onSaved(data as Account)
    } catch {
      setError('Kaydedilemedi: panele bağlanılamadı. Bilgilerin formda duruyor, tekrar dene.')
    } finally {
      setSaving(false)
    }
  }

  const profit = Number(form.sell_price_usd) > 0 ? Number(form.sell_price_usd) - Number(form.buy_price_usd) : null

  return (
    <form className="ws-panel" onSubmit={submit} noValidate>
      <header className="ws-panel-head">
        <div>
          <h2>{account ? 'Hesabı düzenle' : 'Yeni hesap'}</h2>
          {account ? <p className="ws-sub">{account.username} · {account.account_code}</p> : null}
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Formu kapat" title="Kapat"><X size={15} aria-hidden="true" /></button>
      </header>

      <div className="ws-panel-body">
        <section>
          <h3>Giriş bilgileri</h3>
          <PasteToggle open={pasting} onToggle={() => { beforePaste.current = {}; setPasting(!pasting) }} />
          {pasting ? <PasteBox onResult={fillFromPaste} /> : null}
          <div className="ws-fields">
            {requiredField('Kullanıcı adı', 'username', undefined, twin ? (
              <span className="ws-paste-warn">{twin.account_code} kartında zaten var. <button type="button" className="ws-link" onClick={() => onOpenCard(twin.id)}>Kartı aç</button></span>
            ) : null)}
            {requiredField('Şifre', 'password', undefined, (
              DEFAULT_PASSWORD ? <button type="button" className="ws-link" onClick={() => set('password', DEFAULT_PASSWORD)}>Genel şifreyi yaz</button> : null
            ))}
            {requiredField('Mail', 'email', { inputMode: 'email' })}
            {boxHasPassword ? requiredField('Mail şifresi', 'email_password') : <Field label="Mail şifresi">{text('email_password', { placeholder: "Yopmail'de şifre yok" })}</Field>}
          </div>
        </section>

        <section>
          <h3>Kategoriler</h3>
          <div className="ws-fields">
            <Field label="Rank">
              <select className="pixel-input" value={form.rank} onChange={e => set('rank', e.target.value)}>
                {RANKS.some(r => r.value === form.rank) ? null : <option value={form.rank}>{form.rank}</option>}
                {RANKS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </Field>
            <Field label="Bölge">
              <select className="pixel-input" value={form.region} onChange={e => set('region', e.target.value as Region)}>
                {REGIONS.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </Field>
            {requiredField('Hesap kodu', 'account_code')}
            <Field label="Seviye">{text('level', { type: 'number', min: 1 })}</Field>
          </div>
          <div className="ws-field" role="group" aria-label="Etiketler">
            <span>Etiketler</span>
            <TagPicker tags={tags} selected={tagIds} onCreate={onCreateTag} onChange={ids => { onDirty(); setTagIds(ids) }} />
          </div>
        </section>

        <section>
          <h3>Fiyat {profit !== null ? <span className="ws-sub">kâr {formatProfit(profit)}</span> : null}</h3>
          <div className="ws-fields">
            <Field label="Alış ($)">{text('buy_price_usd', { type: 'number', min: 0, step: '0.01', placeholder: '0' })}</Field>
            <Field label="Satış ($)">{text('sell_price_usd', { type: 'number', min: 0, step: '0.01', placeholder: '0' })}</Field>
          </div>
        </section>

        <section>
          <h3>Skin ve ekler</h3>
          <SkinPicker selected={skins} onChange={next => { onDirty(); setSkins(next) }} />
          <div className="ws-fields">
            <Field label="VP">{text('vp_balance', { type: 'number', min: 0 })}</Field>
            <label className="ws-toggle">
              <input type="checkbox" checked={form.has_battlepass} onChange={e => set('has_battlepass', e.target.checked)} /> Battlepass var
            </label>
          </div>
        </section>

        <section>
          <Field label="Not">
            <textarea className="pixel-input" rows={3} value={form.notes} onChange={e => set('notes', e.target.value)} />
          </Field>
        </section>
      </div>

      <footer className="ws-panel-foot">
        {error ? <p className="ws-error" role="alert">{error}</p> : null}
        <button type="button" onClick={onClose} className="ghost-btn">Vazgeç</button>
        <button type="submit" disabled={saving} className="flame-btn-small">{saving ? 'Kaydediliyor' : account ? 'Değişiklikleri kaydet' : 'Hesabı ekle'}</button>
      </footer>
    </form>
  )
}
