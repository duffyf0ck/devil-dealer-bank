import type { Catalog } from '../catalog/catalog'
import type { CatalogSource } from '../catalog/catalog-source'
import { messageOf, ReadError } from '../domain/errors'
import type { Identity } from '../domain/parse'
import type { AccountContent, ClientState, ContentSummary, ContentView, FillState, LoginFlag, LoginFlags, OwnedSkin, QueueItem, RawContent, ReaderPhase, ReaderState } from '../domain/types'
import { compareViews } from '../domain/changes'
import { ownedSkins } from '../domain/skins'
import { buildView, summarize } from '../domain/view'
import type { LocalClient, SessionTokens } from '../riot/local-client'
import type { PlayerData } from '../riot/player-data'
import { fitsMask, maskedMail } from '../mail/code-mail'
import type { CodeMailbox, CodeResult } from '../mail/mailbox'
import type { MailLogin } from '../mail/source'
import { isWrongLogin, type ClientWindow, type Credentials, type FillResult } from '../riot/client-window'
import type { ContentStore, PriceList } from '../store/content-store'
import { matchCards, type CardRef, type Match } from './match'
import { mergeWithPrevious, readAccount } from './read-account'

/**
 * Riot Client'ı izler: kullanıcı bir hesaba giriş yapınca kartını bulur, içeriğini okur ve kaydeder.
 * Sıradaki hesabın bilgilerini giriş ekranına yazar ve girişi bir kez başlatır. Riot mail kodu isterse kodu kartın
 * kendi mail kutusundan okuyup yazar. Riot bilgileri kabul etmezse ya da kod alınamazsa nedenini yazar ve sıradakine
 * geçer; captcha ve tamamlanmayan giriş kullanıcıya kalır.
 * Okunan hesap açık kalır; yalnızca sırada başka hesap varsa, istenirse, çıkış yapılır.
 */

export interface ReaderDeps {
  local: LocalClient
  openPlayer: (tokens: SessionTokens, clientVersion: string) => PlayerData
  catalog: Pick<CatalogSource, 'get'>
  store: ContentStore
  cards: () => Promise<CardRef[]>
  credentials: (accountId: string) => Promise<Credentials | null>
  /** Kartta yazan mail kutusu; giriş kodu yalnızca oradan okunur */
  mailLogin: (accountId: string) => Promise<MailLogin | null>
  mailbox: CodeMailbox
  window: ClientWindow
  /** Okunan bilgiyi karta yazar; karttakiyle aynıysa dokunmaz */
  updateCard: (accountId: string, content: ContentSummary) => Promise<void>
  isInstalled: () => boolean
  /** Riot Client penceresini açar */
  openClient: () => boolean
  now?: () => number
}

const POLL_MS = 2500
const MAX_ATTEMPTS = 3
const RETRY_PAUSE_MS = 6000
const RECHECK_MS = 15_000
const SIGN_OUT_GRACE_MS = 12_000
/** Giriş ekranının yüklenmesi için tanınan süre; sonra durum söylenir ve arkada seyrek denenir */
const FILL_WINDOW_MS = 60_000
const FILL_RETRY_MS = 10_000
/** Pencere yoksa istemciyi yeniden açmadan önce beklenen süre */
const REOPEN_MS = 20_000
const MAX_REJECTED = 3
/** Düğmeye basıldıktan sonra girişin tamamlanması için tanınan süre; sonra kullanıcıya bırakılır */
const SIGN_IN_MS = 25_000
/** Tamamlanmayan girişte Riot'un yanıtına seyrek bakılır, bir süre sonra bırakılır */
const WATCH_PAUSE_MS = 10_000
const WATCH_MS = 5 * 60_000
/** Kod yazıldıktan sonra kod ekranının kapanması için tanınan süre */
const CODE_ACCEPT_MS = 15_000
/** Kod ekranı panel basmadan önce açılmışsa kodun maili en fazla bu kadar önce gelmiş olabilir */
const CODE_AGE_MS = 10 * 60_000
/** Bundan uzun süre ilerlemeyen sıra, panel yeniden başlayınca kendiliğinden sürmez */
const RESUME_MS = 30 * 60_000
/** Art arda bu kadar ret, yanlış bilgi yerine Riot'un girişi kısıtladığını gösterebilir: sıra durur */
const MAX_WRONG_IN_ROW = 3
const WRONG_LOGIN = 'Riot kullanıcı adını ya da şifreyi kabul etmedi.'
/** Riot Client penceresinin açılması için tanınan süre */
const OPENING_MS = 30_000

