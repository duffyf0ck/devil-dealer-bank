'use client'

import { useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import type { FacetOption } from '@/lib/account-view'

export interface CategoryGroup {
  key: string
  title: string
  options: FacetOption[]
  selected: readonly string[]
  iconOf?: (value: string) => ReactNode
  /** Başlığın sağındaki küçük işlem */
  action?: ReactNode
  /** Seçenekler yerine gösterilecek içerik (ör. etiket yönetimi) */
  body?: ReactNode
  /** Hiç dolu seçenek yokken gösterilen açıklama */
  hint?: string
  /** "4 boş etiketi göster" metnindeki ad */
  emptyNoun?: string
}

interface CategorySidebarProps {
  groups: CategoryGroup[]
  onToggle: (group: string, value: string) => void
  /** Veri gelene kadar kategoriler boş görünmesin */
  ready?: boolean
  /** Kategorilerin üstündeki bölüm */
  top?: ReactNode
}

function Option({ option, active, icon, onToggle }: { option: FacetOption; active: boolean; icon?: ReactNode; onToggle: () => void }) {
  return (
    <li>
      <button type="button" className="ws-cat" aria-pressed={active} data-zero={option.count === 0 && !active ? '' : undefined} onClick={onToggle}>
        {icon ? <span className="ws-cat-icon">{icon}</span> : null}
        <span className="ws-cat-label" title={option.label}>{option.label}</span>
        {active ? <Check size={14} strokeWidth={2.5} aria-hidden="true" /> : null}
        <span className="ws-count">{option.count}</span>
      </button>
    </li>
  )
}

function Group({ group, onToggle }: { group: CategoryGroup; onToggle: (value: string) => void }) {
  const [showEmpty, setShowEmpty] = useState(false)
  const filled = group.options.filter(o => o.total > 0 || group.selected.includes(o.value))
  const empty = group.options.filter(o => o.total === 0 && !group.selected.includes(o.value))
  const visible = showEmpty ? group.options : filled

  return (
    <section className="ws-cat-group" data-group={group.key}>
      <div className="ws-cat-head">
        <h2>{group.title}</h2>
        {group.action}
      </div>
      {group.body ?? (
        <>
          {filled.length === 0 && group.hint ? <p className="ws-hint">{group.hint}</p> : null}
          {visible.length > 0 ? (
            <ul>
              {visible.map(option => (
                <Option
                  key={option.value}
                  option={option}
                  active={group.selected.includes(option.value)}
                  icon={group.iconOf?.(option.value)}
                  onToggle={() => onToggle(option.value)}
                />
              ))}
            </ul>
          ) : null}
          {empty.length > 0 && group.emptyNoun ? (
            <button type="button" className="ws-link" aria-expanded={showEmpty} onClick={() => setShowEmpty(v => !v)}>
              {showEmpty ? 'Boş olanları gizle' : `${empty.length} boş ${group.emptyNoun} göster`}
            </button>
          ) : null}
        </>
      )}
    </section>
  )
}

export function CategorySidebar({ groups, onToggle, ready = true, top }: CategorySidebarProps) {
  if (!ready) return null
  const shown = groups.filter(g => g.options.length > 0 || g.body || g.hint)
  return (
    <div className="ws-cats">
      {top}
      {shown.map(group => <Group key={group.key} group={group} onToggle={value => onToggle(group.key, value)} />)}
    </div>
  )
}
