'use client'

import { useEffect, type ReactNode } from 'react'
import { Dialog } from '@base-ui/react/dialog'

interface SidePanelProps {
  open: boolean
  /** true: sayfanın içinde sütun; false: üstte açılan çekmece */
  inline: boolean
  side: 'left' | 'right'
  label: string
  onClose: () => void
  children: ReactNode
}

const EDITABLE = 'input, textarea, select, [contenteditable="true"]'

/** Geniş ekranda sütun, dar ekranda çekmece. Çekmecede odak ve Esc yönetimi Dialog'a aittir. */
export function SidePanel({ open, inline, side, label, onClose, children }: SidePanelProps) {
  useEffect(() => {
    if (!open || !inline || side === 'left') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (e.target instanceof Element && e.target.closest(EDITABLE)) return
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, inline, side, onClose])

  if (inline) {
    return open ? <aside className={`ws-aside ws-aside-${side}`} aria-label={label}>{children}</aside> : null
  }
  return (
    <Dialog.Root open={open} onOpenChange={next => { if (!next) onClose() }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="ws-backdrop" />
        <Dialog.Popup className={`ws-sheet ws-sheet-${side}`} aria-label={label}>{children}</Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
