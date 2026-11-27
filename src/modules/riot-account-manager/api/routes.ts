import { getRiotAmRuntime } from '../container'
import { createRiotAmHandlers, type RiotAmHandlers } from './handlers'

let handlers: RiotAmHandlers | null = null

/** Handlers bound to the process-wide runtime; imported by the Next.js route files only. */
export function riotAmHandlers(): RiotAmHandlers {
  handlers ??= createRiotAmHandlers(getRiotAmRuntime)
  return handlers
}
