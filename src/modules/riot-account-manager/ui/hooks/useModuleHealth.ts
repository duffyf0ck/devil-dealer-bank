'use client'

import { useEffect } from 'react'
import type { ModuleHealthView } from '../../api/contract'
import { riotAmApi, type RiotAmApiError } from '../api-client'
import { HEALTH_REFRESH_MS } from '../constants'
import { useApiResource } from './useApiResource'

export interface ModuleHealthState {
  health: ModuleHealthView | null
  loading: boolean
  refreshing: boolean
  error: RiotAmApiError | null
  refresh: () => void
}

/** Module / provider / driver health, refreshed periodically while enabled. */
export function useModuleHealth(enabled: boolean): ModuleHealthState {
  const resource = useApiResource(enabled ? 'health' : null, riotAmApi.getHealth)
  const { refresh } = resource

  useEffect(() => {
    if (!enabled) return
    const timer = setInterval(refresh, HEALTH_REFRESH_MS)
    return () => clearInterval(timer)
  }, [enabled, refresh])

  return {
    health: resource.data,
    loading: resource.initialLoading,
    refreshing: resource.refreshing,
    error: resource.error,
    refresh,
  }
}
