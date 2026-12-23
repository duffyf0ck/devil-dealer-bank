'use client'

import { Search, SlidersHorizontal, X } from 'lucide-react'

interface StatusTabsProps<T extends string> {
  label: string
  tabs: readonly { value: T; label: string; count: number }[]
  value: T
  onChange: (value: T) => void
  /** Veri gelmeden "0" yazmamak için */
  ready?: boolean
}

export function StatusTabs<T extends string>({ label, tabs, value, onChange, ready = true }: StatusTabsProps<T>) {
  return (
    <div className="ws-tabs" role="group" aria-label={label}>
      {tabs.map(tab => (
        <button key={tab.value} type="button" className="ws-tab" data-tone={tab.value} data-zero={tab.count === 0 ? '' : undefined} aria-pressed={tab.value === value} onClick={() => onChange(tab.value)}>
          {tab.label}
          {ready ? <span className="ws-count">{tab.count}</span> : null}
        </button>
      ))}
    </div>
  )
}

export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <div className="ws-search">
      <Search size={16} aria-hidden="true" />
      <input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </div>
  )
}

interface LabeledSelectProps<T extends string> {
  label: string
  value: T
  options: Readonly<Record<T, string>>
  onChange: (value: T) => void
}

export function LabeledSelect<T extends string>({ label, value, options, onChange }: LabeledSelectProps<T>) {
  return (
    <label className="ws-select">
      <span>{label}</span>
      <select value={value} onChange={e => onChange(e.target.value as T)}>
        {(Object.entries(options) as [T, string][]).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </label>
  )
}

export function CategoriesButton({ count, onClick }: { count: number; onClick: () => void }) {
  return (
    <button type="button" className="ghost-btn ws-only-narrow" onClick={onClick}>
      <SlidersHorizontal size={15} aria-hidden="true" /> Kategoriler
      {count > 0 ? <span className="ws-count">{count}</span> : null}
    </button>
  )
}

export interface FilterChip {
  key: string
  group: string
  label: string
  onRemove: () => void
}

export function FilterChips({ chips, onClear }: { chips: FilterChip[]; onClear: () => void }) {
  if (chips.length === 0) return null
  return (
    <div className="ws-chips">
      {chips.map(chip => (
        <button key={chip.key} type="button" className="ws-chip" onClick={chip.onRemove} aria-label={`${chip.group}: ${chip.label} filtresini kaldır`}>
          <span className="ws-chip-group">{chip.group}</span> {chip.label}
          <X size={13} aria-hidden="true" />
        </button>
      ))}
      <button type="button" className="ws-link" onClick={onClear}>Hepsini temizle</button>
    </div>
  )
}
