import type { Metadata } from 'next'
import { ContentScreen } from '@/components/content/content-screen'

export const metadata: Metadata = {
  title: 'Hesap içeriği · DEVIL DEALER BANK',
}

interface PageProps { params: Promise<{ id: string }>; searchParams: Promise<{ liste?: string | string[] }> }

/** `?liste=okunan`: "Okunan hesaplar" sayfasından gelindi, geri bağlantısı oraya döner. */
export default async function AccountContentPage({ params, searchParams }: PageProps) {
  const [{ id }, { liste }] = await Promise.all([params, searchParams])
  return <ContentScreen key={id} accountId={id} fromReadList={liste === 'okunan'} />
}
