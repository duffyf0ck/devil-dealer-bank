'use client'

import { useCallback } from 'react'
import type { OperationDetailResponse, OperationView } from '../../api/contract'
import { riotAmApi, type RiotAmApiError } from '../api-client'
import { useApiResource } from './useApiResource'

export interface OperationState {
  detail: OperationDetailResponse | null
  loading: boolean
  refreshing: boolean
  error: RiotAmApiError | null
  refresh: () => void
  /** Apply an OperationView returned by an action before the next refetch arrives. */
  applyOperation: (operation: OperationView) => void
}

/** One operation with its event history. `operationId === null` disables fetching. */
export function useOperation(operationId: string | null, signal: number): OperationState {
  const resource = useApiResource(
    operationId ? `operation:${operationId}` : null,
    () => riotAmApi.getOperation(operationId ?? ''),
    signal,
  )
  const { setData, refresh } = resource
  const applyOperation = useCallback(
    (operation: OperationView) => {
      setData(previous => (previous && previous.operation.id === operation.id ? { ...previous, operation } : previous))
      refresh()
    },
    [setData, refresh],
  )
  return {
    detail: resource.data,
    loading: resource.initialLoading,
    refreshing: resource.refreshing,
    error: resource.error,
    refresh,
    applyOperation,
  }
}

/** Past and present operations of one account (newest first). */
export function useAccountOperations(accountId: string | null, signal: number) {
  const resource = useApiResource(
    accountId ? `operations:${accountId}` : null,
    () => riotAmApi.listOperations(accountId ?? ''),
    signal,
  )
  return {
    operations: resource.data?.operations ?? [],
    loading: resource.initialLoading,
    error: resource.error,
    refresh: resource.refresh,
  }
}
