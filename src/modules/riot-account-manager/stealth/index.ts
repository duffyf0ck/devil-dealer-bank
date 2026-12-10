import type { BrowserType } from 'playwright-core'
import { harden, pickFingerprint } from './fingerprint'
import type { Proxy } from './proxy'

export type StealthLevel = 'off' | 'light' | 'full'
type LaunchOptions = NonNullable<Parameters<BrowserType['launchPersistentContext']>[1]>

export { harden }
export type { Proxy }

export function launchOptions(level: StealthLevel, proxy: Proxy | null, accountId: string): LaunchOptions {
  const options: LaunchOptions = {
    args: ['--disable-blink-features=AutomationControlled', '--no-first-run', '--no-default-browser-check'],
  }
  if (level !== 'off') {
    const fingerprint = pickFingerprint(accountId)
    options.viewport = fingerprint.viewport
    options.userAgent = fingerprint.userAgent
    options.locale = 'tr-TR'
    options.timezoneId = 'Europe/Istanbul'
    options.colorScheme = 'light'
  }
  if (proxy) options.proxy = { server: proxy.server, username: proxy.username, password: proxy.password }
  return options
}
