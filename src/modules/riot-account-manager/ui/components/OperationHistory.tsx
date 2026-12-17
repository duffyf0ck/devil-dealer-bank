'use client'

import { useState } from 'react'
import { ChevronDown, ChevronRight, History } from 'lucide-react'
import type { OperationEventView, OperationView } from '../../api/contract'
import { describeError, riotAmApi, type RiotAmApiError } from '../api-client'
import { STATUS_LABELS, STATUS_TONES, errorText, formatDateTime } from '../view-model'
import { Notice, Pill } from './Modal'

/** Chronological event list (oldest first, as returned by the API). Messages are server templates, rendered as text. */
export function EventTimeline({ events }: { events: OperationEventView[] }) {
  if (events.length === 0) {
    return (
      <p className="font-mono" style={{ fontSize: 11, color: 'var(--mid-fg)' }}>
        Henüz olay yok.
      </p>
    )
  }
  return (
    <ol className="flex flex-col gap-1" aria-label="İşlem olayları">
      {events.map(event => (
        <li key={event.id} className="flex gap-2 items-baseline" style={{ fontFamily: 'var(--font-mono)', fontSize: 11, lineHeight: 1.5 }}>
          <time dateTime={event.createdAt} style={{ color: 'var(--mid-fg)', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
            {formatDateTime(event.createdAt)}
          </time>
          <span style={{ color: STATUS_TONES[event.status], flexShrink: 0 }}>{STATUS_LABELS[event.status]}</span>
          <span style={{ color: 'var(--text-dim)', minWidth: 0, overflowWrap: 'anywhere' }}>{event.message}</span>
        </li>
      ))}
    </ol>
  )
}

interface ExpandedState {
  loading: boolean
  events: OperationEventView[] | null
  error: string | null
}

interface OperationHistoryProps {
  operations: OperationView[]
  loading: boolean
  error: RiotAmApiError | null
}

/** All operations of an account (newest first) with on-demand event history. */
export function OperationHistory({ operations, loading, error }: OperationHistoryProps) {
  const [expanded, setExpanded] = useState<Record<string, ExpandedState>>({})

  const toggle = async (operationId: string) => {
    if (expanded[operationId]) {
      setExpanded(previous => {
        const next = { ...previous }
        delete next[operationId]
        return next
      })
      return
    }
    setExpanded(previous => ({ ...previous, [operationId]: { loading: true, events: null, error: null } }))
    try {
      const detail = await riotAmApi.getOperation(operationId)
      setExpanded(previous =>
        previous[operationId] ? { ...previous, [operationId]: { loading: false, events: detail.events, error: null } } : previous,
      )
    } catch (err) {
      setExpanded(previous =>
        previous[operationId]
          ? { ...previous, [operationId]: { loading: false, events: null, error: describeError(err) } }
          : previous,
      )
    }
  }

  return (
    <section aria-labelledby="riot-am-history-title" className="flex flex-col gap-2">
      <h3 id="riot-am-history-title" className="section-head flex items-center gap-2" style={{ paddingTop: 0 }}>
        <History size={12} aria-hidden="true" /> İşlem geçmişi <span className="count">{operations.length}</span>
      </h3>
      {error ? <Notice tone="var(--pink)">{describeError(error)}</Notice> : null}
      {loading ? (
        <div className="skel-card" style={{ minHeight: 56 }} aria-busy="true" aria-label="Geçmiş yükleniyor">
          <div className="skel-line" style={{ width: '60%' }} />
        </div>
      ) : operations.length === 0 ? (
        <p className="font-mono" style={{ fontSize: 11, color: 'var(--mid-fg)' }}>
          Bu hesap için henüz işlem yapılmadı.
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {operations.map(operation => {
            const state = expanded[operation.id]
            const panelId = `riot-am-history-${operation.id}`
            return (
              <li key={operation.id} style={{ border: '1px solid var(--border-dim)', borderRadius: 'var(--radius)' }}>
                <button
                  type="button"
                  onClick={() => toggle(operation.id)}
                  aria-expanded={Boolean(state)}
                  aria-controls={panelId}
                  className="w-full text-left flex items-center gap-2 flex-wrap"
                  style={{ background: 'transparent', border: 'none', padding: '8px 10px', color: 'var(--text)' }}
                >
                  {state ? <ChevronDown size={12} aria-hidden="true" /> : <ChevronRight size={12} aria-hidden="true" />}
                  <Pill tone={STATUS_TONES[operation.status]}>{STATUS_LABELS[operation.status]}</Pill>
                  {operation.requiresReconciliation ? <Pill tone="var(--pink)">Uzlaştırma</Pill> : null}
                  <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                    {formatDateTime(operation.startedAt)}
                    {operation.finishedAt ? ` → ${formatDateTime(operation.finishedAt)}` : ''}
                  </span>
                  <span className="font-mono" style={{ fontSize: 11, color: 'var(--mid-fg)' }}>
                    deneme {operation.attempt}/{operation.maxAttempts}
                  </span>
                  {operation.errorCode ? (
                    <span className="font-mono" style={{ fontSize: 11, color: 'var(--pink)' }}>
                      {operation.errorMessage || errorText(operation.errorCode)}
                    </span>
                  ) : null}
                </button>
                {state ? (
                  <div id={panelId} style={{ padding: '0 10px 10px 30px' }}>
                    {state.loading ? (
                      <div className="skel-line" style={{ width: '50%' }} aria-busy="true" />
                    ) : state.error ? (
                      <p role="alert" className="font-mono" style={{ fontSize: 11, color: 'var(--pink)' }}>
                        {state.error}
                      </p>
                    ) : (
                      <EventTimeline events={state.events ?? []} />
                    )}
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
