import type { Metadata } from 'next'
import { AppHeader } from '@/components/workspace/app-header'
import { RiotAccountManagerTab } from '@/modules/riot-account-manager/ui/RiotAccountManagerTab'

export const metadata: Metadata = {
  title: 'Riot Account Manager · DEVIL DEALER BANK',
}

/** Sunucu ayarı her istekte okunur; derleme anındaki değer sayfaya gömülüp eskimesin. */
export const dynamic = 'force-dynamic'

export default function RiotAccountsPage() {
  return (
    <>
      <AppHeader />
      <main className="ws-single" id="icerik" tabIndex={-1}>
        <h1 className="sr-only">Riot Account Manager</h1>
        <RiotAccountManagerTab serverPassword={Boolean(process.env.RIOT_AM_TARGET_PASSWORD)} />
      </main>
    </>
  )
}
