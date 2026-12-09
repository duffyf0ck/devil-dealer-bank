'use client'

import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import type { OperationView } from '../../api/contract'
import { toApiError } from '../api-client'
import {
  AUTO_ADVANCE_STORAGE_KEY,
  AUTO_EVIDENCE_POLL_MS,
  AUTO_POLL_MAX_MS,
  AUTO_SESSION_POLL_MS,
} from '../constants'
import {
  autoStepKey,
  nextAutoStep,
  nextPollInterval,
  type AutoDialog,
  type AutoPollAction,
  type AutoRunAction,
} from '../view-model'

const preferenceListeners = new Set<() => void>()

function readPreference(): boolean {
  try {
    return window.localStorage.getItem(AUTO_ADVANCE_STORAGE_KEY) !== 'off'
  } catch {
    // Storage can be blocked (private mode, policy); the default (on) applies.
    return true
  }
}

function subscribePreference(listener: () => void): () => void {
  preferenceListeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    preferenceListeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

function writePreference(value: boolean): void {
  try {
    window.localStorage.setItem(AUTO_ADVANCE_STORAGE_KEY, value ? 'on' : 'off')
  } catch {
    // Not persisted; the choice still applies until the page is reloaded.
  }
  preferenceListeners.forEach(listener => listener())
}

/** Per-browser "Otomatik ilerle" preference (default on); the server snapshot is always "on". */
export function useAutoAdvancePreference(): [boolean, (value: boolean) => void] {
  const enabled = useSyncExternalStore(subscribePreference, readPreference, () => true)
  return [enabled, writePreference]
}

export interface AutoAdvanceOptions {
  enabled: boolean
  operation: OperationView
  providerIsMock: boolean | null
  dialogOpen: boolean
  busy: boolean
  codeRequested: boolean
  /** Runs an action with the normal busy UI; resolves `false` when it failed (the error is already shown). */
  run: (action: AutoRunAction) => Promise<boolean>
  /** One silent attempt. Throws on unexpected errors; expected "not yet" answers are filtered by the hook. */
  poll: (action: AutoPollAction) => Promise<void>
  openDialog: (dialog: AutoDialog) => void
  /** Auto mode stopped for this operation; `error` is `null` when the failing step already showed its own error. */
  onHalt: (error: unknown) => void
}

/**
 * Drives an operation forward by itself (see `nextAutoStep`). Returns the action being polled
 * silently, if any, for the status line, plus `claim` for steps started outside the hook.
 */
export function useAutoAdvance(options: AutoAdvanceOptions) {
  const { enabled, operation, providerIsMock, dialogOpen, busy, codeRequested } = options
  const latest = useRef(options)
  useEffect(() => {
    latest.current = options
  })
  const fired = useRef(new Set<string>())

  const step = useMemo(
    () => (enabled ? nextAutoStep(operation, { providerIsMock, dialogOpen, busy, codeRequested }) : null),
    [enabled, operation, providerIsMock, dialogOpen, busy, codeRequested],
  )
  const stepKey = step ? autoStepKey(operation, step) : null
  const operationId = operation.id

  // One-shot steps: run an action or open a dialog, at most once per (operation, status, version).
  useEffect(() => {
    if (!step || !stepKey || (step.kind !== 'run' && step.kind !== 'dialog')) return
    if (fired.current.has(stepKey)) return
    fired.current.add(stepKey)
    if (step.kind === 'dialog') {
      latest.current.openDialog(step.dialog)
      return
    }
    void latest.current.run(step.action).then(ok => {
      if (!ok) latest.current.onHalt(null)
    })
  }, [step, stepKey])

  // Silent polling: session check / final verification / e-mail confirmation.
  const pollAction: AutoPollAction | null = step && (step.kind === 'poll-session' || step.kind === 'wait-evidence') ? step.action : null
  useEffect(() => {
    if (!pollAction) return
    const base = pollAction === 'confirm-email-change' ? AUTO_EVIDENCE_POLL_MS : AUTO_SESSION_POLL_MS
    let interval = base
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const schedule = (delay: number) => {
      timer = setTimeout(() => void tick(), delay)
    }
    const tick = async () => {
      if (cancelled) return
      const current = latest.current
      if (current.busy || current.dialogOpen) {
        schedule(interval)
        return
      }
      try {
        await current.poll(pollAction)
        interval = nextPollInterval(interval, false, base, AUTO_POLL_MAX_MS)
      } catch (err) {
        if (toApiError(err).status !== 429) {
          // Unexpected failure: stop automatic polling for this operation and surface the error.
          cancelled = true
          latest.current.onHalt(err)
          return
        }
        interval = nextPollInterval(interval, true, base, AUTO_POLL_MAX_MS)
      }
      if (!cancelled) schedule(interval)
    }
    schedule(0)
    return () => {
      cancelled = true
      if (timer !== undefined) clearTimeout(timer)
    }
  }, [pollAction, operationId])

  const claim = useCallback(
    (next: Pick<OperationView, 'id' | 'status' | 'version'>, action: AutoRunAction) =>
      fired.current.add(autoStepKey(next, { kind: 'run', action })),
    [],
  )

  return { polling: pollAction, claim }
}
