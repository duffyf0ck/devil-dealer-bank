import type { Page } from 'playwright-core'

const FIELDS = [
  'textarea[name="h-captcha-response"]',
  '#h-captcha-response',
  'textarea[name="g-recaptcha-response"]',
  '#g-recaptcha-response',
]

export async function inject(page: Page, token: string): Promise<void> {
  await page.evaluate(
    ({ fields, value }) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
      for (const selector of fields) {
        document.querySelectorAll<HTMLTextAreaElement>(selector).forEach(element => {
          if (setter) setter.call(element, value)
          else element.value = value
          element.dispatchEvent(new Event('input', { bubbles: true }))
          element.dispatchEvent(new Event('change', { bubbles: true }))
        })
      }
      const holder = document.querySelector('[data-callback]')
      const callback = holder?.getAttribute('data-callback')
      const scoped = window as unknown as Record<string, unknown>
      if (callback && typeof scoped[callback] === 'function') (scoped[callback] as (value: string) => void)(value)

      const config = (window as unknown as { ___grecaptcha_cfg?: { clients?: Record<string, Record<string, unknown>> } }).___grecaptcha_cfg
      if (config?.clients) {
        for (const client of Object.values(config.clients)) {
          for (const entry of Object.values(client)) {
            const fn = (entry as { callback?: unknown }).callback
            if (typeof fn === 'function') (fn as (value: string) => void)(value)
          }
        }
      }
    },
    { fields: FIELDS, value: token },
  )
}

export async function readToken(page: Page): Promise<string> {
  return page
    .evaluate(() => document.querySelector<HTMLTextAreaElement>(FIELDS.join(','))?.value ?? '')
    .catch(() => '')
}
