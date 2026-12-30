'use client'

import { useCallback, useState } from 'react'
import { Check, ChevronDown, Copy, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { Account } from '@/types'
import { useCopy } from '@/hooks/use-copy'
import { formatDeliveryMessage } from '@/lib/copy-format'
import { cn } from '@/lib/utils'
import { CopyButton } from './account-parts'

interface Delivery {
  id: string
  account_id: string
  username_variant: string
  delivered_at: string
  notes: string | null
}

interface DeliverySectionProps {
  account: Account
}

const VARIANT_TEMPLATES = [
  (u: string) => `--${u}`,
  (u: string) => `-${u}`,
  (u: string) => `${u}--`,
  (u: string) => `${u}-`,
  (u: string) => `-${u}-`,
  (u: string) => `_${u}`,
  (u: string) => `${u}_`,
  (u: string) => `--${u}--`,
]

function timeAgo(iso: string) {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000)
  if (minutes >= 1440) return `${Math.floor(minutes / 1440)} gün önce`
  if (minutes >= 60) return `${Math.floor(minutes / 60)} saat önce`
  return minutes > 0 ? `${minutes} dk önce` : 'şimdi'
}

/** Teslimde kullanılan kullanıcı adı varyantları ve kayıtları. */
export function DeliverySection({ account }: DeliverySectionProps) {
  const { id: accountId, username } = account
  const [open, setOpen] = useState(false)
  const [deliveries, setDeliveries] = useState<Delivery[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [value, setValue] = useState('')
  const [saving, setSaving] = useState(false)
  const { copy, isCopied } = useCopy()
  const deliveryText = formatDeliveryMessage(account)
  const deliveryCopied = isCopied(`${accountId}:delivery`)

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/accounts/${accountId}/deliveries`)
      if (!res.ok) throw new Error()
      setDeliveries(await res.json())
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [accountId])

  const toggle = () => {
    setOpen(!open)
    if (!open && deliveries === null) void load()
  }

  const save = async () => {
    const variant = value.trim()
    if (!variant || saving) return
    setSaving(true)
    try {
      const res = await fetch(`/api/accounts/${accountId}/deliveries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username_variant: variant }),
      })
      if (!res.ok) throw new Error()
      const saved: Delivery = await res.json()
      setDeliveries(prev => [saved, ...(prev ?? [])])
      setValue('')
      await copy(variant, saved.id).catch(() => {})
      toast.success(`${variant} kaydedildi ve kopyalandı`)
    } catch {
      toast.error('Varyant kaydedilemedi')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (id: string) => {
    const res = await fetch(`/api/accounts/${accountId}/deliveries?deliveryId=${id}`, { method: 'DELETE' }).catch(() => null)
    if (res?.ok) setDeliveries(prev => prev?.filter(d => d.id !== id) ?? null)
    else toast.error('Kayıt silinemedi')
  }

  const used = new Set(deliveries?.map(d => d.username_variant))

  return (
    <section>
      <div className="ws-section-head">
        <h3>
          <button type="button" className="ws-disclosure" aria-expanded={open} onClick={toggle}>
            <ChevronDown size={15} className="ws-chevron" aria-hidden="true" /> Username bypass
            {deliveries && deliveries.length > 0 ? <span className="ws-count">{deliveries.length}</span> : null}
          </button>
        </h3>
        <button type="button" className={cn('ghost-btn', deliveryCopied && 'is-copied')} title="Alıcıya sohbetten gönderilecek teslimat mesajını kopyala"
          onClick={() => void copy(deliveryText, `${accountId}:delivery`)}>
          {deliveryCopied ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
          {deliveryCopied ? 'Kopyalandı' : 'Teslimat mesajı'}
        </button>
      </div>
      {open ? (
        <div className="ws-stack">
          <p className="ws-hint">Sohbet teslimatı: alıcıya hesabın bilgileri girilmiş hâlde gönderilir.</p>
          <pre className="ws-delivery-preview">{deliveryText}</pre>
          <div className="ws-tag-list" role="group" aria-label="Önerilen varyantlar">
            {VARIANT_TEMPLATES.map(make => make(username)).map(v => (
              <button key={v} type="button" className="ws-tag" aria-pressed={value === v} disabled={used.has(v)}
                title={used.has(v) ? 'Daha önce kullanıldı' : 'Bu varyantı seç'} onClick={() => setValue(v)}>{v}</button>
            ))}
          </div>
          <div className="ws-inline-field">
            <input className="pixel-input" value={value} onChange={e => setValue(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') void save() }} placeholder={`--${username}`} aria-label="Kullanılan varyant" />
            <button type="button" className="ghost-btn" onClick={() => void save()} disabled={saving || !value.trim()}>{saving ? 'Kaydediliyor' : 'Kaydet ve kopyala'}</button>
          </div>
          {failed ? <p className="ws-error">Kayıtlar yüklenemedi. <button type="button" className="ws-link" onClick={() => void load()}>Tekrar dene</button></p>
            : deliveries === null ? <span className="skel-line" style={{ width: '60%' }} aria-label="Kayıtlar yükleniyor" />
            : deliveries.length === 0 ? <p className="ws-hint">Kayıtlı varyant yok. Birini seç ya da kendin yaz, kaydedince kopyalanır.</p>
            : (
              <ul className="ws-deliveries">
                {deliveries.map(d => (
                  <li key={d.id}>
                    <span>{d.username_variant}</span>
                    <span className="ws-sub">{timeAgo(d.delivered_at)}</span>
                    <CopyButton text={d.username_variant} label={`${d.username_variant} kopyala`} />
                    <button type="button" className="icon-btn" onClick={() => void remove(d.id)} title="Kaydı sil" aria-label={`${d.username_variant} kaydını sil`}><Trash2 size={13} aria-hidden="true" /></button>
                  </li>
                ))}
              </ul>
            )}
        </div>
      ) : null}
    </section>
  )
}
