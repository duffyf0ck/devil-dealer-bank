import type { Metadata } from 'next'
import { AgentLogScreen } from '@/components/sales-agent/agent-log-screen'

export const metadata: Metadata = {
  title: 'Satış ajanı kaydı · DEVIL DEALER BANK',
}

export default function SalesAgentPage() {
  return <AgentLogScreen />
}
