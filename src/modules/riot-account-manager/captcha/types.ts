import type { Proxy } from '../stealth/proxy'

export type CaptchaKind = 'hcaptcha' | 'arkose'

export interface CaptchaConfig {
  mode: 'off' | 'detect' | 'solve'
  provider: 'twocaptcha' | 'capsolver' | null
  key: string | null
  timeoutMs: number
}

export interface SolveInput {
  url: string
  siteKey: string
  kind: CaptchaKind
  userAgent: string
  proxy: Proxy | null
  timeoutMs: number
}
