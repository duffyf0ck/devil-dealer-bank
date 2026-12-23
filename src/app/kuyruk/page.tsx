import type { Metadata } from 'next'
import { QueueScreen } from '@/components/queue/queue-screen'

export const metadata: Metadata = {
  title: 'Agent kuyruğu · DEVIL DEALER BANK',
}

export default function QueuePage() {
  return <QueueScreen />
}
