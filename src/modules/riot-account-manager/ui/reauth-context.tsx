'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { SessionView } from '../api/contract'
import { ReauthDialog } from './components/ReauthDialog'

type RequestReauth = () => Promise<boolean>

const ReauthContext = createContext<RequestReauth | null>(null)

/**
 * Lets any credential field ask for operator re-authentication and await the result.
 * Resolves `true` after a successful POST /auth/reauth, `false` when the dialog is dismissed.
 */
export function ReauthProvider({
  children,
  onSession,
}: {
  children: ReactNode
  onSession: (session: SessionView) => void
}) {
  const [open, setOpen] = useState(false)
  const pending = useRef<((ok: boolean) => void) | null>(null)

  const settle = useCallback((ok: boolean) => {
    const resolve = pending.current
    pending.current = null
    setOpen(false)
    resolve?.(ok)
  }, [])

  const requestReauth = useCallback<RequestReauth>(
    () =>
      new Promise<boolean>(resolve => {
        // A second request while the dialog is open supersedes the first (which resolves false).
        pending.current?.(false)
        pending.current = resolve
        setOpen(true)
      }),
    [],
  )

  // Never leave a caller waiting after unmount.
  useEffect(
    () => () => {
      pending.current?.(false)
      pending.current = null
    },
    [],
  )

  return (
    <ReauthContext.Provider value={requestReauth}>
      {children}
      <ReauthDialog
        open={open}
        onCancel={() => settle(false)}
        onSuccess={session => {
          onSession(session)
          settle(true)
        }}
      />
    </ReauthContext.Provider>
  )
}

export function useReauth(): RequestReauth {
  const requestReauth = useContext(ReauthContext)
  if (!requestReauth) throw new Error('useReauth must be used inside <ReauthProvider>')
  return requestReauth
}
