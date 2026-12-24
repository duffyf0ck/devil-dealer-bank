import type { ChangeLog } from './change-log'
import { ChangeRefused, planChange, planUndo, type AgentChange, type AgentRequest, type Card, type CardPatch } from './domain'

export interface CardStore {
  byCode(code: string): Promise<Card | null>
  byId(id: string): Promise<Card | null>
  /** Kart `card` okunduğundan beri değiştiyse yazmaz ve false döner. */
  update(card: Card, patch: CardPatch): Promise<boolean>
}

interface Deps { cards: CardStore; log: ChangeLog; now: () => string; newId: () => string }

const RACED = 'Kart tam bu sırada değişti; hiçbir şey yazılmadı.'

/** Ajanın stok değişiklikleri. Kural: önce günlük, sonra kart. Günlüğe yazılamayan değişiklik yapılmaz. */
export class AgentChanges {
  private readonly deps: Deps
  private queue: Promise<unknown> = Promise.resolve()
  constructor(deps: Deps) { this.deps = deps }

  private inOrder<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task)
    this.queue = run.catch(() => undefined)
    return run
  }

  list(): Promise<AgentChange[]> { return this.deps.log.all() }

  apply(request: AgentRequest): Promise<AgentChange> {
    return this.inOrder(async () => {
      const { cards, log, now, newId } = this.deps
      const card = await cards.byCode(request.code)
      if (!card) throw new ChangeRefused(`${request.code} kodlu hesap bulunamadı.`, 404)
      const { patch, change } = planChange(card, request, now())
      const entry: AgentChange = { id: newId(), ...change }
      await log.add(entry)
      try {
        if (!await cards.update(card, patch)) throw new ChangeRefused(RACED)
      } catch (error) {
        await log.setState(entry.id, 'failed', now(), error instanceof Error ? error.message : 'Kart güncellenemedi.')
        throw error
      }
      return entry
    })
  }

  undo(id: string): Promise<AgentChange> {
    return this.inOrder(async () => {
      const { cards, log, now } = this.deps
      const change = (await log.all()).find(c => c.id === id)
      if (!change) throw new ChangeRefused('Bu kayıt günlükte yok.', 404)
      const card = await cards.byId(change.accountId)
      if (!card) throw new ChangeRefused('Hesap silinmiş; geri alınamadı.', 404)
      if (!await cards.update(card, planUndo(card, change))) throw new ChangeRefused(RACED)
      const at = now()
      await log.setState(id, 'undone', at)
      return { ...change, state: 'undone', undoneAt: at }
    })
  }
}
