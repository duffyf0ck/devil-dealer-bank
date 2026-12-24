import { appendFile, mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import type { AgentChange, ChangeState } from './domain'

/**
 * Ajanın değişiklik günlüğü: `data/sales-agent/changes.jsonl` (git'e girmez). Dosyaya yalnızca satır eklenir;
 * eski satır değişmez. Geri alma ve hata ayrı satırdır, liste okunurken birleştirilir.
 */
type Line = { type: 'change'; change: AgentChange } | { type: 'state'; id: string; state: ChangeState; at: string; error: string | null }

export class ChangeLog {
  private readonly file: string
  constructor(directory: string) { this.file = path.join(directory, 'changes.jsonl') }

  private async append(line: Line): Promise<void> {
    await mkdir(path.dirname(this.file), { recursive: true })
    // Satır başı boşluğu: yarıda kesilmiş bir önceki yazma bu satırı bozmasın
    await appendFile(this.file, `\n${JSON.stringify(line)}`, 'utf8')
  }

  add(change: AgentChange): Promise<void> { return this.append({ type: 'change', change }) }
  setState(id: string, state: ChangeState, at: string, error: string | null = null): Promise<void> {
    return this.append({ type: 'state', id, state, at, error })
  }

  /** En yenisi başta. */
  async all(): Promise<AgentChange[]> {
    let text: string
    try {
      text = await readFile(this.file, 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw error
    }
    const changes = new Map<string, AgentChange>()
    for (const raw of text.split('\n')) {
      if (!raw.trim()) continue
      let line: Line
      try { line = JSON.parse(raw) as Line } catch { continue }
      if (line.type === 'change') changes.set(line.change.id, line.change)
      const known = line.type === 'state' ? changes.get(line.id) : undefined
      if (line.type === 'state' && known) {
        changes.set(line.id, { ...known, state: line.state, error: line.error, undoneAt: line.state === 'undone' ? line.at : known.undoneAt })
      }
    }
    return [...changes.values()].reverse()
  }
}