/** Henüz okunmamış sıra kaydı; başarısız olan da hesap yeniden açılınca okunur. */
const isPending = (item: QueueItem) => item.state !== 'done' && item.state !== 'skipped'

const FILL_ERRORS: Partial<Record<FillResult, string>> = {
  occupied: 'Giriş alanında başka bir kullanıcı adı yazılı.',
  rejected: 'Riot Client yazılan bilgiyi kabul etmedi.',
}
const FILL_FAILED = 'Riot Client\'ın giriş ekranı henüz görünmüyor. Görünür görünmez bilgiler doldurulacak.'

interface Fill extends FillState {
  force: boolean
  askedAt: number
  /** Giriş ekranı ilk ne zaman arandı */
  since: number | null
  openedAt: number | null
  rejected: number
  /** Giriş ekranı bulunamadı ama aranmaya devam ediyor; null: iş bitti ya da olağan hızda sürüyor */
  retryAt: number | null
  submittedAt: number | null
  /** Riot'un yanıtına bundan önce yeniden bakılmaz */
  watchAt: number
  /** Ekrandaki kodun maili bu andan sonra gelmiştir */
  codeSince: number
  /** Kod ekranı panel başka bir hesaba başlamadan önce de açıktı: başkasına ait olabilir */
  codeFound: boolean
  /** Mail kutusundan beklenen kod */
  search: { stop: AbortController; result: CodeResult | null } | null
  codeTyped: boolean
}

/** O an giriş yapılmış hesap ve onun için ne yapıldığı. */
interface Visit {
  identity: Identity
  attempts: number
  /** Bu andan önce yeniden denenmez; null: iş bitti */
  dueAt: number | null
  /** Kullanıcı bu okumayı açıkça istedi (yenile, sıra ya da kart seçimi) */
  requested: boolean
  manualCard: string | null
  /** Panelden açtırıldı; sıradaki hesap için sormadan kapatılabilir */
  opened: boolean
  signOutAt: number | null
  /** Bu okuma başlamadan önceki kayıt: yeniden denenen bölümler de onunla karşılaştırılır */
  before: Map<string, RawContent | null>
}

export class ContentReader {
  private readonly deps: Required<ReaderDeps>
  private timer: ReturnType<typeof setTimeout> | null = null
  private running: Promise<void> | null = null
  private stopped = true
  private ready: Promise<void> | null = null

  private client: ClientState = 'closed'
  private phase: ReaderPhase = 'idle'
  private visit: Visit | null = null
  private progress: ReaderState['progress'] = null
  private error: string | null = null
  private accountIds: string[] = []
  private autoRead = true
  private submit = true
  private signOut = true
  private updateCard = false
  private queue: QueueItem[] = []
  /** Sıra işliyor: kullanıcı okuma istedi ve durdurmadı. Panel kısa süre içinde yeniden başlarsa kaldığı yerden sürer. */
  private assisting = false
  private fill: Fill | null = null
  /** Giriş alanına en son yazılan kullanıcı adı; hesap atlanınca alanda kalır ve sıradaki onun üzerine yazılır. */
  private typed: string | null = null
  /** Riot Client'ta işi biten hesabın kod ekranı açık kaldı; sıradaki için ondan geri dönülür */
  private leaveCode = false
  /** Girişi panelce başlatılmış hesaplar: kullanıcı yeniden istemedikçe aynı hesap için ikinci kez basılmaz. */
  private readonly pressed = new Set<string>()
  private loginFlags: LoginFlags = {}
  private wrongInRow = 0
  private revision = 0
  private prices: PriceList | null = null
  private readonly built = new WeakMap<RawContent, { catalog: Catalog; prices: PriceList | null; view: ContentView }>()

  constructor(deps: ReaderDeps) {
    this.deps = { now: Date.now, ...deps }
  }

  /* ── Yaşam döngüsü ── */

  async start(): Promise<void> {
    await this.init()
    if (!this.stopped) return
    this.stopped = false
    const loop = async () => {
      await this.tick()
      if (this.stopped) return
      this.timer = setTimeout(() => { void loop() }, POLL_MS)
      this.timer.unref?.()
    }
    void loop()
  }

  async stop(): Promise<void> {
    this.stopped = true
    if (this.timer) clearTimeout(this.timer)
    this.fill?.search?.stop.abort()
    await this.running
    await this.deps.store.settled()
  }

