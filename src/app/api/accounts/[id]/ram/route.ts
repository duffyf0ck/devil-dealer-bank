import { NextResponse } from 'next/server'
import { loadBankAccount, ramHistory, startRamForBankAccount } from '@/lib/ram-bridge'

export const dynamic = 'force-dynamic'

interface Context {
  params: Promise<{ id: string }>
}

/** Karttaki RAM butonu: mail/şifre değişim işlemini başlatır, girişi agent yapar. */
export async function POST(_request: Request, { params }: Context) {
  const { id } = await params
  const bank = await loadBankAccount(id)
  if (bank === null) return NextResponse.json({ error: 'Hesap bulunamadı' }, { status: 404 })

  const result = await startRamForBankAccount(bank)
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
