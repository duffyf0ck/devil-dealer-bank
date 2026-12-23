import type { ReactNode } from 'react'

export const REQUIRED_MESSAGE = 'Bu alanı doldur'

interface FieldProps {
  label: string
  required?: boolean
  /** Alanın kendi hatası; girdi `aria-describedby` ile `errorId`ye bağlanır */
  error?: string | false
  errorId?: string
  action?: ReactNode
  children: ReactNode
}

export function Field({ label, required = false, error, errorId, action, children }: FieldProps) {
  return (
    <div className="ws-field">
      <label>
        <span>{label}{required ? <span className="ws-required" title="Zorunlu"> *</span> : null}</span>
        {children}
      </label>
      {error ? <span className="ws-error" id={errorId}>{error}</span> : null}
      {action}
    </div>
  )
}

/** Gönderilemeyen formda imleci ilk hatalı alana götürür. */
export function focusField(form: HTMLFormElement, name: string) {
  const field = form.elements.namedItem(name)
  if (field instanceof HTMLElement) field.focus()
}