  private init(): Promise<void> {
    this.ready ??= (async () => {
      const settings = await this.deps.store.settings()
      this.autoRead = settings.autoRead
      this.submit = settings.submit
      this.signOut = settings.signOut
      this.updateCard = settings.updateCard
      this.queue = settings.queue.map(q => (q.state === 'reading' ? { ...q, state: 'waiting' } : q))
      this.assisting = settings.activeAt !== null && this.deps.now() - Date.parse(settings.activeAt) < RESUME_MS
      this.prices = await this.deps.store.prices()
      this.loginFlags = await this.deps.store.loginFlags()
    })()
    return this.ready
  }

  private persist(): void {
    const activeAt = this.assisting ? new Date(this.deps.now()).toISOString() : null
    this.deps.store.saveSettings({ autoRead: this.autoRead, submit: this.submit, signOut: this.signOut, updateCard: this.updateCard, queue: this.queue, activeAt })
      .catch(() => console.error('[content] okuma ayarları diske yazılamadı'))
  }

  /** Tek adım; aynı anda ikinci bir adım çalışmaz. */
  tick(): Promise<void> {
    this.running ??= this.init()
      .then(() => this.step())
      .catch((error: unknown) => {
        this.error = messageOf(error)
        if (!(error instanceof ReadError)) console.error('[content] okuyucu hatası:', error instanceof Error ? error.message : 'bilinmeyen')
      })
      .finally(() => { this.running = null })
    return this.running
  }

  private async step(): Promise<void> {
    const session = await this.deps.local.session()
    this.client = session.state
    if (session.state !== 'signed_in') {
      this.leave()
      if (session.state === 'signed_out') await this.fillNext()
      else if (session.state === 'closed' && this.fill && !this.isOpening(this.fill)) this.setFill(null)   // yeniden açılınca baştan doldurulur
      return
    }
    this.setFill(null)
    this.leaveCode = false
    if (this.visit?.identity.puuid !== session.tokens.puuid) {
      this.leave()
      const identity = await this.deps.local.identity()
      // Hesap değişirken bilgi kısa süre öncekine ait kalabilir; tutana kadar beklenir.
      if (identity.puuid !== session.tokens.puuid) return
      this.visit = { identity, attempts: 0, dueAt: 0, requested: false, manualCard: null, opened: false, signOutAt: null, before: new Map() }
    }
    this.error = this.phase === 'failed' || this.phase === 'conflict' ? this.error : null
    const visit = this.visit
    if (visit.dueAt !== null && this.deps.now() >= visit.dueAt) await this.handle(visit, session.tokens)
  }

  private leave(): void {
    this.visit = null
    this.phase = 'idle'
    this.error = null
    this.progress = null
    this.accountIds = []
  }

  /* ── Giriş ekranını doldurma ── */

  private waiting(): QueueItem | undefined {
    return this.queue.find(q => q.state === 'waiting' || q.state === 'reading')
  }

