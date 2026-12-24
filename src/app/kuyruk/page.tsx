import type { Metadata } from 'next'
import { QueueScreen } from '@/components/queue/queue-screen'

export const metadata: Metadata = {
  title: 'RAM Agent · DEVIL DEALER BANK',
}

export default function QueuePage() {
  return <QueueScreen />
}
