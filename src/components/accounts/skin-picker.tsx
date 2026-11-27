'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { X, Search, ChevronDown } from 'lucide-react'

interface ValorantSkin {
  uuid:        string
  displayName: string
  weapon:      string
  tierName:    string
  iconUrl:     string | null
}

interface SkinPickerProps {
  selected: string[]           // displayName listesi
  onChange: (skins: string[]) => void
}

// Türkçe klavye/locale'de "I".toLowerCase() = "ı" olur.
// İngilizce skin isimlerini aramak için her iki tarafı da
// locale-safe şekilde normalize ediyoruz.
function norm(str: string): string {
  return str
    .replace(/İ/g, 'i')          // Türkçe büyük İ → i
    .replace(/ı/g, 'i')          // Türkçe küçük ı → i
    .replace(/I/g, 'i')          // Latin büyük I → i (Türkçe locale'de ı olmasın)
    .toLocaleLowerCase('en-US')
}

const TIER_COLORS: Record<string, string> = {
  'Select':    '#4a9eff',
  'Deluxe':    '#47e547',
  'Premium':   '#c470e8',
  'Exclusive': '#f5a623',
  'Ultra':     '#e8c83b',
  'Melee':     '#e84848',
}

export function SkinPicker({ selected, onChange }: SkinPickerProps) {
  const [allSkins, setAllSkins]   = useState<ValorantSkin[]>([])
  const [loading, setLoading]     = useState(false)
  const [open, setOpen]           = useState(false)
  const [query, setQuery]         = useState('')
  const containerRef              = useRef<HTMLDivElement>(null)
  const inputRef                  = useRef<HTMLInputElement>(null)

  // Skins yükle (sadece bir kez)
  useEffect(() => {
    setLoading(true)
    fetch('/api/valorant-skins')
      .then(r => r.json())
      .then((data: ValorantSkin[]) => {
        setAllSkins(Array.isArray(data) ? data : [])
      })
      .catch(() => setAllSkins([]))
      .finally(() => setLoading(false))
  }, [])

  // Dışarı tıkla → kapat
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const normQuery = norm(query)
  const filtered = normQuery.length < 1
    ? allSkins.slice(0, 80)   // ilk 80 → boş arama
    : allSkins.filter(s =>
        norm(s.displayName).includes(normQuery) ||
        norm(s.weapon).includes(normQuery)
      ).slice(0, 60)

  const toggle = useCallback((skin: ValorantSkin) => {
    if (selected.includes(skin.displayName)) {
      onChange(selected.filter(n => n !== skin.displayName))
    } else {
      onChange([...selected, skin.displayName])
    }
  }, [selected, onChange])

  const remove = (name: string) => onChange(selected.filter(n => n !== name))

  const handleOpen = () => {
    setOpen(true)
    setTimeout(() => inputRef.current?.focus(), 50)
  }

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>

      {/* Seçili skinler */}
      {selected.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginBottom: '6px' }}>
          {selected.map(name => {
            const skin = allSkins.find(s => s.displayName === name)
            const color = skin ? (TIER_COLORS[skin.tierName] ?? '#A78BFA') : '#A78BFA'
            return (
              <span key={name} className="tag" style={{
                display: 'inline-flex', alignItems: 'center', gap: '4px',
                background: 'var(--purple-dim)', borderColor: color, color,
                paddingRight: '5px', cursor: 'default', maxWidth: '160px',
              }}>
                <span style={{
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  fontSize: '6px',
                }}>
                  {name}
                </span>
                <button
                  type="button"
                  onClick={() => remove(name)}
                  className="icon-btn"
                  style={{ padding: '1px', minWidth: 'unset', color }}
                >
                  <X size={7} />
                </button>
              </span>
            )
          })}
        </div>
      )}

      {/* Trigger butonu */}
      <button
        type="button"
        onClick={handleOpen}
        className="pixel-input"
        style={{
          width: '100%', textAlign: 'left', display: 'flex',
          alignItems: 'center', justifyContent: 'space-between',
          cursor: 'pointer', color: 'var(--mid-fg)',
          padding: '8px 10px',
        }}
      >
        <span style={{ fontSize: '10px', fontFamily: 'var(--font-mono)' }}>
          {loading
            ? 'Skinler yükleniyor...'
            : selected.length > 0
            ? `${selected.length} skin seçili`
            : 'Skin ara veya seç...'}
        </span>
        <ChevronDown size={10} style={{ flexShrink: 0, opacity: 0.5 }} />
      </button>

      {/* Dropdown */}
      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0,
          zIndex: 100,
          background: 'var(--card)',
          border: '1px solid var(--border)',
          boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
          maxHeight: '280px',
          display: 'flex', flexDirection: 'column',
        }}>
          {/* Arama kutusu */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: '8px',
            padding: '8px 10px',
            borderBottom: '1px solid var(--border-dim)',
          }}>
            <Search size={10} style={{ color: 'var(--mid-fg)', flexShrink: 0 }} />
            <input
              ref={inputRef}
              className="pixel-input"
              style={{
                flex: 1, border: 'none', background: 'transparent',
                padding: '2px 0', outline: 'none', fontSize: '11px',
                fontFamily: 'var(--font-mono)',
              }}
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Reaver, Vandal, Prime..."
            />
            {query && (
              <button type="button" className="icon-btn" onClick={() => setQuery('')}
                style={{ padding: '2px' }}>
                <X size={8} />
              </button>
            )}
          </div>

          {/* Liste */}
          <div style={{ overflowY: 'auto', flex: 1 }}>
            {loading ? (
              <div style={{ padding: '16px', textAlign: 'center',
                fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600,
                color: 'var(--mid-fg)', letterSpacing: '0.1em' }}>
                YÜKLENİYOR...
              </div>
            ) : filtered.length === 0 ? (
              <div style={{ padding: '16px', textAlign: 'center',
                fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600,
                color: 'var(--mid-fg)', letterSpacing: '0.1em' }}>
                SKIN BULUNAMADI
              </div>
            ) : (
              filtered.map(skin => {
                const isSelected = selected.includes(skin.displayName)
                const tierColor = TIER_COLORS[skin.tierName] ?? '#A78BFA'
                return (
                  <button
                    key={skin.uuid}
                    type="button"
                    onClick={() => toggle(skin)}
                    style={{
                      width: '100%', textAlign: 'left',
                      padding: '7px 10px',
                      display: 'flex', alignItems: 'center', gap: '8px',
                      background: isSelected ? 'rgba(167,139,250,0.08)' : 'transparent',
                      borderBottom: '1px solid var(--border-dim)',
                      cursor: 'pointer', transition: 'background 0.1s',
                      border: 'none',
                    }}
                    onMouseEnter={e => {
                      if (!isSelected) (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.03)'
                    }}
                    onMouseLeave={e => {
                      if (!isSelected) (e.currentTarget as HTMLElement).style.background = 'transparent'
                    }}
                  >
                    {/* Tier renk çizgisi */}
                    <span style={{
                      width: '2px', height: '24px', flexShrink: 0,
                      background: tierColor, opacity: 0.7,
                    }} />

                    {/* Skin ikonu */}
                    {skin.iconUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={skin.iconUrl}
                        alt=""
                        style={{ width: '32px', height: '18px', objectFit: 'contain', flexShrink: 0, opacity: 0.85 }}
                      />
                    ) : (
                      <span style={{ width: '32px', flexShrink: 0 }} />
                    )}

                    {/* İsim + tier */}
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{
                        display: 'block',
                        fontFamily: 'var(--font-mono)', fontSize: '11px',
                        color: isSelected ? 'var(--text)' : 'var(--text-dim)',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                      }}>
                        {skin.displayName}
                      </span>
                      <span style={{
                        display: 'block',
                        fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600,
                        color: tierColor, opacity: 0.8, letterSpacing: '0.08em',
                        marginTop: '2px',
                      }}>
                        {skin.tierName}
                      </span>
                    </span>

                    {/* Seçili işareti */}
                    {isSelected && (
                      <span style={{
                        fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600,
                        color: 'var(--purple)', letterSpacing: '0.1em', flexShrink: 0,
                      }}>
                        ✓
                      </span>
                    )}
                  </button>
                )
              })
            )}
          </div>

          {/* Alt bilgi */}
          <div style={{
            padding: '5px 10px',
            borderTop: '1px solid var(--border-dim)',
            fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 600,
            color: 'var(--mid-fg)', letterSpacing: '0.08em',
            display: 'flex', justifyContent: 'space-between',
          }}>
            <span>{filtered.length} skin</span>
            <span>{selected.length} SEÇİLİ</span>
          </div>
        </div>
      )}
    </div>
  )
}