  /** Her hesap için bir kez yazar ve basar: yanlış şifrede kendiliğinden yeniden denenmez. Yazamadıysa giriş ekranını aramayı sürdürür. */
  private async fillNext(): Promise<void> {
    const next = this.waiting()
    if (!next) this.setFill(null)
    else if (this.fill?.accountId !== next.accountId) this.setFill(this.assisting ? this.newFill(next.accountId, false) : null)
    const fill = this.fill
    if (!fill) return
    if (fill.search) { await this.takeCode(fill, fill.search.result); return }
    if (fill.submittedAt !== null) { await this.watchSignIn(fill, fill.submittedAt); return }
    const searching = fill.retryAt !== null
    if (searching ? this.deps.now() < fill.retryAt! : fill.status !== 'waiting') return

    fill.since ??= this.deps.now()
    const end = (status: 'filled' | 'submitted' | 'failed', error: string | null = null) => { Object.assign(fill, { status, error, retryAt: null }) }
    const credentials = await this.deps.credentials(fill.accountId)
    if (!credentials) { end('failed', 'Kartta kullanıcı adı ya da şifre yok.'); return }
    const submit = this.submit && !this.pressed.has(fill.accountId)
    // Uzun aramada pencere öne getirilmez: kullanıcı onu bilerek küçültmüş olabilir.
    const { leaveCode } = this
    const result = await this.deps.window.fill(credentials, { force: fill.force || leaveCode, previous: this.typed, raise: !searching, submit, leaveCode })
    // Sonuç bilinmiyorsa düğmeye basılmış olabilir: ikinci kez basılmaz.
    if (submit && (result === 'submitted' || result === 'error')) this.pressed.add(fill.accountId)
    if (result === 'code' && leaveCode) { end('failed', 'Riot Client önceki hesabın kod ekranından çıkamadı. O ekranda geri dön.'); return }
    if (result === 'filled' || result === 'submitted' || result === 'code') {
      this.typed = credentials.username
      const now = this.deps.now()
      // Kod ekranı zaten açık: bu hesabınsa koddan sürdürülür, değilse geri dönülür.
      const codeFound = result === 'code'
      if (!codeFound) this.leaveCode = false
      Object.assign(fill, { submittedAt: now, codeFound, codeSince: codeFound ? now - CODE_AGE_MS : now })
      end(codeFound ? 'submitted' : result)
      this.persist()
      return
    }
    if (result === 'rejected' && ++fill.rejected < MAX_REJECTED) return
    if (FILL_ERRORS[result]) { end('failed', FILL_ERRORS[result]); return }
    if (result === 'no_window' && !searching && this.deps.now() - (fill.openedAt ?? 0) >= REOPEN_MS) {
      fill.openedAt = this.deps.now()
      this.deps.openClient()
    }
    if (this.deps.now() - fill.since >= FILL_WINDOW_MS) Object.assign(fill, { status: 'failed', error: FILL_FAILED, retryAt: this.deps.now() + FILL_RETRY_MS })
  }

  /** Bilgiler yazıldıktan sonra Riot'un yanıtını izler; pencereye dokunmaz. */
  private async watchSignIn(fill: Fill, since: number): Promise<void> {
    const waited = this.deps.now() - since
    if (this.typed !== null && fill.error === null && waited < WATCH_MS && this.deps.now() >= fill.watchAt) {
      if (fill.status !== 'submitted') fill.watchAt = this.deps.now() + WATCH_PAUSE_MS
      const screen = await this.deps.window.look(this.typed)
      if (screen.kind === 'code' && this.submit) {
        if (!fill.codeTyped) await this.askCode(fill, screen.text)
        else if (waited >= CODE_ACCEPT_MS) this.giveUpCode(fill, 'Mail kodu yazıldı ama Riot kabul etmedi.')
        return
      }
      if (screen.kind === 'rejected') {
        if (isWrongLogin(screen.text)) this.rejectLogin(fill.accountId)
        else Object.assign(fill, { status: 'unfinished', error: screen.text })
        return
      }
    }
    if (fill.status !== 'submitted' || waited < SIGN_IN_MS) return
    // Tamamen örtülü pencere kendini yenilemez, hata görünmez: bir kez öne getirilir, sonraki adımda yeniden bakılır.
    Object.assign(fill, { status: 'unfinished', watchAt: 0 })
    await this.deps.window.show()
  }

  /** Riot kod istedi: kod bu kartın mailine gönderildiyse mail kutusunda aramaya başlar. Arama adımları bekletmez. */
  private async askCode(fill: Fill, text: string): Promise<void> {
    const login = await this.deps.mailLogin(fill.accountId)
    const mask = maskedMail(text)
    const mine = login !== null && mask !== null && fitsMask(mask, login.email)
    if (!mine && fill.codeFound) {
      // Ekran önceki bir hesaptan kalmış: geri dönülüp bu hesabın girişi baştan yapılır.
      this.leaveCode = true
      this.setFill(this.newFill(fill.accountId, fill.force))
      return
    }
    if (!login) { this.giveUpCode(fill, 'Riot mail kodu istedi, kartta mail adresi ya da mail şifresi yok.'); return }
    if (!mask) { this.giveUpCode(fill, 'Riot, mail yerine başka bir doğrulama istedi.'); return }
    if (!mine) { this.giveUpCode(fill, `Riot kodu kartta yazandan farklı bir adrese gönderdi (${mask}).`); return }
    this.wrongInRow = 0
    const search: NonNullable<Fill['search']> = { stop: new AbortController(), result: null }
    Object.assign(fill, { status: 'code', search })
    this.deps.mailbox.waitForCode(login, { since: fill.codeSince, signal: search.stop.signal })
      .then(result => { search.result = result }, () => { search.result = { error: 'Mail kutusu okunamadı.' } })
  }

