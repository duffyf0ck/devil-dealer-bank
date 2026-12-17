'use client'

import type { ReactNode } from 'react'
import { Monitor, RefreshCw, Server, Wifi, WifiOff } from 'lucide-react'
import type { ModuleHealthView } from '../../api/contract'
import { describeError, type RiotAmApiError } from '../api-client'
import type { StreamStatus } from '../hooks/useOperationStream'
import { configErrorLabel, formatDateTime, formatLatency } from '../view-model'
import { Notice } from './Modal'

interface ProviderHealthProps {
  health: ModuleHealthView | null
  loading: boolean
  refreshing: boolean
  error: RiotAmApiError | null
  streamStatus: StreamStatus
  onRefresh: () => void
}

const STREAM_LABELS: Record<StreamStatus, string> = {
  idle: 'Canlı akış kapalı',
  connecting: 'Canlı akış bağlanıyor',
  open: 'Canlı akış bağlı',
  reconnecting: 'Canlı akış yeniden bağlanıyor',
}

function Indicator({ ok, label, detail, icon }: { ok: boolean | null; label: string; detail: string; icon: ReactNode }) {
  const tone = ok === null ? 'var(--mid-fg)' : ok ? 'var(--green)' : 'var(--pink)'
  return (
    <div className="flex items-center gap-2" style={{ minWidth: 0 }}>
      <span aria-hidden="true" style={{ color: tone, display: 'inline-flex' }}>
        {icon}
      </span>
      <div className="flex flex-col" style={{ minWidth: 0 }}>
        <span className="font-mono" style={{ fontSize: 10, letterSpacing: '0.1em', color: 'var(--mid-fg)', textTransform: 'uppercase' }}>
          {label}
        </span>
        <span className="font-mono" style={{ fontSize: 12, color: tone, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {detail}
        </span>
      </div>
    </div>
  )
}

/** Provider / driver / stream health strip plus the persistent mock-provider warning. */
export function ProviderHealth({ health, loading, refreshing, error, streamStatus, onRefresh }: ProviderHealthProps) {
  if (loading) {
    return (
      <div className="skel-card" style={{ minHeight: 72 }} aria-busy="true" aria-label="Sağlık durumu yükleniyor">
        <div className="skel-line" style={{ width: '40%' }} />
        <div className="skel-line" style={{ width: '70%' }} />
      </div>
    )
  }

  const provider = health?.provider ?? null
  const driver = health?.driver ?? null
  const agentMode = health?.agentMode === true

  return (
    <section aria-label="Modül durumu" className="flex flex-col gap-2">
      <div
        style={{
          background: 'var(--card)',
          border: '1px solid var(--border)',
          borderRadius: 6,
          padding: '12px 14px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: 12,
          alignItems: 'center',
        }}
      >
        <Indicator
          ok={agentMode ? true : provider ? provider.ok : null}
          icon={<Server size={14} />}
          label={agentMode ? 'Giriş · agent' : `E-posta · ${provider?.provider ?? '—'}`}
          /* agent modunda yeni maili agent açar; sağlayıcı göstergesi yalnızca bilgi */
          detail={
            agentMode
              ? 'Giriş, captcha, 2FA ve mail değişimi agent sürecinde'
              : provider
                ? provider.ok
                  ? `Çalışıyor · ${formatLatency(provider.latencyMs)}`
                  : provider.error ?? 'Ulaşılamıyor'
                : 'Bilinmiyor'
          }
        />
        <Indicator
          ok={driver ? driver.available : null}
          icon={<Monitor size={14} />}
          label={`Tarayıcı · ${driver?.name ?? '—'}`}
          detail={driver ? (driver.available ? 'Hazır' : driver.reason ?? 'Kullanılamıyor') : 'Bilinmiyor'}
        />
        <Indicator
          ok={streamStatus === 'open' ? true : streamStatus === 'reconnecting' ? false : null}
          icon={streamStatus === 'open' ? <Wifi size={14} /> : <WifiOff size={14} />}
          label="Canlı güncelleme"
          detail={STREAM_LABELS[streamStatus]}
        />
        <div className="flex items-center gap-2" style={{ justifyContent: 'flex-end' }}>
          {health ? (
            <span className="font-mono" style={{ fontSize: 11, color: 'var(--mid-fg)' }} title="Aktif işlem / üst sınır">
              İşlem {health.activeOperations}/{health.maxActiveOperations}
            </span>
          ) : null}
          <button
            type="button"
            className="icon-btn"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label="Sağlık durumunu yenile"
            title={provider ? `Son kontrol: ${formatDateTime(provider.checkedAt)}` : 'Yenile'}
          >
            <RefreshCw size={12} className={refreshing ? 'animate-spin' : undefined} aria-hidden="true" />
          </button>
        </div>
      </div>

      {error ? <Notice tone="var(--pink)" title="DURUM ALINAMADI">{describeError(error)}</Notice> : null}

      {health && !health.ready ? (
        <Notice tone="var(--pink)" title="MODÜL HAZIR DEĞİL">
          Eksik veya geçersiz yapılandırma: {health.errors.length ? health.errors.map(configErrorLabel).join(', ') : 'bilinmiyor'}
        </Notice>
      ) : null}

      {provider?.isMock && !agentMode ? (
        <Notice tone="var(--gold)" title="MOCK E-POSTA SAĞLAYICISI">
          “E-posta üret” ile üretilen adresler (<code>@riot-am-mock.invalid</code>) gerçek değildir ve e-posta alamaz; onları
          onaylayamazsınız. Gerçek sağlayıcı yapılandırılana kadar işlemde “Kendi e-postamı gir” ile erişiminiz olan bir adres
          kullanın.
        </Notice>
      ) : null}
    </section>
  )
}
