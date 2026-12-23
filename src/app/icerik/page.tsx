import type { Metadata } from 'next'
import { Suspense } from 'react'
import { ReadAccountsScreen } from '@/components/content/read-accounts-screen'

export const metadata: Metadata = {
  title: 'Okunan hesaplar · DEVIL DEALER BANK',
}

export default function ReadAccountsPage() {
  return <Suspense><ReadAccountsScreen /></Suspense>
}
