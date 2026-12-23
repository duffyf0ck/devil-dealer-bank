import { mkdir, readdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { CatalogData } from '../catalog/catalog'
import type { ContentChangeSet, LoginFlag, LoginFlags, QueueItem, RawContent } from '../domain/types'

/**
 * İçerikler bu bilgisayarda, `data/content/` altında kart başına bir JSON dosyasında durur (git'e girmez).
 * Token ve şifre yazılmaz. Her yazma önce geçici dosyaya yapılır: yarıda kesilen yazma eski kaydı bozmaz.
 */

export interface PriceList { readAt: string; vp: Record<string, number> }
export interface ReaderSettings {
  autoRead: boolean
  submit: boolean
  signOut: boolean
  updateCard: boolean
  queue: QueueItem[]
  /** Sıra işliyorsa son ilerleme anı; panel yeniden başlayınca sıra buradan sürer. Durmuşsa null */
  activeAt: string | null
}

/** Hesap başına saklanan en fazla değişiklik kaydı */
const MAX_HISTORY = 50
const ID = /^[A-Za-z0-9-]{1,64}$/
const DEFAULT_SETTINGS: ReaderSettings = { autoRead: true, submit: true, signOut: true, updateCard: false, queue: [], activeAt: null }

/** Windows'ta virüs tarayıcı ya da yedekleme dosyayı bir an kilitleyebilir; o yüzden kısa aralıklarla yinelenir. */
async function replaceFile(from: string, to: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await rename(from, to)
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code ?? ''
      if (attempt >= 6 || !['EPERM', 'EACCES', 'EBUSY'].includes(code)) throw error
      await new Promise(resolve => setTimeout(resolve, 40 * attempt))
    }
  }
}

export class ContentStore {
  readonly directory: string
  private readonly contents = new Map<string, RawContent>()
  private readonly histories = new Map<string, Promise<readonly ContentChangeSet[]>>()
  private loaded: Promise<void> | null = null
  private writes: Promise<unknown> = Promise.resolve()
  private counter = 0

  constructor(directory: string) {
    this.directory = directory
  }

  private accountFile(accountId: string, folder: 'accounts' | 'history' = 'accounts'): string {
    if (!ID.test(accountId)) throw new Error('Geçersiz hesap kimliği')
    return path.join(this.directory, folder, `${accountId}.json`)
  }

  private async readJson<T>(file: string): Promise<T | null> {
    try {
      return JSON.parse(await readFile(file, 'utf8')) as T
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error('[content] okunamayan dosya atlandı:', path.basename(file))
      return null
    }
  }

  /** Yazmalar sıraya girer; aynı dosyaya iki yazma karışmaz. */
  private write(file: string, value: unknown): Promise<void> {
    const task = async () => {
      await mkdir(path.dirname(file), { recursive: true })
      const temp = `${file}.${process.pid}.${++this.counter}.tmp`
      await writeFile(temp, JSON.stringify(value), 'utf8')
      try {
        await replaceFile(temp, file)
      } catch (error) {
        await unlink(temp).catch(() => undefined)
        throw error
      }
    }
    const run = this.writes.then(task, task)
    this.writes = run.catch(() => undefined)
    return run
  }

  /** Sıradaki yazmalar bitince döner. */
  async settled(): Promise<void> { await this.writes }

  private load(): Promise<void> {
    this.loaded ??= (async () => {
      const dir = path.join(this.directory, 'accounts')
      const files = await readdir(dir).catch(() => [] as string[])
      for (const file of files.filter(f => f.endsWith('.json'))) {
        const content = await this.readJson<RawContent>(path.join(dir, file))
        if (content?.version === 1 && content.sections) this.contents.set(file.slice(0, -5), content)
      }
    })()
    return this.loaded
  }

  async all(): Promise<ReadonlyMap<string, RawContent>> {
    await this.load()
    return this.contents
  }

  async get(accountId: string): Promise<RawContent | null> {
    return (await this.all()).get(accountId) ?? null
  }

  async save(accountId: string, content: RawContent): Promise<void> {
    await this.load()
    await this.write(this.accountFile(accountId), content)
    this.contents.set(accountId, content)
  }

  async remove(accountId: string): Promise<void> {
    await this.load()
    for (const folder of ['accounts', 'history'] as const) {
      await unlink(this.accountFile(accountId, folder)).catch((error: NodeJS.ErrnoException) => { if (error.code !== 'ENOENT') throw error })
    }
    this.contents.delete(accountId)
    this.histories.delete(accountId)
  }

  /** Okumalar arası değişiklikler, en yenisi başta. */
  history(accountId: string): Promise<readonly ContentChangeSet[]> {
    let history = this.histories.get(accountId)
    if (!history) {
      history = this.readJson<ContentChangeSet[]>(this.accountFile(accountId, 'history')).then(saved => (Array.isArray(saved) ? saved : []))
      this.histories.set(accountId, history)
    }
    return history
  }
  saveHistory(accountId: string, history: readonly ContentChangeSet[]): Promise<void> {
    const kept = history.slice(0, MAX_HISTORY)
    this.histories.set(accountId, Promise.resolve(kept))
    return this.write(this.accountFile(accountId, 'history'), kept)
  }

  prices(): Promise<PriceList | null> { return this.readJson(path.join(this.directory, 'prices.json')) }
  savePrices(prices: PriceList): Promise<void> { return this.write(path.join(this.directory, 'prices.json'), prices) }

  catalog(): Promise<CatalogData | null> { return this.readJson(path.join(this.directory, 'catalog.json')) }
  saveCatalog(catalog: CatalogData): Promise<void> { return this.write(path.join(this.directory, 'catalog.json'), catalog) }

  /** Eski kayıtlarda yalnızca tarih yazar; hepsi yanlış giriş bilgisiydi. */
  async loginFlags(): Promise<LoginFlags> {
    const saved = await this.readJson<Record<string, LoginFlag | string>>(path.join(this.directory, 'bad-logins.json')) ?? {}
    return Object.fromEntries(Object.entries(saved).map(([id, flag]) => [id, typeof flag === 'string' ? { kind: 'login', at: flag } : flag]))
  }
  saveLoginFlags(flags: LoginFlags): Promise<void> { return this.write(path.join(this.directory, 'bad-logins.json'), flags) }

  async settings(): Promise<ReaderSettings> {
    return { ...DEFAULT_SETTINGS, ...await this.readJson<Partial<ReaderSettings>>(path.join(this.directory, 'reader.json')) }
  }
  saveSettings(settings: ReaderSettings): Promise<void> { return this.write(path.join(this.directory, 'reader.json'), settings) }
}
