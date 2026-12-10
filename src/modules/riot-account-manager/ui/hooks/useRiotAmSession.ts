'use client'

import { useCallback, useEffect } from 'react'
import type { SessionView } from '../../api/contract'
import { riotAmApi, subscribeUnauthenticated, type RiotAmApiError } from '../api-client'
import { useApiResource } from './useApiResource'

export interface RiotAmSessionState {
  session: SessionView | null
  loading: boolean
  error: RiotAmApiError | null
  refresh: () => void
  login: (email: string, password: string) => Promise<SessionView>
  logout: () => Promise<void>
  /** Apply a SessionView returned by another endpoint (e.g. reauth). */
  applySession: (session: SessionView) => void
}

export function useRiotAmSession(): RiotAmSessionState {
  const resource = useApiResource<SessionView>('session', riotAmApi.getSession)
  const { refresh, setData } = resource

  // Any protected endpoint answering 401 means the module session ended: re-check.
  useEffect(() => subscribeUnauthenticated(refresh), [refresh])

  const applySession = useCallback((session: SessionView) => setData(() => session), [setData])

  const login = useCallback(
    async (email: string, password: string) => {
      const session = await riotAmApi.login({ email, password })
      applySession(session)
      return session
    },
    [applySession],
  )

  const logout = useCallback(async () => {
    const session = await riotAmApi.logout()
    applySession(session)
  }, [applySession])

  return {
    session: resource.data,
    loading: resource.initialLoading,
    error: resource.error,
    refresh,
    login,
    logout,
    applySession,
  }
}
