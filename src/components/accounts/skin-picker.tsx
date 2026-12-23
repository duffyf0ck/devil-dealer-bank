'use client'

import { useEffect, useId, useState } from 'react'
import { Check, Search, X } from 'lucide-react'

interface ValorantSkin {
  uuid: string
  displayName: string
  weapon: string
  tierName: string
  iconUrl: string | null
}

interface SkinPickerProps {
  /** displayName listesi */
  selected: string[]
  onChange: (skins: string[]) => void
}

const MAX_RESULTS = 60

// Türkçe locale'de "I".toLowerCase() = "ı" olur; İngilizce skin adları bulunsun diye iki taraf da aynı biçime çevrilir.
const norm = (text: string) => text.replace(/[İıI]/g, 'i').toLocaleLowerCase('en-US')

const TIER_COLORS: Record<string, string> = {
  Select: '#4a9eff',
  Deluxe: '#47e547',
  Premium: '#c470e8',
  Exclusive: '#f5a623',
  Ultra: '#e8c83b',
  Melee: '#f07070',
}

/** Skin arama ve seçme. Liste formun içinde açılır; kayan panelde kesilmez. */
export function SkinPicker({ selected, onChange }: SkinPickerProps) {
  const listId = useId()
  const [skins, setSkins] = useState<ValorantSkin[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  useEffect(() => {
    let alive = true
    fetch('/api/valorant-skins')
      .then(res => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data: unknown) => { if (alive) setSkins(Array.isArray(data) ? data : []) })
      .catch(() => { if (alive) { setSkins([]); setFailed(true) } })
    return () => { alive = false }
  }, [])

  const needle = norm(query.trim())
  const matches = (skins ?? []).filter(s => !needle || norm(s.displayName).includes(needle) || norm(s.weapon).includes(needle))
  const shown = matches.slice(0, MAX_RESULTS)
  const toggle = (name: string) =>
    onChange(selected.includes(name) ? selected.filter(n => n !== name) : [...selected, name])

  return (
    <div
      className="ws-skins"
      onKeyDown={e => {
        if (e.key !== 'Escape' || !open) return
        e.stopPropagation()   // yalnızca liste kapansın, form açık kalsın
        setOpen(false)
      }}
    >
      {selected.length > 0 ? (
        <ul className="ws-chips" aria-label="Seçili skinler">
          {selected.map(name => (
            <li key={name}>
              <button type="button" className="ws-chip" onClick={() => toggle(name)} aria-label={`${name} skinini çıkar`}>
                {name} <X size={12} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="ws-search">
        <Search size={14} aria-hidden="true" />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={e => { setQuery(e.target.value); setOpen(true) }}
          onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }}
          placeholder="Skin veya silah ara (ör. Reaver, Vandal)"
          aria-label="Skin ara"
          aria-controls={open ? listId : undefined}
          autoComplete="off"
          spellCheck={false}
        />
      </div>
      {open ? (
        <div className="ws-skin-list" id={listId}>
          {skins === null ? <p>Skin listesi yükleniyor</p>
            : failed ? <p>Skin listesi alınamadı. Hesabı skinsiz kaydedip sonra ekleyebilirsin.</p>
            : shown.length === 0 ? <p>“{query}” için skin bulunamadı.</p>
            : (
              <ul>
                {shown.map(skin => {
                  const on = selected.includes(skin.displayName)
                  return (
                    <li key={skin.uuid}>
                      <button type="button" aria-pressed={on} onClick={() => toggle(skin.displayName)}>
                        {skin.iconUrl
                          /* eslint-disable-next-line @next/next/no-img-element */
                          ? <img src={skin.iconUrl} alt="" loading="lazy" />
                          : <span className="ws-skin-blank" />}
                        <span>{skin.displayName}</span>
                        <small style={{ color: TIER_COLORS[skin.tierName] ?? 'var(--mid-fg)' }}>{skin.tierName}</small>
                        <Check size={14} aria-hidden="true" style={{ visibility: on ? 'visible' : 'hidden' }} />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          <footer>
            <span>{matches.length > shown.length ? `${matches.length} sonuçtan ilk ${shown.length}` : `${matches.length} sonuç`}</span>
            <button type="button" className="ws-link" onClick={() => setOpen(false)}>Listeyi kapat</button>
          </footer>
        </div>
      ) : null}
    </div>
  )
}
