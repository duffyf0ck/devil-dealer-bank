'use client'

import type { AccountView } from '../../api/contract'
import { riotAmApi, type RiotAmApiError } from '../api-client'
import { useApiResource } from './useApiResource'

export interface AccountsState {
  accounts: AccountView[]
  loading: boolean
  refreshing: boolean
  error: RiotAmApiError | null
  refresh: () => void
}

/** Account list; `enabled=false` (signed out) stops fetching. `signal` changes trigger a refetch (SSE). */
export function useAccounts(enabled: boolean, signal: number): AccountsState {
  const resource = useApiResource(enabled ? 'accounts' : null, riotAmApi.listAccounts, signal)
  return {
    accounts: resource.data?.accounts ?? [],
    loading: resource.initialLoading,
    refreshing: resource.refreshing,
    error: resource.error,
    refresh: resource.refresh,
  }
}
