'use client'

import { useEffect } from 'react'
import { Inbox, RefreshCw } from 'lucide-react'
import { describeError, riotAmApi } from '../api-client'
import { MAILBOX_POLL_MS } from '../constants'
import { useApiResource } from '../hooks/useApiResource'
import { formatDateTime } from '../view-model'
import { Notice } from './Modal'

interface MailboxMessagesProps {
  operationId: string
  signal: number
}

/** Messages of the operation's new mailbox. Rendered strictly as text (never HTML). */
export function MailboxMessages({ operationId, signal }: MailboxMessagesProps) {
  const resource = useApiResource(`mailbox:${operationId}`, () => riotAmApi.getMailbox(operationId), signal)
  const { refresh } = resource

  useEffect(() => {
    const timer = setInterval(refresh, MAILBOX_POLL_MS)
    return () => clearInterval(timer)
  }, [refresh])

  const messages = resource.data?.messages ?? []

  return (
    <section aria-labelledby={`riot-am-mailbox-${operationId}`} className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <h4 id={`riot-am-mailbox-${operationId}`} className="section-head flex items-center gap-2" style={{ paddingTop: 0 }}>
          <Inbox size={12} aria-hidden="true" /> Yeni e-posta kutusu <span className="count">{messages.length}</span>
        </h4>
        <span style={{ flex: 1 }} />
        <button
          type="button"
          className="icon-btn"
          onClick={refresh}
          disabled={resource.refreshing}
          aria-label="Gelen kutusunu yenile"
          title="Yenile (otomatik: 15 sn)"
        >
          <RefreshCw size={12} className={resource.refreshing ? 'animate-spin' : undefined} aria-hidden="true" />
        </button>
      </div>
      {resource.error ? <Notice tone="var(--pink)">{describeError(resource.error)}</Notice> : null}
      {resource.initialLoading ? (
        <div className="skel-card" style={{ minHeight: 56 }} aria-busy="true" aria-label="Gelen kutusu yükleniyor">
          <div className="skel-line" style={{ width: '45%' }} />
        </div>
      ) : messages.length === 0 ? (
        <p className="font-mono" style={{ fontSize: 11, color: 'var(--mid-fg)' }}>
          Gelen kutusu boş. Riot doğrulama e-postası geldiğinde burada görünür.
        </p>
      ) : (
        <ul className="flex flex-col gap-2" aria-live="polite">
          {messages.map(message => (
            <li
              key={message.id}
              style={{ border: '1px solid var(--border-dim)', borderRadius: 'var(--radius)', padding: '8px 10px', minWidth: 0 }}
            >
              <div className="flex gap-2 flex-wrap items-baseline font-mono" style={{ fontSize: 11 }}>
                <span style={{ color: 'var(--text)', fontWeight: 600, overflowWrap: 'anywhere' }}>{message.subject || '(konu yok)'}</span>
                <span style={{ color: 'var(--mid-fg)', overflowWrap: 'anywhere' }}>{message.from}</span>
                <span style={{ flex: 1 }} />
                <time dateTime={message.receivedAt} style={{ color: 'var(--mid-fg)' }}>
                  {formatDateTime(message.receivedAt)}
                </time>
              </div>
              {message.textPreview ? (
                <p
                  className="font-mono"
                  style={{ fontSize: 11, color: 'var(--text-dim)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', marginTop: 4 }}
                >
                  {message.textPreview}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
