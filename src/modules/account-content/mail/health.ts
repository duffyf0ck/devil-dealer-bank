import type { MailBoxCheck, MailOverview } from '../domain/types'
import type { DomainCheck } from './domain-check'
import type { BoxResult, Mailbox } from './mailbox'
import type { MailSetup } from './registry'
import { domainOf, type MailLogin } from './source'

/** Hangi hesabın mail kutusu çalışıyor. Sonuçlar bellekte durur; kartın mail bilgisi değişince eski sonuç geçersizdir. */

export interface MailCard { accountId: string; email: string; password: string }

interface HealthDeps {
  setup: MailSetup
  mailbox: Mailbox
  domains: Pick<DomainCheck, 'problem'>
  cards: () => Promise<MailCard[]>
  now?: () => number
}

const PARALLEL = 4

export class MailHealth {
  private readonly deps: Required<HealthDeps>
  private readonly results = new Map<string, { login: string; check: MailBoxCheck }>()
  private progress: MailOverview['checking'] = null

  constructor(deps: HealthDeps) {
    this.deps = { now: Date.now, ...deps }
  }

  private loginKey = ({ email, password }: MailLogin) => `${email}\n${password}`

  /** Kutuları dener; aynı kutuyu paylaşan kartlar için tek giriş yapılır. Süren bir deneme varken ikincisi başlamaz. */
  async check(accountIds?: string[]): Promise<void> {
    if (this.progress) return
    this.progress = { done: 0, total: 0 }
    try {
      const { mailbox: { source } } = this.deps
      const cards = (await this.deps.cards()).filter(c => !accountIds || accountIds.includes(c.accountId))
      await Promise.all([...new Set(cards.map(c => domainOf(c.email)))].map(domain => this.deps.domains.problem(domain, true)))   // yenilenmiş alan adı hemen görülsün
      const boxes = new Map<string, MailCard[]>()
      for (const card of cards) {
        const missing = !card.email.includes('@') ? 'Kartta mail adresi yok.' : source.needsPassword && !card.password ? 'Kartta mail şifresi yok.' : null
        if (missing) { this.record(card, { problem: 'missing', detail: missing }); continue }
        // Aynı kutuya farklı şifre yazılmış kartlar ayrı denenir.
        const box = source.needsPassword ? this.loginKey(card) : `${source.boxOf(card)}\n${domainOf(card.email)}`
        boxes.set(box, [...boxes.get(box) ?? [], card])
      }
      const queue = [...boxes.values()]
      const progress = this.progress = { done: 0, total: queue.length }
      const worker = async () => {
        for (let group = queue.shift(); group; group = queue.shift()) {
          const result = await this.deps.mailbox.check(group[0])
          for (const card of group) this.record(card, result)
          progress.done += 1
        }
      }
      await Promise.all(Array.from({ length: PARALLEL }, worker))
    } finally {
      this.progress = null
    }
  }

  private record(card: MailCard, { problem, detail }: BoxResult | { problem: 'missing'; detail: string }): void {
    this.results.set(card.accountId, { login: this.loginKey(card), check: { problem, detail, at: new Date(this.deps.now()).toISOString() } })
  }

  async overview(): Promise<MailOverview> {
    const { setup, domains, cards } = this.deps
    const list = await cards()
    const names = [...new Set(list.map(c => domainOf(c.email)).filter(Boolean))]
    const boxes = list.flatMap(card => {
      const hit = this.results.get(card.accountId)
      return hit?.login === this.loginKey(card) ? [[card.accountId, hit.check] as const] : []
    })
    return {
      source: { id: setup.id, label: setup.label, problem: setup.problem },
      domains: await Promise.all(names.map(async domain => ({ domain, accounts: list.filter(c => domainOf(c.email) === domain).length, problem: await domains.problem(domain) }))),
      boxes: Object.fromEntries(boxes),
      checking: this.progress && { ...this.progress },
    }
  }
}