  private async takeCode(fill: Fill, result: CodeResult | null): Promise<void> {
    if (!result) return
    if ('error' in result) { this.giveUpCode(fill, `Mail kodu alınamadı. ${result.error}`); return }
    fill.search = null
    fill.codeTyped = true
    const typed = await this.deps.window.enterCode(result.code)
    // Kod ekranı kapanmışsa kullanıcı araya girmiştir; ne olduğuna yeniden bakılır.
    Object.assign(fill, { status: typed === 'no_form' ? 'unfinished' : 'submitted', submittedAt: this.deps.now(), watchAt: 0 })
  }

  /** Kodu alınamayan hesap sırayı bekletmez: işaretlenir, nedeniyle listede kalır, sıradakine geçilir. */
  private giveUpCode(fill: Fill, reason: string): void {
    this.leaveCode = true
    if (this.fill === fill) this.setFill(null)
    this.flagLogin(fill.accountId, 'code')
    this.markQueue([fill.accountId], 'failed', reason)
  }

  /** Hesabı işaretler ve sırayı ilerletir; art arda çok ret olursa durdurur. */
  private rejectLogin(accountId: string): void {
    this.wrongInRow += 1
    if (this.wrongInRow >= MAX_WRONG_IN_ROW) this.assisting = false
    this.flagLogin(accountId, 'login')
    this.setFill(null)
    this.markQueue([accountId], 'failed', WRONG_LOGIN)
  }

  /** Bırakılan girişin mail araması da durur. */
  private setFill(fill: Fill | null): void {
    if (this.fill !== fill) this.fill?.search?.stop.abort()
    this.fill = fill
  }

  private flagLogin(accountId: string, kind: LoginFlag['kind']): void {
    this.setLoginFlags({ ...this.loginFlags, [accountId]: { kind, at: new Date(this.deps.now()).toISOString() } })
  }

  private setLoginFlags(next: LoginFlags): void {
    this.loginFlags = next
    this.deps.store.saveLoginFlags(next).catch(() => console.error('[content] giriş işaretleri diske yazılamadı'))
  }

  /** Pencere yeni açılıyor: kısa süre kapalı görünmesi beklenir. */
  private isOpening(fill: Fill): boolean {
    return fill.status === 'waiting' && this.deps.now() - fill.askedAt < OPENING_MS
  }

  private newFill(accountId: string, force: boolean): Fill {
    return { accountId, status: 'waiting', error: null, force, askedAt: this.deps.now(), since: null, openedAt: null, rejected: 0, retryAt: null, submittedAt: null, watchAt: 0, codeSince: 0, codeFound: false, search: null, codeTyped: false }
  }

  /* ── Okuma ── */

