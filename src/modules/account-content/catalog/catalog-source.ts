import { ReadError } from '../domain/errors'
import type { ContentStore } from '../store/content-store'
import { Catalog, fetchCatalog, type CatalogData } from './catalog'

const FRESH_MS = 12 * 60 * 60 * 1000
const RETRY_MS = 60_000
const CURRENT_VERSION: CatalogData['version'] = 2

/** Katalog bellekte ve diskte tutulur; 12 saatte bir tazelenir. Tazelenemezse eldeki kullanılır. */
export class CatalogSource {
  private readonly store: Pick<ContentStore, 'catalog' | 'saveCatalog'>
  private readonly download: () => Promise<CatalogData>
  private current: Catalog | null = null
  private pending: Promise<Catalog> | null = null
  private failedAt = 0

  constructor(store: Pick<ContentStore, 'catalog' | 'saveCatalog'>, download: () => Promise<CatalogData> = () => fetchCatalog()) {
    this.store = store
    this.download = download
  }

  /** `force`: tanınmayan öğe görüldüğünde yeni yamayı beklemeden dener. */
  async get(force = false): Promise<Catalog> {
    if (!this.current) {
      const saved = await this.store.catalog()
      if (saved?.version === CURRENT_VERSION && !this.current) this.current = new Catalog(saved)
    }
    const age = this.current ? Date.now() - Date.parse(this.current.data.fetchedAt) : Infinity
    if (this.current && Date.now() - this.failedAt < RETRY_MS) return this.current
    if (this.current && (force ? age < RETRY_MS : age < FRESH_MS)) return this.current
    return this.refresh()
  }

  private refresh(): Promise<Catalog> {
    this.pending ??= this.download()
      .then(async data => {
        this.current = new Catalog(data)
        this.failedAt = 0
        await this.store.saveCatalog(data).catch(() => console.error('[content] katalog diske yazılamadı'))
        return this.current
      })
      .catch((error: unknown) => {
        this.failedAt = Date.now()
        console.error('[content] katalog alınamadı:', error instanceof Error ? error.message : 'bilinmeyen hata')
        if (this.current) return this.current
        throw new ReadError('network', 'Valorant öğe listesi indirilemedi. İnternet bağlantısını kontrol edip tekrar dene.', true)
      })
      .finally(() => { this.pending = null })
    return this.pending
  }
}
