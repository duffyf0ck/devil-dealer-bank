'use client'

import { Ban, Check, CircleX } from 'lucide-react'
import type { OperationView } from '../../api/contract'
import { STATUS_LABELS, STATUS_TONES, stepperSteps, type StepState } from '../view-model'
import { Pill } from './Modal'

const STEP_TONES: Record<StepState, string> = {
  done: 'var(--green)',
  current: 'var(--purple)',
  upcoming: 'var(--dim-fg)',
  failed: 'var(--pink)',
  cancelled: 'var(--mid-fg)',
}

const STEP_STATE_TEXT: Record<StepState, string> = {
  done: 'tamamlandı',
  current: 'şu anki adım',
  upcoming: 'sırada',
  failed: 'başarısız',
  cancelled: 'iptal edildi',
}

/** Happy-path progress (STEPPER_ORDER) with FAILED / CANCELLED / reconciliation badges. */
export function StatusStepper({ operation }: { operation: Pick<OperationView, 'status' | 'checkpoints' | 'requiresReconciliation'> }) {
  const steps = stepperSteps(operation)
  const offPath = operation.status === 'FAILED' || operation.status === 'CANCELLED'

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 flex-wrap">
        <Pill tone={STATUS_TONES[operation.status]}>{STATUS_LABELS[operation.status]}</Pill>
        {operation.requiresReconciliation ? <Pill tone="var(--pink)">Uzlaştırma gerekli</Pill> : null}
      </div>
      <ol
        aria-label="İşlem adımları"
        className="grid gap-1"
        style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(118px, 1fr))' }}
      >
        {steps.map((step, index) => {
          const tone = STEP_TONES[step.state]
          return (
            <li
              key={step.status}
              aria-current={step.state === 'current' ? 'step' : undefined}
              className="flex items-center gap-2"
              style={{
                border: `1px solid ${step.state === 'upcoming' ? 'var(--border-dim)' : tone}`,
                borderRadius: 'var(--radius)',
                padding: '6px 8px',
                background: step.state === 'current' ? 'var(--purple-dim)' : 'transparent',
                minWidth: 0,
              }}
            >
              <span
                aria-hidden="true"
                className="font-mono"
                style={{
                  width: 18,
                  height: 18,
                  flexShrink: 0,
                  borderRadius: 99,
                  border: `1px solid ${tone}`,
                  color: tone,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 10,
                }}
              >
                {step.state === 'done' ? (
                  <Check size={10} strokeWidth={3} />
                ) : step.state === 'failed' ? (
                  <CircleX size={10} />
                ) : step.state === 'cancelled' ? (
                  <Ban size={10} />
                ) : (
                  index + 1
                )}
              </span>
              <span
                className="font-mono"
                style={{
                  fontSize: 11,
                  color: step.state === 'upcoming' ? 'var(--mid-fg)' : 'var(--text)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={step.label}
              >
                {step.label}
                <span className="sr-only"> — {STEP_STATE_TEXT[step.state]}</span>
              </span>
            </li>
          )
        })}
      </ol>
      {offPath ? (
        <span className="sr-only">İşlem {STATUS_LABELS[operation.status].toLocaleLowerCase('tr-TR')} durumunda.</span>
      ) : null}
    </div>
  )
}