  private async handle(visit: Visit, tokens: SessionTokens): Promise<void> {
    const { store, catalog } = this.deps
    let targets: string[] = []
    let queued = false
    try {
      const contents = await store.all()
      const match = visit.manualCard
        ? { kind: 'found' as const, ids: [visit.manualCard], by: 'manual' as const }
        : await this.findCards(visit.identity, tokens, contents)
      if (match.kind !== 'found') {
        this.accountIds = match.kind === 'ambiguous' ? match.ids : []
        this.phase = 'no_card'
        visit.dueAt = this.deps.now() + RECHECK_MS   // kart sonradan eklenebilir
        return
      }
      targets = match.ids
      const by = match.by
      this.accountIds = targets

      queued = this.queue.some(q => targets.includes(q.accountId) && isPending(q))
      if (!this.autoRead && !queued && !visit.requested) {
        this.phase = 'off'
        visit.dueAt = null
        return
      }
      const other = targets.find(id => {
        const saved = contents.get(id)
        return saved && saved.puuid !== visit.identity.puuid && !(by === 'login' && saved.matchedBy === 'manual')
      })
      if (other && !visit.manualCard) {
        this.phase = 'conflict'
        this.error = `Bu kartta ${contents.get(other)?.riotId ?? 'başka bir hesap'} içeriği kayıtlı.`
        visit.dueAt = null
        return
      }

      this.phase = 'reading'
      this.error = null
      this.markQueue(targets, 'reading')
      const items = await catalog.get()
      const player = this.deps.openPlayer(tokens, items.data.clientVersion)
      const { content: raw, worthRetry } = await readAccount(visit.identity, player, (done, total) => { this.progress = { done, total } })
      await this.refreshPrices(player)
      if (visit.attempts === 0) visit.before.clear()
      for (const id of targets) {
        const previous = contents.get(id) ?? null
        if (!visit.before.has(id)) visit.before.set(id, previous)
        const content = mergeWithPrevious({ ...raw, matchedBy: by }, previous)
        await store.save(id, content)
        // Yeni yamanın öğeleri: katalog bir kez daha tazelenir, bulunamayan sayı olarak gösterilir.
        if (buildView(id, content, items, {}).unknown.length > 0) await catalog.get(true).catch(() => undefined)
        await this.recordChanges(id, visit.before.get(id) ?? null, content)
      }
      this.revision += 1
      this.progress = null
      this.wrongInRow = 0
      this.clearLoginFlags(targets)
      // Eksik kalan bölüm geçici bir hataysa hesap kapatılmadan önce yeniden denenir.
      if (worthRetry && ++visit.attempts < MAX_ATTEMPTS) {
        visit.dueAt = this.deps.now() + RETRY_PAUSE_MS * visit.attempts
        return
      }
      if (this.updateCard) await this.writeToCards(targets)
      this.phase = 'saved'
      visit.dueAt = null
      visit.requested = false
      this.markQueue(targets, 'done')
      if (!queued) return
      visit.opened = true
      // Sırada başkası yoksa oturum açık kalır, pencere içeriğin önünden çekilir.
      if (this.waiting()) await this.makeRoom()
      else await this.deps.window.minimize()
    } catch (error) {
      this.progress = null
      this.error = messageOf(error)
      if (!(error instanceof ReadError)) console.error('[content] okuma hatası:', error instanceof Error ? error.message : 'bilinmeyen')
      this.phase = 'failed'
      visit.attempts += 1
      const again = visit.attempts < MAX_ATTEMPTS && (!(error instanceof ReadError) || error.retryable || error.code === 'auth')
      visit.dueAt = again ? this.deps.now() + RETRY_PAUSE_MS * visit.attempts : null
      this.markQueue(targets, again ? 'reading' : 'failed', this.error)
      // Okunamayan hesap sıranın kalanını bekletmez; listede hatasıyla durur.
      if (queued && !again) {
        visit.opened = true
        await this.makeRoom()
      }
    }
  }

  /** Bölge yalnızca aynı kullanıcı adı farklı bölgelerde kayıtlıysa sorulur. */
  private async findCards(identity: Identity, tokens: SessionTokens, contents: ReadonlyMap<string, RawContent>): Promise<Match> {
    const cards = await this.deps.cards()
    const match = matchCards(identity, null, cards, contents)
    if (match.kind !== 'ambiguous') return match
    const player = this.deps.openPlayer(tokens, (await this.deps.catalog.get()).data.clientVersion)
    return matchCards(identity, (await player.region(identity.affinity)).region, cards, contents)
  }

  /** Mağazada görülen fiyatlar birikir; hiç görülmemiş skin, seviyesinin standart fiyatıyla "yaklaşık" gösterilir. */
  private async refreshPrices(player: PlayerData): Promise<void> {
    try {
      const seen = await player.prices()
      if (Object.keys(seen).length === 0) return
      this.prices = { readAt: new Date(this.deps.now()).toISOString(), vp: { ...this.prices?.vp, ...seen } }
      await this.deps.store.savePrices(this.prices)
    } catch {
      // Fiyat ikincildir: mağaza okunamazsa içerik yine kaydedilir.
    }
  }

  /** Önceki okumaya göre farkı saklar; aynı okumanın yeniden denemesi kendi kaydının yerine geçer. */
  private async recordChanges(accountId: string, before: RawContent | null, after: RawContent): Promise<void> {
    if (!before) return
    try {
      const { store, catalog } = this.deps
      const items = await catalog.get()
      const same = before.puuid === after.puuid
      const changes = same ? compareViews(buildView(accountId, before, items, {}), buildView(accountId, after, items, {})) : []
      const kept = same ? (await store.history(accountId)).filter(s => s.since !== before.readAt) : []
      const next = changes.length > 0 ? [{ at: after.readAt, since: before.readAt, changes }, ...kept] : kept
      if (next.length > 0 || (await store.history(accountId)).length > 0) await store.saveHistory(accountId, next)
    } catch {
      console.error('[content] değişiklik geçmişi yazılamadı')
    }
  }

  private async writeToCards(accountIds: string[]): Promise<void> {
    try {
      const summaries = (await this.summaries()).filter(s => accountIds.includes(s.accountId))
      for (const summary of summaries) await this.deps.updateCard(summary.accountId, summary)
      this.revision += 1
    } catch (error) {
      console.error('[content] kart güncellenemedi:', error instanceof ReadError ? error.message : 'bilinmeyen')
    }
  }

