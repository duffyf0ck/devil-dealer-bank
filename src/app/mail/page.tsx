import type { Metadata } from 'next'
import { MailScreen } from '@/components/mail/mail-screen'

export const metadata: Metadata = {
  title: 'Mail kutuları · DEVIL DEALER BANK',
}

export default function MailPage() {
  return <MailScreen />
}
