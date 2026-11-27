'use client'

import { useState, useEffect } from 'react'
import { X } from 'lucide-react'
import { RANKS, REGIONS } from '@/lib/constants'
import { Account, Tag } from '@/types'
import { cn } from '@/lib/utils'
import { SkinPicker } from './skin-picker'

interface AddAccountModalProps {
  open: boolean
  onClose: () => void
  onSaved: () => void
  editAccount?: Account   // if set → edit mode
}

const EMPTY_FORM = {
  account_code:  '',
  username:      '',
  password:      '',
  email:         '',
  email_password:'',
  rank:          'Gold',
  region:        'EU' as const,
  level:         '1',
  vp_balance:    '0',
  has_battlepass:false,
  buy_price_usd: '',
  sell_price_usd:'',
  notes:         '',
}

function accountToForm(a: Account) {
  return {
    account_code:  a.account_code,
    username:      a.username,
    password:      a.password,
    email:         a.email,
    email_password:a.email_password,
    rank:          a.rank,
    region:        a.region as typeof EMPTY_FORM.region,
    level:         String(a.level),
    vp_balance:    String(a.vp_balance),
    has_battlepass:a.has_battlepass,
    buy_price_usd: String(a.buy_price_usd),
    sell_price_usd:String(a.sell_price_usd),
    notes:         a.notes ?? '',
  }
}

