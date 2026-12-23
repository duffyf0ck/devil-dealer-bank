'use client'

import { useState, type KeyboardEvent } from 'react'
import { Check, Lock, Pencil, Plus, Trash2, X } from 'lucide-react'
import type { Tag } from '@/types'

function NewTagField({ onCreate }: { onCreate: (name: string) => Promise<unknown> }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    if (!name.trim() || busy) return
    setBusy(true)
    if (await onCreate(name)) setName('')
    setBusy(false)
  }

  return (
    <div className="ws-inline-field">
      <input
        className="pixel-input"
        value={name}
        onChange={e => setName(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void submit() } }}
        placeholder="Yeni etiket"
        aria-label="Yeni etiket adı"
        maxLength={32}
      />
      <button type="button" className="ghost-btn" onClick={() => void submit()} disabled={busy || !name.trim()}>
        <Plus size={14} aria-hidden="true" /> Ekle
      </button>
    </div>
  )
}

interface TagPickerProps {
  tags: Tag[]
  selected: readonly string[]
  onChange: (ids: string[]) => void
  onCreate: (name: string) => Promise<Tag | null>
}

/** Hesaba etiket takıp çıkarma. */
export function TagPicker({ tags, selected, onChange, onCreate }: TagPickerProps) {
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id])
  return (
    <div className="ws-tag-picker">
      <div className="ws-tag-list">
        {tags.map(tag => {
          const active = selected.includes(tag.id)
          return (
            <button key={tag.id} type="button" className="ws-tag" aria-pressed={active} onClick={() => toggle(tag.id)}>
              {active ? <Check size={13} strokeWidth={2.5} aria-hidden="true" /> : <Plus size={13} aria-hidden="true" />}
              {tag.tag_name}
            </button>
          )
        })}
      </div>
      <NewTagField onCreate={async name => {
        const tag = await onCreate(name)
        if (tag) onChange([...selected, tag.id])
        return tag
      }} />
    </div>
  )
}

interface TagManagerProps {
  tags: Tag[]
  usage: ReadonlyMap<string, number>
  onCreate: (name: string) => Promise<Tag | null>
  onRename: (id: string, name: string) => Promise<boolean>
  onDelete: (tag: Tag) => void
}

/** Kategori menüsünde etiketleri ekleme, yeniden adlandırma ve silme. */
export function TagManager({ tags, usage, onCreate, onRename, onDelete }: TagManagerProps) {
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null)

  const save = async () => {
    if (!editing?.name.trim()) return
    if (await onRename(editing.id, editing.name)) setEditing(null)
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); void save() }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setEditing(null) }
  }

  return (
    <div className="ws-tag-manager">
      <ul>
        {tags.map(tag => editing?.id === tag.id ? (
          <li key={tag.id} className="ws-inline-field">
            <input className="pixel-input" autoFocus value={editing.name} maxLength={32} aria-label={`${tag.tag_name} için yeni ad`}
              onChange={e => setEditing({ id: tag.id, name: e.target.value })} onKeyDown={onKey} />
            <button type="button" className="icon-btn" onClick={() => void save()} disabled={!editing.name.trim()} aria-label="Adı kaydet" title="Kaydet"><Check size={14} aria-hidden="true" /></button>
            <button type="button" className="icon-btn" onClick={() => setEditing(null)} aria-label="Vazgeç" title="Vazgeç"><X size={14} aria-hidden="true" /></button>
          </li>
        ) : (
          <li key={tag.id}>
            <span className="ws-cat-label" title={tag.tag_name}>{tag.tag_name}</span>
            <span className="ws-count">{usage.get(tag.id) ?? 0}</span>
            {tag.is_system ? (
              <span className="ws-tag-lock" title="Sistem etiketi: adı değişmez, silinmez"><Lock size={13} aria-hidden="true" /><span className="sr-only">Sistem etiketi</span></span>
            ) : (
              <>
                <button type="button" className="icon-btn" onClick={() => setEditing({ id: tag.id, name: tag.tag_name })} aria-label={`${tag.tag_name} adını değiştir`} title="Adını değiştir"><Pencil size={13} aria-hidden="true" /></button>
                <button type="button" className="icon-btn" onClick={() => onDelete(tag)} aria-label={`${tag.tag_name} etiketini sil`} title="Sil"><Trash2 size={13} aria-hidden="true" /></button>
              </>
            )}
          </li>
        ))}
      </ul>
      <NewTagField onCreate={onCreate} />
    </div>
  )
}
