import type { Page } from 'playwright-core'
import type { CaptchaKind } from './types'

const KIND_BY_SRC: readonly (readonly [string, CaptchaKind])[] = [
  ['hcaptcha.com', 'hcaptcha'],
  ['arkoselabs', 'arkose'],
  ['funcaptcha', 'arkose'],
]

export async function detect(page: Page): Promise<CaptchaKind | null> {
  for (const frame of page.frames()) {
    for (const [needle, kind] of KIND_BY_SRC) if (frame.url().includes(needle)) return kind
  }
  for (const [needle, kind] of KIND_BY_SRC) {
    if (await page.locator(`iframe[src*="${needle}"]`).first().isVisible().catch(() => false)) return kind
  }
  return null
}

export async function siteKey(page: Page, timeoutMs: number): Promise<string | null> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const fromDom = await page
      .evaluate(() => document.querySelector('[data-sitekey]')?.getAttribute('data-sitekey') ?? null)
      .catch(() => null)
    if (fromDom) return fromDom

    for (const frame of page.frames()) {
      const match = frame.url().match(/sitekey=([^&#]+)/)
      if (match) return decodeURIComponent(match[1])
      const inFrame = await frame
        .evaluate(() => document.querySelector('[data-sitekey]')?.getAttribute('data-sitekey') ?? null)
        .catch(() => null)
      if (inFrame) return inFrame
    }

    const fromHtml = await page
      .evaluate(() => document.documentElement.innerHTML.match(/sitekey["'=:\s]+([a-f0-9-]{30,45})/i)?.[1] ?? null)
      .catch(() => null)
    if (fromHtml) return fromHtml

    await page.waitForTimeout(500)
  }
  return null
}
