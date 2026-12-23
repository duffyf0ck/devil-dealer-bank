import { Suspense } from 'react'
import { AccountsScreen } from '@/components/accounts/accounts-screen'

/** Kategori seçimi adres çubuğunda tutulur; `useSearchParams` Suspense ister. */
export default function HomePage() {
  return (
    <Suspense>
      <AccountsScreen />
    </Suspense>
  )
}