export function AddAccountModal({ open, onClose, onSaved, editAccount }: AddAccountModalProps) {
  const isEdit = Boolean(editAccount)

  const [form, setForm]               = useState(EMPTY_FORM)
  const [selectedSkins, setSelectedSkins] = useState<string[]>([])
  const [allTags, setAllTags]         = useState<Tag[]>([])
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([])
  const [newTag, setNewTag]           = useState('')
  const [saving, setSaving]           = useState(false)
  const [error, setError]             = useState('')

  // Load tags when modal opens
  useEffect(() => {
    if (!open) return
    fetch('/api/tags').then(r => r.json()).then(setAllTags).catch(() => {})
  }, [open])

  // Pre-fill when editing, or reset when adding
  useEffect(() => {
    if (!open) return
    if (editAccount) {
      setForm(accountToForm(editAccount))
      setSelectedSkins(editAccount.skins.map(s => s.display_name))
      setSelectedTagIds(editAccount.tags.map(t => t.id))
    } else {
      setForm(EMPTY_FORM)
      setSelectedSkins([])
      setSelectedTagIds([])
    }
  }, [open, editAccount])

  // Auto-suggest next code (only when adding)
  useEffect(() => {
    if (!open || isEdit || form.account_code) return
    fetch('/api/accounts')
      .then(r => r.json())
      .then((data: { account_code: string }[]) => {
        if (!Array.isArray(data) || data.length === 0) {
          set('account_code', '#VAL-0001')
          return
        }
        const nums = data
          .map(a => parseInt(a.account_code.replace(/\D/g, ''), 10))
          .filter(n => !isNaN(n))
        const next = nums.length > 0 ? Math.max(...nums) + 1 : 1
        set('account_code', `#VAL-${String(next).padStart(4, '0')}`)
      })
      .catch(() => set('account_code', '#VAL-0001'))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isEdit])

  const set = (k: string, v: string | boolean) =>
    setForm(f => ({ ...f, [k]: v }))

  const toggleTag = (id: string) =>
    setSelectedTagIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    )

  const handleAddTag = async () => {
    const name = newTag.trim().toUpperCase()
    if (!name) return
    const res = await fetch('/api/tags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tag_name: name }),
    })
    if (res.ok) {
      const tag: Tag = await res.json()
      setAllTags(t => [...t, tag])
      setSelectedTagIds(ids => [...ids, tag.id])
      setNewTag('')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!form.account_code || !form.username || !form.password || !form.email || !form.email_password) {
      setError('Zorunlu alanları doldurun')
      return
    }
    setSaving(true)
    try {
      const payload = {
        ...form,
        level:         Number(form.level) || 1,
        vp_balance:    Number(form.vp_balance) || 0,
        buy_price_usd: Number(form.buy_price_usd) || 0,
        sell_price_usd:Number(form.sell_price_usd) || 0,
        skins:    selectedSkins,
        tag_ids:  selectedTagIds,
      }

      const url    = isEdit ? `/api/accounts/${editAccount!.id}` : '/api/accounts'
      const method = isEdit ? 'PATCH' : 'POST'

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        const d = await res.json()
        setError(d.error ?? 'Hata oluştu')
        return
      }
      onSaved()
      onClose()
    } catch {
      setError('Bağlantı hatası')
    } finally {
      setSaving(false)
    }
  }

  if (!open) return null

  const profit =
    form.sell_price_usd && form.buy_price_usd
      ? (parseFloat(form.sell_price_usd) - parseFloat(form.buy_price_usd)).toFixed(2)
      : '—'

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 50,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(3,11,20,0.88)',
        padding: '16px',
      }}
      onClick={onClose}
    >
      <div
        style={{
          position: 'relative',
          width: '100%', maxWidth: '512px',
          maxHeight: '90vh',
          overflowY: 'auto',
          background: 'var(--card)',
          border: '1px solid var(--border)',
          borderRadius: '8px',
          boxShadow: '0 0 40px rgba(139,92,246,0.12), inset 2px 0 0 var(--purple)',
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Top accent line */}
        <div className="absolute top-0 left-0 right-0 h-[1px]"
          style={{ background: 'linear-gradient(90deg, var(--purple), transparent)' }} />

        {/* Header */}
        <div className="flex items-center gap-3 px-5 pt-5 pb-4 border-b border-dashed border-[var(--border-dim)]">
          <span className="font-pixel text-[9px] text-[var(--purple)] tracking-widest">
            {isEdit ? 'HESAP DÜZENLE' : 'YENİ HESAP'}
          </span>
          {isEdit && (
            <span className="font-mono text-[10px] text-[var(--mid-fg)]">{editAccount!.account_code}</span>
          )}
          <span className="flex-1" />
          <button onClick={onClose} className="icon-btn"><X size={10} /></button>
        </div>

        <form onSubmit={handleSubmit} className="px-5 py-4 flex flex-col gap-4">

          {/* Account code + rank row */}
          <div className="grid grid-cols-2 gap-3">
            <Field label="HESAP KODU *">
              <input className="pixel-input w-full" value={form.account_code}
                onChange={e => set('account_code', e.target.value)} placeholder="#VAL-0001" />
            </Field>
            <Field label="RANK *">
              <select className="pixel-input w-full" value={form.rank}
                onChange={e => set('rank', e.target.value)}>
                {RANKS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </Field>
          </div>

          {/* Username + Password */}
          <div className="grid grid-cols-2 gap-3">
            <Field label="USERNAME *">
              <input className="pixel-input w-full" value={form.username}
                onChange={e => set('username', e.target.value)} placeholder="user123"
                style={{ textTransform: 'none' }} />
            </Field>
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold text-[var(--mid-fg)] tracking-widest">PASSWORD *</span>
                <button
                  type="button"
                  onClick={() => set('password', 'SIFRE_KALDIRILDI')}
                  className="font-pixel tracking-widest"
                  style={{
                    fontSize: '5px', padding: '2px 5px',
                    background: form.password === 'SIFRE_KALDIRILDI' ? 'var(--purple-dim)' : 'transparent',
                    border: `1px solid ${form.password === 'SIFRE_KALDIRILDI' ? 'var(--purple)' : 'var(--border-dim)'}`,
                    color: form.password === 'SIFRE_KALDIRILDI' ? 'var(--purple)' : 'var(--mid-fg)',
                    cursor: 'pointer', transition: 'all 0.15s',
                  }}
                >
                  GENEL
                </button>
              </div>
              <input className="pixel-input w-full" value={form.password}
                onChange={e => set('password', e.target.value)} placeholder="••••••••" type="text"
                style={{ textTransform: 'none' }} />
            </div>
          </div>

          {/* Email + Email password */}
          <div className="grid grid-cols-2 gap-3">
            <Field label="EMAIL *">
              <input className="pixel-input w-full" value={form.email}
                onChange={e => set('email', e.target.value)} placeholder="acc@mail.com"
                style={{ textTransform: 'none' }} />
            </Field>
            <Field label="MAIL PASS *">
              <input className="pixel-input w-full" value={form.email_password}
                onChange={e => set('email_password', e.target.value)} placeholder="••••••••" type="text"
                style={{ textTransform: 'none' }} />
            </Field>
          </div>

          {/* Region + Level + VP */}
          <div className="grid grid-cols-3 gap-3">
            <Field label="BÖLGE">
              <select className="pixel-input w-full" value={form.region}
                onChange={e => set('region', e.target.value)}>
                {REGIONS.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </Field>
            <Field label="SEVİYE">
              <input className="pixel-input w-full" type="number" min="1" value={form.level}
                onChange={e => set('level', e.target.value)} />
            </Field>
            <Field label="VP">
              <input className="pixel-input w-full" type="number" min="0" value={form.vp_balance}
                onChange={e => set('vp_balance', e.target.value)} />
            </Field>
          </div>

          {/* Battlepass */}
          <label className="flex items-center gap-3 cursor-pointer">
            <input type="checkbox" checked={form.has_battlepass}
              onChange={e => set('has_battlepass', e.target.checked)}
              className="accent-[var(--gold)]" />
            <span className="font-mono text-[11px] font-semibold text-[var(--text-dim)] tracking-widest">BATTLEPASS VAR</span>
          </label>

          {/* Prices */}
          <div className="grid grid-cols-3 gap-3 items-end">
            <Field label="ALIŞ ($)">
              <input className="pixel-input w-full" type="number" min="0" step="0.01"
                value={form.buy_price_usd}
                onChange={e => set('buy_price_usd', e.target.value)} placeholder="0" />
            </Field>
            <Field label="SATIŞ ($)">
              <input className="pixel-input w-full" type="number" min="0" step="0.01"
                value={form.sell_price_usd}
                onChange={e => set('sell_price_usd', e.target.value)} placeholder="0" />
            </Field>
            <div className="flex flex-col gap-1">
              <span className="font-mono text-[11px] font-semibold text-[var(--mid-fg)] tracking-widest">KÂR</span>
              <span className="font-pixel text-[10px]"
                style={{ color: profit !== '—' && parseFloat(profit) > 0 ? 'var(--green)' : 'var(--mid-fg)' }}>
                {profit !== '—' ? `$${profit}` : '—'}
              </span>
            </div>
          </div>

          {/* Skins */}
          <Field label="SKİNLER">
            <SkinPicker
              selected={selectedSkins}
              onChange={setSelectedSkins}
            />
          </Field>

          {/* Tags */}
          <div>
            <span className="font-mono text-[11px] font-semibold text-[var(--mid-fg)] tracking-widest block mb-2">ETİKETLER</span>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {allTags.map(tag => (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => toggleTag(tag.id)}
                  className={cn('tag cursor-pointer transition-all', selectedTagIds.includes(tag.id) && 'opacity-100')}
                  style={selectedTagIds.includes(tag.id)
                    ? { background: 'var(--purple-dim)', borderColor: 'var(--purple)', color: 'var(--purple)' }
                    : { background: 'transparent', borderColor: 'var(--border)', color: 'var(--mid-fg)' }
                  }
                >
                  {tag.tag_name}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                className="pixel-input flex-1"
                style={{ padding: '7px 10px' }}
                value={newTag}
                onChange={e => setNewTag(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddTag() } }}
                placeholder="YENİ ETİKET..."
              />
              <button type="button" onClick={handleAddTag} className="ghost-btn">EKLE</button>
            </div>
          </div>

          {/* Notes */}
          <Field label="NOT">
            <textarea
              className="pixel-input w-full resize-none"
              style={{ padding: '9px 12px', minHeight: '60px', fontFamily: 'var(--font-mono)', fontSize: '12px', textTransform: 'none' }}
              value={form.notes}
              onChange={e => set('notes', e.target.value)}
              placeholder="İsteğe bağlı not..."
            />
          </Field>

          {error && (
            <p className="font-mono text-[11px] font-semibold text-[var(--pink)] tracking-widest">{error}</p>
          )}

          {/* Actions */}
          <div className="flex gap-2 pt-1 border-t border-dashed border-[var(--border-dim)]">
            <button type="button" onClick={onClose} className="ghost-btn flex-1">İPTAL</button>
            <button type="submit" disabled={saving} className="flame-btn-small flex-1"
              style={{ padding: '10px 14px', opacity: saving ? 0.6 : 1 }}>
              {saving
                ? (isEdit ? 'GÜNCELLENİYOR...' : 'KAYDEDİLİYOR...')
                : (isEdit ? 'GÜNCELLE' : 'KAYDET')
              }
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="font-mono text-[11px] font-semibold text-[var(--mid-fg)] tracking-widest">{label}</span>
      {children}
    </div>
  )
}
