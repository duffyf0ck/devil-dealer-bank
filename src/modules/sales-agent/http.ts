import { NextResponse } from 'next/server'
import { ChangeRefused } from './domain'

export function failed(error: unknown) {
  if (error instanceof ChangeRefused) return NextResponse.json({ error: error.message }, { status: error.status })
  const message = error instanceof Error ? error.message : 'İşlem yapılamadı'
  console.error('[sales-agent]', message)
  return NextResponse.json({ error: message }, { status: 503 })
}
