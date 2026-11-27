'use client'

import type { ReactNode } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'

interface ModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: ReactNode
  /** Accent colour token for the left edge (existing CSS variables only). */
  accent?: string
  children: ReactNode
}

/**
 * Accessible dialog (focus trap, Escape, focus restore via base-ui) styled like the
 * existing Devil Dealer modals.
 */
export function Modal({ open, onOpenChange, title, description, accent = 'var(--purple)', children }: ModalProps) {
  return (
    <Dialog open={open} onOpenChange={next => onOpenChange(next)}>
      <DialogContent
        className="sm:max-w-lg"
        style={{
          background: 'var(--card)',
          border: '1px solid var(--border)',
          borderRadius: 8,
          boxShadow: `0 0 40px rgba(139,92,246,0.12), inset 2px 0 0 ${accent}`,
          maxHeight: '90vh',
          overflowY: 'auto',
          color: 'var(--text)',
        }}
      >
        <DialogTitle
          className="font-pixel"
          style={{ fontSize: 9, letterSpacing: '0.12em', color: accent, lineHeight: 1.6, paddingRight: 32 }}
        >
          {title}
        </DialogTitle>
        {description ? (
          <DialogDescription
            render={<div />}
            style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.6 }}
          >
            {description}
          </DialogDescription>
        ) : null}
        {children}
      </DialogContent>
    </Dialog>
  )
}

export function FieldLabel({ htmlFor, children }: { htmlFor?: string; children: ReactNode }) {
  return (
    <label
      htmlFor={htmlFor}
      className="font-mono"
      style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.1em', color: 'var(--mid-fg)', textTransform: 'uppercase' }}
    >
      {children}
    </label>
  )
}

export function InlineError({ message, id }: { message: string | null | undefined; id?: string }) {
  if (!message) return null
  return (
    <p
      id={id}
      role="alert"
      className="font-mono"
      style={{ fontSize: 11, fontWeight: 600, color: 'var(--pink)', letterSpacing: '0.04em', lineHeight: 1.5 }}
    >
      {message}
    </p>
  )
}

export function Notice({
  tone = 'var(--gold)',
  title,
  children,
}: {
  tone?: string
  title?: string
  children: ReactNode
}) {
  return (
    <div
      role="note"
      style={{
        border: `1px solid ${tone}`,
        borderLeftWidth: 3,
        borderRadius: 'var(--radius)',
        background: 'var(--card)',
        padding: '10px 12px',
        fontFamily: 'var(--font-mono)',
        fontSize: 12,
        lineHeight: 1.6,
        color: 'var(--text-dim)',
      }}
    >
      {title ? (
        <div style={{ color: tone, fontWeight: 700, letterSpacing: '0.06em', marginBottom: 4 }}>{title}</div>
      ) : null}
      {children}
    </div>
  )
}

export function Pill({ tone, children, title }: { tone: string; children: ReactNode; title?: string }) {
  return (
    <span
      className="badge"
      title={title}
      style={{ color: tone, borderColor: tone, background: 'transparent', whiteSpace: 'nowrap' }}
    >
      {children}
    </span>
  )
}
