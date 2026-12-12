/** Running build: package version + git branch@commit (inlined at startup by next.config.ts). */
const VERSION = process.env.APP_VERSION ?? '0.0.0'
const BRANCH = process.env.APP_GIT_BRANCH ?? ''
const COMMIT = process.env.APP_GIT_COMMIT ?? ''
const TAG = process.env.APP_GIT_TAG ?? ''
const DIRTY = process.env.APP_GIT_DIRTY === '1'
const STARTED_AT = process.env.APP_STARTED_AT ?? ''

function startedLabel(): string {
  if (!STARTED_AT) return ''
  const date = new Date(STARTED_AT)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('tr-TR')
}

export function VersionBadge() {
  const source = [BRANCH, COMMIT].filter(Boolean).join('@')
  const title = [
    `Sürüm v${VERSION}`,
    TAG ? `etiket ${TAG}` : null,
    source ? `kaynak ${source}` : null,
    DIRTY ? 'commit edilmemiş değişiklik var' : null,
    startedLabel() ? `başlatıldı ${startedLabel()}` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <span
      title={title}
      aria-label={title}
      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontFamily: 'var(--font-mono)', fontSize: '10px', letterSpacing: '0.06em', textTransform: 'none' }}
    >
      <span style={{ color: 'var(--gold)', fontWeight: 600 }}>v{VERSION}</span>
      {source ? <span style={{ color: 'var(--mid-fg)' }}>{source}</span> : null}
      {DIRTY ? <span style={{ color: 'var(--pink)' }}>+değişiklik</span> : null}
    </span>
  )
}
