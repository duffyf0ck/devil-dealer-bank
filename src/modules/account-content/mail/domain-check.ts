import { getServers, promises as dns } from 'node:dns'

/**
 * Alan adı mail alabiliyor mu: süresi dolmuş ya da mail sunucusu tanımsız bir alan adında kod maili hiç gelmez,
 * kutuyu denemek boşuna bekletir. Kesin olmayan durumda (internet yok, yanıt gecikti) sorun bildirilmez.
 */

export interface DomainLookup {
  resolveNs(domain: string): Promise<string[]>
  resolveMx(domain: string): Promise<{ exchange: string }[]>
}

const FRESH_MS = 5 * 60_000
const SUSPENDED = /suspen|expired|parking/i
const NOWHERE = /^(localhost\.?|\.?)$/i

const PUBLIC_SERVERS = ['1.1.1.1', '8.8.8.8']

const isMissing = (error: unknown) => (error as NodeJS.ErrnoException)?.code === 'ENOTFOUND'

/** Node bazı Windows kurulumlarında ağın DNS sunucusunu okuyamayıp bilgisayarın kendisine sorar; o durumda genel sunuculara sorulur. */
export function dnsServers(system: string[]): string[] {
  const usable = system.filter(server => !/^(127\.|::1$|\[::1\])/.test(server))
  return usable.length > 0 ? usable : PUBLIC_SERVERS
}

function systemLookup(): DomainLookup {
  const resolver = new dns.Resolver({ timeout: 3000, tries: 2 })
  resolver.setServers(dnsServers(getServers()))
  return resolver
}

export async function findDomainProblem(domain: string, lookup: DomainLookup = systemLookup()): Promise<string | null> {
  const [ns, mx] = await Promise.allSettled([lookup.resolveNs(domain), lookup.resolveMx(domain)])
  if (ns.status === 'rejected' && mx.status === 'rejected' && isMissing(ns.reason) && isMissing(mx.reason)) return `${domain} diye bir alan adı yok.`
  if (ns.status === 'fulfilled' && ns.value.some(name => SUSPENDED.test(name))) return `${domain} alan adının süresi dolmuş, yenilenene kadar mail almaz.`
  if (mx.status === 'fulfilled' && mx.value.length > 0 && mx.value.every(r => NOWHERE.test(r.exchange))) return `${domain} alan adı mail almaya kapalı.`
  return null
}

/** Aynı alan adı kısa süre içinde yeniden sorulmaz. */
export class DomainCheck {
  private readonly known = new Map<string, { at: number; problem: Promise<string | null> }>()
  private readonly lookup: DomainLookup | undefined
  private readonly now: () => number

  constructor(lookup?: DomainLookup, now: () => number = Date.now) {
    this.lookup = lookup
    this.now = now
  }

  problem(domain: string, fresh = false): Promise<string | null> {
    if (!domain) return Promise.resolve(null)
    const hit = this.known.get(domain)
    if (hit && !fresh && this.now() - hit.at < FRESH_MS) return hit.problem
    const problem = findDomainProblem(domain, this.lookup).catch(() => null)
    this.known.set(domain, { at: this.now(), problem })
    return problem
  }
}
