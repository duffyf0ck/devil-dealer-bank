import { NextResponse } from 'next/server'
import { loadBankAccount, ramHistory, startRamForBankAccount } from '@/lib/ram-bridge'
import { isChangeMode, type ChangeMode } from '@/modules/riot-account-manager/domain/change-mode'

export const dynamic = 'force-dynamic'

interface Context {
  params: Promise<{ id: string }>
}

/** Karttaki RAM butonu: seçilen değişiklik kapsamıyla (şifre / mail / ikisi) işlemi başlatır. */
export async function POST(request: Request, { params }: Context) {
  const { id } = await params
  const bank = await loadBankAccount(id)
  if (bank === null) return NextResponse.json({ error: 'Hesap bulunamadı' }, { status: 404 })

  let mode: ChangeMode = 'both'
  try {
    const body = await request.json() as { mode?: unknown } | null
    if (isChangeMode(body?.mode)) mode = body.mode
  } catch { /* gövdesiz istek: varsayılan mail + şifre */ }

  const result = await startRamForBankAccount(bank, mode)
  if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 409 })
  return NextResponse.json({ operationId: result.operationId, status: result.status }, { status: 202 })
}

/** Kartın RAM işlem geçmişi (log). */
export async function GET(_request: Request, { params }: Context) {
  const { id } = await params
  const bank = await loadBankAccount(id)
  if (bank === null) return NextResponse.json({ error: 'Hesap bulunamadı' }, { status: 404 })
  return NextResponse.json({ operations: await ramHistory(bank) })
}
