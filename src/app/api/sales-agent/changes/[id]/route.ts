import { NextResponse } from 'next/server'
import { isForeign } from '@/lib/request-guard'
import { getAgentChanges } from '@/modules/sales-agent/container'
import { failed } from '@/modules/sales-agent/http'

export const dynamic = 'force-dynamic'

/** Değişikliği geri alır; kayıt günlükte "geri alındı" olarak kalır. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (isForeign(request)) return NextResponse.json({ error: 'İstek bu panelden gelmedi' }, { status: 403 })
  try {
    return NextResponse.json({ change: await getAgentChanges().undo((await params).id) })
  } catch (error) {
    return failed(error)
  }
}
