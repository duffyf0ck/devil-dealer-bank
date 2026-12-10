import type { Page } from 'playwright-core'
import { CAPTCHA_DETECT_TIMEOUT_MS, CAPTCHA_MIN_TOKEN_CHARS } from '../config/constants'
import type { Logger } from '../infra/logger'
import type { Proxy } from '../stealth/proxy'
import { detect, siteKey } from './detect'
import { inject, readToken } from './inject'
import * as capsolver from './providers/capsolver'
import * as twocaptcha from './providers/twocaptcha'
import type { CaptchaConfig } from './types'

export type CaptchaResult = 'none' | 'solved' | 'manual'

export interface CaptchaContext {
  proxy: Proxy | null
  label: string
  logger: Logger
  onManual: () => Promise<void>
}

/** Never throws: a failure always falls back to the manual path. */
export async function solveCaptchaIfPresent(page: Page, config: CaptchaConfig, context: CaptchaContext): Promise<CaptchaResult> {
  if (config.mode === 'off') return 'none'

  const kind = await detect(page)
  if (!kind) return 'none'
  context.logger.info('captcha detected', { label: context.label, kind })

  if (config.mode === 'detect' || config.provider === null || config.key === null) {
    await context.onManual()
    return 'manual'
  }

  try {
    const key = await siteKey(page, CAPTCHA_DETECT_TIMEOUT_MS)
    if (!key) throw new Error('sitekey not found')

    const userAgent = await page.evaluate(() => navigator.userAgent)
    const input = { url: page.url(), siteKey: key, kind, userAgent, proxy: context.proxy, timeoutMs: config.timeoutMs }
    const token = config.provider === 'twocaptcha' ? await twocaptcha.solve(config.key, input) : await capsolver.solve(config.key, input)

    await inject(page, token)
    for (let attempt = 0; attempt < 12; attempt += 1) {
      if ((await readToken(page)).length >= CAPTCHA_MIN_TOKEN_CHARS) {
        context.logger.info('captcha solved', { label: context.label, kind })
        return 'solved'
      }
      await page.waitForTimeout(500)
    }
    throw new Error('token not verified on page')
  } catch (error) {
    context.logger.warn('captcha solve failed', { label: context.label, error })
    await context.onManual()
    return 'manual'
  }
}