  /** Sıradaki hesabın girişi için, panelden açtırılmış ve işi bitmiş hesaptan çıkar. Kullanıcının kendi oturumuna dokunmaz. */
  private async makeRoom(): Promise<void> {
    const next = this.waiting()
    const visit = this.visit
    if (!this.signOut || !next || !visit?.opened || visit.dueAt !== null || visit.signOutAt !== null || this.accountIds.includes(next.accountId)) return
    await this.leaveAccount(visit)
  }

  private async leaveAccount(visit: Visit): Promise<void> {
    visit.signOutAt = this.deps.now()
    try {
      // Okuma sürerken başka hesaba geçildiyse o oturuma dokunulmaz.
      const session = await this.deps.local.session()
      if (session.state === 'signed_in' && session.tokens.puuid === visit.identity.puuid) await this.deps.local.signOut()
    } catch {
      visit.signOutAt = 0
    }
  }

  private markQueue(ids: string[], state: QueueItem['state'], error: string | null = null): void {
    let changed = false
    this.queue = this.queue.map(q => {
      if (!ids.includes(q.accountId) || !isPending(q)) return q
      changed = true
      return { ...q, state, error }
    })
    if (changed) this.persist()
  }

  /* ── Kullanıcı işlemleri ── */

  /** Sıraya ekler; önceden okunmuş ya da başarısız olan yeniden bekler. `first`: sıranın başına. Biten sıranın okunmuşları listeden düşer. */
  async enqueue(ids: string[], first = false): Promise<void> {
    await this.init()
    const fresh = [...new Set(ids)].map((accountId): QueueItem => ({ accountId, state: 'waiting', error: null }))
    const added = new Set(fresh.map(q => q.accountId))
    for (const id of added) this.pressed.delete(id)
    this.wrongInRow = 0
    const running = this.waiting() !== undefined
    const rest = this.queue.filter(q => !added.has(q.accountId) && (running || q.state !== 'done'))
    this.queue = first ? [...fresh, ...rest] : [...rest, ...fresh]
    this.assisting = true
    this.persist()
    // O hesap zaten açıksa yeniden giriş beklenmez.
    if (this.phase !== 'reading' && this.accountIds.some(id => added.has(id))) this.again()
    // Doldurma sonraki adımda başlar; o ana dek "doldur" düğmesi gösterilmesin.
    const next = this.waiting()
    if (next && this.client !== 'signed_in' && this.fill?.accountId !== next.accountId) this.setFill(this.newFill(next.accountId, false))
    await this.makeRoom()
  }

  /** Kullanıcının içeriğini görmek istediği hesap: sıranın başına geçer, giriş ekranı onunla doldurulur. */
  async open(accountId: string): Promise<void> {
    await this.enqueue([accountId], true)
    this.setFill(this.newFill(accountId, true))
  }

  /** Sıradaki hesabın bilgilerini giriş ekranına yeniden yazar ve girişi yeniden başlatır. */
  async refill(): Promise<boolean> {
    await this.init()
    const next = this.waiting()
    if (!next) return false
    this.assisting = true
    this.pressed.delete(next.accountId)
    this.wrongInRow = 0
    this.setFill(this.newFill(next.accountId, true))
    this.persist()
    return true
  }

  async skip(accountId: string): Promise<void> {
    await this.init()
    if (this.fill?.accountId === accountId && (this.fill.search || this.fill.codeTyped)) this.leaveCode = true
    this.queue = this.queue.map(q => (q.accountId === accountId && q.state !== 'done' ? { ...q, state: 'skipped', error: null } : q))
    this.persist()
  }

  async clearQueue(): Promise<void> {
    await this.init()
    this.queue = []
    this.assisting = false
    this.setFill(null)
    this.persist()
  }

  async configure(settings: { autoRead?: boolean; submit?: boolean; signOut?: boolean; updateCard?: boolean }): Promise<void> {
    await this.init()
    this.autoRead = settings.autoRead ?? this.autoRead
    this.submit = settings.submit ?? this.submit
    this.signOut = settings.signOut ?? this.signOut
    this.updateCard = settings.updateCard ?? this.updateCard
    this.persist()
    if (settings.autoRead && this.phase === 'off' && this.visit) this.visit.dueAt = 0
  }

