'use client'

import { useState, useMemo, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { AccountCard } from '@/components/accounts/account-card'
import { StatsBar } from '@/components/layout/stats-bar'
import { VersionBadge } from '@/components/layout/version-badge'
import { FilterBar, Filters } from '@/components/layout/filter-bar'
import { RankBar } from '@/components/layout/rank-bar'
import { MailBar } from '@/components/layout/mail-bar'
import { mailServiceOf, mailServiceInfo, type MailServiceId } from '@/lib/mail-provider'
import { AddAccountModal } from '@/components/accounts/add-account-modal'
import { AccountDetailModal } from '@/components/accounts/account-detail-modal'
import { RawQueueModal } from '@/components/accounts/raw-queue-modal'
import { AppTabs } from '@/components/layout/app-tabs'
import { Account, AccountStatus } from '@/types'
import { Zap, Plus, X } from 'lucide-react'

const RESET_FILTERS: Filters = { status: 'all', search: '', rank: '', region: '' }

export default function HomePage() {
  const [accounts, setAccounts]   = useState<Account[]>([])
  const [loading, setLoading]     = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [rawModalOpen, setRawModalOpen] = useState(false)
  const [editAccount, setEditAccount]   = useState<Account | undefined>(undefined)
  const [detailAccount, setDetailAccount] = useState<Account | null>(null)
  const [filters, setFilters]     = useState<Filters>(RESET_FILTERS)
  const [rankTier, setRankTier]   = useState('')   // '' = hepsi
  const [mailService, setMailService] = useState('') // '' = hepsi (gmail/hotmail/yahoo...) 
  const [ramMap, setRamMap]       = useState<Record<string, string>>({})

  // ── Fetch ──────────────────────────────────────────────────
  const loadAccounts = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/accounts')
      const data = await res.json()
      setAccounts(Array.isArray(data) ? data : [])
    } catch {
      setAccounts([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadAccounts() }, [loadAccounts])

  // ── RAM durumları: kartlarda açık işlem göstergesi (toplu, 5 sn) ──
  const loadRam = useCallback(async () => {
    try {
      const res = await fetch('/api/accounts/ram', { cache: 'no-store' })
      const data = await res.json()
      if (data && !Array.isArray(data) && !data.error) {
        const next: Record<string, string> = {}
        for (const [id, v] of Object.entries(data as Record<string, { status: string }>)) next[id] = v.status
        setRamMap(next)
      }
    } catch {}
  }, [])

  useEffect(() => {
    loadRam()
    const t = setInterval(loadRam, 5000)
    return () => clearInterval(t)
  }, [loadRam])

  const startRam = useCallback(async (id: string) => {
    setRamMap(prev => ({ ...prev, [id]: 'PENDING' }))
    try {
      const res = await fetch(`/api/accounts/${id}/ram`, { method: 'POST' })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        window.alert(d.error ?? 'RAM başlatılamadı')
      }
    } catch {
      window.alert('Bağlantı hatası')
    }
    setTimeout(loadRam, 1200)
  }, [loadRam])

  // ── Home: tüm filtreleri sıfırla ──────────────────────────
  const goHome = useCallback(() => {
    setFilters(RESET_FILTERS)
    setRankTier('')
    setMailService('')
  }, [])

  // ── Status mutations ───────────────────────────────────────
  const patchAccount = useCallback(async (id: string, patch: Partial<Account>) => {
    setAccounts(prev => prev.map(a => a.id === id ? { ...a, ...patch } : a))
    try {
      const res = await fetch(`/api/accounts/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      if (res.ok) {
        const updated: Account = await res.json()
        setAccounts(prev => prev.map(a => a.id === id ? updated : a))
      }
    } catch {
      loadAccounts()
    }
  }, [loadAccounts])

  const updateStatus = useCallback((
    id: string,
    status: AccountStatus,
    extra?: Partial<Account>,
  ) => patchAccount(id, { status, updated_at: new Date().toISOString(), ...extra }), [patchAccount])

  // ── Counts + filtering ─────────────────────────────────────
  const counts = useMemo(() => {
    const c: Record<string, number> = { in_stock: 0, bomba: 0, reserved: 0, sold: 0 }
    accounts.forEach(a => { if (!a.deleted_at) c[a.status] = (c[a.status] ?? 0) + 1 })
    return c
  }, [accounts])

  const filtered = useMemo(() => accounts.filter(a => {
    if (a.deleted_at) return false
    if (filters.status !== 'all' && a.status !== filters.status) return false
    if (rankTier && a.rank !== rankTier) return false
    if (filters.rank && a.rank !== filters.rank) return false
    if (filters.region && a.region !== filters.region) return false
    if (mailService && mailServiceOf(a.email) !== mailService) return false
    if (filters.search) {
      const q = filters.search.toLowerCase()
      const hay = [a.username, a.account_code, a.rank, a.region, a.email,
        ...a.skins.map(s => s.display_name), ...a.tags.map(t => t.tag_name)].join(' ').toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  }), [accounts, filters, rankTier, mailService])

  const isFiltered = rankTier || mailService || filters.rank || filters.region || filters.search || filters.status !== 'all'

  const sectionLabel = rankTier
    ? `${rankTier.toUpperCase()} HESAPLARI`
    : mailService ? `${mailServiceInfo(mailService as MailServiceId).label} HESAPLARI`
    : filters.status === 'all' ? 'TÜM HESAPLAR'
    : filters.status === 'in_stock' ? 'STOKTAKİLER'
    : filters.status === 'bomba' ? 'BOMBA'
    : filters.status === 'reserved' ? 'REZERVE'
    : 'SATILANLAR'

  return (
    <>
      <AddAccountModal
        open={modalOpen}
        onClose={() => { setModalOpen(false); setEditAccount(undefined) }}
        onSaved={loadAccounts}
        editAccount={editAccount}
      />

      <RawQueueModal open={rawModalOpen} onClose={() => setRawModalOpen(false)} />

      <AccountDetailModal
        account={detailAccount}
        onClose={() => setDetailAccount(null)}
        onMarkBomba={id => { updateStatus(id, 'bomba', { bomba_marked_at: new Date().toISOString() }); setDetailAccount(null) }}
        onMarkReserved={id => { updateStatus(id, 'reserved'); setDetailAccount(null) }}
        onMarkSold={id => { updateStatus(id, 'sold', { sold_at: new Date().toISOString() }); setDetailAccount(null) }}
        onMoveToStock={id => { updateStatus(id, 'in_stock', { bomba_marked_at: null }); setDetailAccount(null) }}
        onEdit={id => {
          const acc = accounts.find(a => a.id === id)
          if (acc) { setEditAccount(acc); setModalOpen(true) }
        }}
      />

      <div style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
      <div style={{ width: '100%', maxWidth: '1152px', padding: '24px 16px 64px', boxSizing: 'border-box' }}>

        {/* ── Header ── */}
        <header className="header app-header">
          {/* Bank logo → Home butonu */}
          <button
            type="button"
            onClick={goHome}
            title="Ana sayfa"
            aria-label="Ana sayfa — filtreleri sıfırla"
            style={{
              background: 'none', border: 'none', padding: '2px', cursor: 'pointer',
              opacity: isFiltered ? 1 : 0.85,
              transition: 'opacity 0.15s, filter 0.15s',
              filter: isFiltered
                ? 'drop-shadow(0 0 8px rgba(191,155,48,0.8))'
                : 'drop-shadow(0 0 4px rgba(191,155,48,0.4))',
            }}
          >
            <svg width="28" viewBox="0 0 15 12" shapeRendering="crispEdges"
              style={{ imageRendering: 'pixelated', display: 'block' }}>
              <rect x="7"  y="0" width="1" height="1" fill="#BF9B30"/>
              <rect x="6"  y="1" width="3" height="1" fill="#BF9B30"/>
              <rect x="5"  y="2" width="5" height="1" fill="#BF9B30"/>
              <rect x="4"  y="3" width="7" height="1" fill="#BF9B30"/>
              <rect x="3"  y="4" width="9" height="1" fill="#BF9B30"/>
              <rect x="0"  y="5" width="15" height="1" fill="#BF9B30"/>
              <rect x="0"  y="6" width="1" height="4" fill="#BF9B30"/>
              <rect x="2"  y="6" width="2" height="4" fill="#BF9B30"/>
              <rect x="5"  y="6" width="2" height="4" fill="#BF9B30"/>
              <rect x="8"  y="6" width="2" height="4" fill="#BF9B30"/>
              <rect x="11" y="6" width="2" height="4" fill="#BF9B30"/>
              <rect x="14" y="6" width="1" height="4" fill="#BF9B30"/>
              <rect x="0"  y="10" width="15" height="1" fill="#BF9B30"/>
              <rect x="0"  y="11" width="15" height="1" fill="#BF9B30"/>
            </svg>
          </button>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div className="logo">DEVIL DEALER</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--mid-fg)', letterSpacing: '0.1em' }}>
              BANK · TERMİNAL
            </div>
            <VersionBadge />
          </div>
          <div className="spacer" />
          <button
            className="ghost-btn"
            style={{ padding: '9px 14px', borderColor: 'var(--blue)', color: 'var(--blue)' }}
            onClick={() => setRawModalOpen(true)}
            aria-label="Ham hesap kuyruğu"
            title="Ham hesap kuyruğuna ekle — agent ayrı süreçte işler"
          >
            <Zap size={14} aria-hidden="true" /> <span className="hidden sm:inline">HAM </span>HESAP
          </button>
          <Link
            href="/riot-accounts"
            className="ghost-btn"
            style={{ padding: '9px 14px', borderColor: 'var(--blue)', color: 'var(--blue)', display: 'inline-flex', alignItems: 'center', gap: 6 }}
            aria-label="Otomatik giriş · Riot Account Manager (RAM)"
            title="Hesap ekle, sistem otomatik giriş yapsın"
          >
            <span className="hidden sm:inline">OTOMATİK </span>GİRİŞ
          </Link>
          <button className="flame-btn" style={{ padding: '9px 14px' }} onClick={() => setModalOpen(true)} aria-label="Yeni hesap ekle" title="Yeni hesap ekle">
            <Plus size={14} strokeWidth={2.5} aria-hidden="true" /> <span className="hidden sm:inline">YENİ </span>HESAP
          </button>
        </header>

        <div className="my-5" />
        <AppTabs />

        <div className="my-5" />

        <StatsBar accounts={accounts} />

        {/* ── Rank tier bar ── */}
        <RankBar
          accounts={accounts}
          activeTier={rankTier}
          onSelect={tier => {
            setRankTier(tier)
            // RankBar seçimi dropdown rank filtresiyle çakışmasın
            if (tier) setFilters(f => ({ ...f, rank: '' }))
          }}
        />

        {/* ── Mail servisleri kategorisi (Gmail / Hotmail / Yahoo ...) ── */}
        <MailBar
          accounts={accounts}
          active={mailService}
          onSelect={service => {
            setMailService(service)
            if (service) { setRankTier(''); setFilters(f => ({ ...f, rank: '' })) }
          }}
        />

        <FilterBar filters={filters} onChange={f => { setFilters(f); if (f.rank) setRankTier('') }} counts={counts} />

        {/* ── Section head ── */}
        <div className="section-head mb-3">
          <span>{sectionLabel}</span>
          <span className="count">[{loading ? '…' : filtered.length}]</span>
        </div>

        {/* ── Loading ── */}
        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3" aria-busy="true" aria-label="Hesaplar yükleniyor">
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="skel-card" aria-hidden="true">
                <div className="skel-line" style={{ width: '45%', height: 14 }} />
                <div className="skel-line" style={{ width: '30%' }} />
                <div className="skel-line" style={{ width: '80%', marginTop: 8 }} />
                <div className="skel-line" style={{ width: '65%' }} />
                <div className="skel-line" style={{ width: '75%' }} />
                <div className="skel-line" style={{ width: '60%' }} />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty">
            <div className="h">HESAP BULUNAMADI</div>
            <div className="s">
              {accounts.length === 0
                ? 'Henüz hesap yok. İlk hesabını ekleyerek başla.'
                : 'Bu filtrelerle eşleşen hesap yok.'}
            </div>
            <div className="actions">
              {accounts.length === 0 ? (
                <button className="flame-btn" style={{ padding: '9px 14px' }} onClick={() => setModalOpen(true)}>
                  <Plus size={14} strokeWidth={2.5} aria-hidden="true" /> YENİ HESAP
                </button>
              ) : (
                <button className="ghost-btn" onClick={goHome}>
                  <X size={13} aria-hidden="true" /> FİLTRELERİ TEMİZLE
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {filtered.map(account => (
              <AccountCard
                key={account.id}
                account={account}
                onViewDetail={id => {
                  const acc = accounts.find(a => a.id === id)
                  if (acc) setDetailAccount(acc)
                }}
                onMarkBomba={id => updateStatus(id, 'bomba', { bomba_marked_at: new Date().toISOString() })}
                onMarkReserved={id => updateStatus(id, 'reserved')}
                onMarkSold={id => updateStatus(id, 'sold', { sold_at: new Date().toISOString() })}
                onMoveToStock={id => updateStatus(id, 'in_stock', { bomba_marked_at: null })}
                onEdit={id => {
                  const acc = accounts.find(a => a.id === id)
                  if (acc) { setEditAccount(acc); setModalOpen(true) }
                }}
                ramStatus={ramMap[account.id] ?? null}
                onRam={startRam}
              />
            ))}
          </div>
        )}

        {/* ── Footer ── */}
        <div className="footer">
          <svg className="coin-bob" width="14" height="14" viewBox="0 0 10 10"
            shapeRendering="crispEdges"
            style={{ imageRendering: 'pixelated', display: 'inline-block', verticalAlign: '-2px', marginRight: '8px' }}>
            <rect x="2" y="0" width="6" height="1" fill="#92740E"/><rect x="2" y="9" width="6" height="1" fill="#92740E"/>
            <rect x="0" y="2" width="1" height="6" fill="#92740E"/><rect x="9" y="2" width="1" height="6" fill="#92740E"/>
            <rect x="1" y="1" width="1" height="1" fill="#92740E"/><rect x="8" y="1" width="1" height="1" fill="#92740E"/>
            <rect x="1" y="8" width="1" height="1" fill="#92740E"/><rect x="8" y="8" width="1" height="1" fill="#92740E"/>
            <rect x="2" y="1" width="6" height="1" fill="#CA8A04"/><rect x="2" y="8" width="6" height="1" fill="#CA8A04"/>
            <rect x="1" y="2" width="1" height="6" fill="#CA8A04"/><rect x="8" y="2" width="1" height="6" fill="#CA8A04"/>
            <rect x="2" y="2" width="6" height="6" fill="#FCD34D"/>
            <rect x="4" y="3" width="2" height="4" fill="#1F1505"/>
            <rect x="3" y="3" width="1" height="1" fill="#1F1505"/><rect x="6" y="3" width="1" height="1" fill="#1F1505"/>
            <rect x="3" y="6" width="1" height="1" fill="#1F1505"/><rect x="6" y="6" width="1" height="1" fill="#1F1505"/>
            <rect x="2" y="2" width="1" height="1" fill="#FEF3C7"/>
          </svg>
          INSERT COIN TO CONTINUE<span className="cur" />
        </div>
      </div>
      </div>
    </>
  )
}
