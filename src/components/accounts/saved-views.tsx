'use client'

import { useMemo, useState } from 'react'
import { Bookmark, Check, Plus, X } from 'lucide-react'
import { useStoredText } from '@/hooks/use-stored-choice'
import { BUILT_IN_VIEWS, DEFAULT_VIEW, isSameView, parseViews, saveView, VIEW_NAME_LENGTH, type ListView, type SavedView } from '@/lib/saved-views'

interface SavedViewsProps {
  current: ListView
  countOf: (view: ListView) => number
  onOpen: (view: ListView) => void
}

function NameField({ onSave, onCancel }: { onSave: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const save = () => { if (name.trim()) onSave(name) }
  return (
    <div className="ws-inline-field ws-view-name">
      <input className="pixel-input" autoFocus value={name} maxLength={VIEW_NAME_LENGTH} placeholder="Görünüm adı" aria-label="Görünüm adı" onChange={e => setName(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); save() } else if (e.key === 'Escape') { e.stopPropagation(); onCancel() } }} />
      <button type="button" className="ghost-btn" disabled={!name.trim()} onClick={save}>Kaydet</button>
    </div>
  )
}

/** Tek tıkla açılan filtre, gruplama ve sıralama birleşimleri. */
export function SavedViews({ current, countOf, onOpen }: SavedViewsProps) {
  const [stored, setStored] = useStoredText('dd:accounts:saved-views')
  const [naming, setNaming] = useState(false)
  const own = useMemo(() => parseViews(stored), [stored])
  const write = (views: SavedView[]) => setStored(JSON.stringify(views))
  const known = [DEFAULT_VIEW, ...BUILT_IN_VIEWS, ...own].some(v => isSameView(v, current))

  const row = (view: SavedView, removable: boolean) => {
    const active = isSameView(view, current)
    return (
      <li key={`${removable}:${view.name}`} className={removable ? 'ws-view-own' : undefined}>
        <button type="button" className="ws-cat" aria-pressed={active} onClick={() => onOpen(active ? DEFAULT_VIEW : view)}>
          <span className="ws-cat-icon"><Bookmark size={14} aria-hidden="true" /></span>
          <span className="ws-cat-label" title={view.name}>{view.name}</span>
          {active ? <Check size={14} strokeWidth={2.5} aria-hidden="true" /> : null}
          <span className="ws-count">{countOf(view)}</span>
        </button>
        {removable ? <button type="button" className="icon-btn" title="Görünümü sil" aria-label={`${view.name} görünümünü sil`} onClick={() => write(own.filter(v => v !== view))}><X size={13} aria-hidden="true" /></button> : null}
      </li>
    )
  }

  return (
    <section className="ws-cat-group" data-group="views">
      <div className="ws-cat-head"><h2>Görünümler</h2></div>
      <ul>{BUILT_IN_VIEWS.map(v => row(v, false))}{own.map(v => row(v, true))}</ul>
      {naming ? <NameField onCancel={() => setNaming(false)} onSave={name => { write(saveView(own, name, current)); setNaming(false) }} />
        : known ? null : <button type="button" className="ws-link ws-view-save" onClick={() => setNaming(true)}><Plus size={13} aria-hidden="true" /> Bu görünümü kaydet</button>}
    </section>
  )
}
