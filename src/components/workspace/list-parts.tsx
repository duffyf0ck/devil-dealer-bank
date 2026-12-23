'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

interface CheckboxProps {
  checked: boolean
  mixed?: boolean
  label: string
  onChange: (checked: boolean) => void
}

export function Checkbox({ checked, mixed = false, label, onChange }: CheckboxProps) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { if (ref.current) ref.current.indeterminate = mixed }, [mixed])
  return (
    <label className="ws-check" onClick={e => e.stopPropagation()}>
      <input ref={ref} type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} aria-label={label} />
    </label>
  )
}

/** Durum gruplarının rengi; değerleri workspace.css içindeki `[data-tone]` kuralları verir. */
export type Tone = 'green' | 'rose' | 'gold' | 'blue' | 'slate'

interface GroupHeadProps {
  label: string
  count: number
  icon?: ReactNode
  note?: string
  collapsed: boolean
  onToggle: () => void
  leading?: ReactNode
}

export function GroupHead({ label, count, icon, note, collapsed, onToggle, leading }: GroupHeadProps) {
  return (
    <div className="ws-group-head">
      {leading}
      <h3>
        <button type="button" aria-expanded={!collapsed} onClick={onToggle}>
          <ChevronDown size={15} className="ws-chevron" aria-hidden="true" />
          {icon}
          <span className="ws-group-label">{label}</span>
          <span className="ws-count">{count}</span>
        </button>
      </h3>
      {note ? <span className="ws-group-note">{note}</span> : null}
    </div>
  )
}

export function ListSkeleton({ label }: { label: string }) {
  return (
    <div className="ws-list" aria-busy="true" aria-label={label}>
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="ws-skel-row" aria-hidden="true">
          <span className="skel-line" style={{ width: `${26 + ((i * 7) % 14)}%` }} />
          <span className="skel-line" style={{ width: '14%' }} />
          <span className="skel-line" style={{ width: '18%' }} />
          <span className="skel-line" style={{ width: '10%' }} />
        </div>
      ))}
    </div>
  )
}

export function StateBlock({ title, children, actions, tone }: { title: string; children: ReactNode; actions?: ReactNode; tone?: 'error' }) {
  return (
    <div className="ws-state" data-tone={tone} role={tone === 'error' ? 'alert' : undefined}>
      <h2>{title}</h2>
      <p>{children}</p>
      {actions ? <div className="ws-state-actions">{actions}</div> : null}
    </div>
  )
}