  /** Açık hesabı yeniden oku. */
  refresh(): boolean {
    if (!this.visit) return false
    if (this.phase !== 'reading') this.again()
    return true
  }

  private again(): void {
    if (this.visit) Object.assign(this.visit, { dueAt: 0, attempts: 0, requested: true, signOutAt: null })
  }

  /** Kartı bulunamayan ya da çakışan hesabı kullanıcının seçtiği karta yazar. */
  assign(puuid: string, accountId: string): boolean {
    if (!this.visit || this.visit.identity.puuid !== puuid || this.phase === 'reading') return false
    this.visit.manualCard = accountId
    this.again()
    return true
  }

  async signOutNow(): Promise<boolean> {
    if (!this.visit || this.phase === 'reading') return false
    await this.leaveAccount(this.visit)
    return true
  }

  /** İşareti kaldırır: hesap okununca, karttaki ilgili bilgi değişince (`kind`) ya da kullanıcı isteyince. */
  clearLoginFlags(ids: string[], kind?: LoginFlag['kind']): void {
    const cleared = (id: string, flag: LoginFlag) => ids.includes(id) && (kind ?? flag.kind) === flag.kind
    const kept = Object.entries(this.loginFlags).filter(([id, flag]) => !cleared(id, flag))
    if (kept.length < Object.keys(this.loginFlags).length) this.setLoginFlags(Object.fromEntries(kept))
  }

  /** Kart içeriğini siler; Riot hesabına dokunmaz. */
  async forget(accountId: string): Promise<void> {
    await this.deps.store.remove(accountId)
    this.revision += 1
  }

  /* ── Okuma tarafı ── */

  async state(): Promise<ReaderState> {
    await this.init()
    const player = this.visit?.identity
    const signOutAt = this.visit?.signOutAt ?? null
    const signOutStuck = signOutAt !== null && this.deps.now() - signOutAt > SIGN_OUT_GRACE_MS
    return {
      client: this.client,
      clientInstalled: this.deps.isInstalled(),
      phase: this.phase,
      player: player ? { puuid: player.puuid, riotId: player.riotId, loginName: player.loginName } : null,
      progress: this.progress,
      error: this.error,
      retrying: this.phase === 'failed' && this.visit !== null && this.visit.dueAt !== null,
      accountIds: this.accountIds,
      autoRead: this.autoRead,
      queue: this.queue,
      fill: this.fill ? { accountId: this.fill.accountId, status: this.fill.status, error: this.fill.error } : null,
      loginFlags: this.loginFlags,
      paused: this.wrongInRow >= MAX_WRONG_IN_ROW && this.waiting() !== undefined,
      submit: this.submit,
      signOut: this.signOut,
      updateCard: this.updateCard,
      signingOut: signOutAt !== null && !signOutStuck,
      signOutStuck,
      revision: this.revision,
    }
  }

  /** Aynı okuma, katalog ve fiyatlarla görünüm bir kez kurulur; liste, arama ve skin dizini onu paylaşır. */
  private viewOf(accountId: string, raw: RawContent, catalog: Catalog): ContentView {
    const { prices } = this
    const known = this.built.get(raw)
    if (known?.catalog === catalog && known.prices === prices) return known.view
    const view = buildView(accountId, raw, catalog, prices?.vp ?? {})
    this.built.set(raw, { catalog, prices, view })
    return view
  }

  /** Hangi skin hangi hesaplarda. */
  async skins(): Promise<OwnedSkin[]> {
    await this.init()
    const contents = await this.deps.store.all()
    if (contents.size === 0) return []
    const catalog = await this.deps.catalog.get()
    return ownedSkins([...contents].map(([id, raw]) => this.viewOf(id, raw, catalog)))
  }

  async view(accountId: string): Promise<AccountContent | null> {
    await this.init()
    const raw = await this.deps.store.get(accountId)
    if (!raw) return null
    return { ...this.viewOf(accountId, raw, await this.deps.catalog.get()), history: [...await this.deps.store.history(accountId)] }
  }

  async summaries(): Promise<ContentSummary[]> {
    await this.init()
    const contents = await this.deps.store.all()
    if (contents.size === 0) return []
    const catalog = await this.deps.catalog.get()
    return Promise.all([...contents].map(async ([id, raw]) => {
      const last = (await this.deps.store.history(id)).at(0)
      return summarize(this.viewOf(id, raw, catalog), last?.at === raw.readAt ? last.changes : [])
    }))
  }
}
