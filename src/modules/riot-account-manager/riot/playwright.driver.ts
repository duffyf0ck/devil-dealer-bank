import { mkdir, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import type { BrowserContext, BrowserType, Locator, Page } from 'playwright-core'
import {
  DRIVER_ERROR_TEXT_MAX_CHARS,
  DRIVER_FORM_WAIT_MS,
  DRIVER_NAVIGATION_TIMEOUT_MS,
  DRIVER_SUBMIT_SETTLE_MS,
  DRIVER_URL_POLL_MS,
  DRIVER_URL_SETTLE_MS,
  RIOT_CHALLENGE_FRAME_SELECTORS,
  RIOT_CODE_INPUT_SELECTORS,
  RIOT_CONFIRM_PASSWORD_SELECTORS,
  RIOT_CURRENT_PASSWORD_SELECTORS,
  RIOT_EMAIL_CHANGE_TRIGGER_SELECTORS,
  RIOT_EMAIL_INPUT_SELECTORS,
  RIOT_FORM_CODE_INPUT_SELECTORS,
  RIOT_FORM_ERROR_SELECTORS,
  RIOT_FORM_SUBMIT_SELECTORS,
  RIOT_NEW_PASSWORD_SELECTORS,
  RIOT_PASSWORD_CHANGE_TRIGGER_SELECTORS,
  RIOT_PORTAL_URL,
  RIOT_SIGNIN_PASSWORD_SELECTORS,
  RIOT_SIGNIN_SUBMIT_SELECTORS,
  RIOT_SIGNIN_USERNAME_SELECTORS,
  RIOT_SPLIT_CODE_BOX_SELECTOR,
  SIGNIN_CHALLENGE_WAIT_MS,
  SIGNIN_SETTLE_MS,
  SIGNIN_STEP_WAIT_MS,
} from '../config/constants'
import type { Clock } from '../infra/clock'
import { systemClock } from '../infra/clock'
import type { Logger } from '../infra/logger'
import { sleep } from '../infra/timeout'
import {
  DriverUnavailableError,
  type DriverAvailability,
  type DriverCallOptions,
  type FormAutomationResult,
  type RiotWebDriver,
  type SessionProbe,
  type SignInHooks,
  type SignInResult,
} from './RiotWebDriver'
import { solveCaptchaIfPresent } from '../captcha'
import type { CaptchaConfig } from '../captcha/types'
import { harden, launchOptions, type Proxy, type StealthLevel } from '../stealth'
import { pickProxy } from '../stealth/proxy'
import { classifyRiotPage, classifyRiotUrl } from './url-classifier'

/** Built at runtime so bundlers never try to resolve or bundle the browser automation package. */
const PLAYWRIGHT_SPECIFIER = ['playwright', 'core'].join('-')
const KEY_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Anything `.locator()` can be called on: the whole page or one form. */
interface LocatorScope {
  locator(selector: string): Locator
}

interface PlaywrightModule {
  chromium: BrowserType
}

export interface PlaywrightDriverOptions {
  channel: string
  profileRoot: string
  logger: Logger
  captcha?: CaptchaConfig
  stealthLevel?: StealthLevel
  proxyPool?: readonly string[]
  clock?: Clock
  /** Override for tests; defaults to resolving playwright-core from the project root. */
  loadModule?: () => PlaywrightModule
}

function defaultLoadModule(): PlaywrightModule {
  const requireFromProject = createRequire(path.join(process.cwd(), 'package.json'))
  return requireFromProject(PLAYWRIGHT_SPECIFIER) as PlaywrightModule
}

export class PlaywrightRiotDriver implements RiotWebDriver {
  readonly name = 'playwright-chrome'

  private readonly channel: string
  private readonly profileRoot: string
  private readonly logger: Logger
  private readonly clock: Clock
  private readonly loadModule: () => PlaywrightModule
  private module: PlaywrightModule | null = null
  private loadError: string | null = null
  private readonly captcha: CaptchaConfig
  private readonly stealthLevel: StealthLevel
  private readonly proxyPool: readonly string[]
  private readonly proxies = new Map<string, Proxy | null>()
  private readonly launchedProxy = new Map<string, string | null>()
  private readonly contexts = new Map<string, BrowserContext>()
  private readonly launching = new Map<string, Promise<BrowserContext>>()

  constructor(options: PlaywrightDriverOptions) {
    this.channel = options.channel
    this.profileRoot = path.resolve(options.profileRoot)
    this.logger = options.logger.child({ component: 'riot-driver' })
    this.clock = options.clock ?? systemClock
    this.loadModule = options.loadModule ?? defaultLoadModule
    this.captcha = options.captcha ?? { mode: 'off', provider: null, key: null, timeoutMs: 180_000 }
    this.stealthLevel = options.stealthLevel ?? 'off'
    this.proxyPool = options.proxyPool ?? []
  }

  private playwright(): PlaywrightModule {
    if (this.module) return this.module
    try {
      this.module = this.loadModule()
      this.loadError = null
      return this.module
    } catch (error) {
      this.loadError = 'playwright-core yüklü değil'
      this.logger.warn('playwright-core could not be loaded', { error })
      throw new DriverUnavailableError('playwright-core is not installed', { cause: error })
    }
  }

  async isAvailable(): Promise<DriverAvailability> {
    try {
      this.playwright()
      return { available: true, reason: null }
    } catch (error) {
      if (error instanceof DriverUnavailableError) return { available: false, reason: this.loadError }
      throw error
    }
  }

  private profileDir(key: string): string {
    if (!KEY_RE.test(key)) throw new Error('Invalid browser profile key')
    const dir = path.join(this.profileRoot, key.toLowerCase())
    if (path.dirname(dir) !== this.profileRoot) throw new Error('Browser profile escaped its root')
    return dir
  }

  private async context(key: string): Promise<BrowserContext> {
    const existing = this.contexts.get(key)
    if (existing) return existing
    const pending = this.launching.get(key)
    if (pending) return pending

    const launch = (async (): Promise<BrowserContext> => {
      const { chromium } = this.playwright()
      const dir = this.profileDir(key)
      await mkdir(dir, { recursive: true })
      const proxy = this.proxies.get(key) ?? null
      let context: BrowserContext
      try {
        context = await chromium.launchPersistentContext(dir, {
          headless: false,
          channel: this.channel,
          viewport: null,
          timeout: DRIVER_NAVIGATION_TIMEOUT_MS,
          ...launchOptions(this.stealthLevel, proxy, key),
          // Signals are handled by the module's own graceful shutdown.
          handleSIGINT: false,
          handleSIGTERM: false,
          handleSIGHUP: false,
        })
      } catch (error) {
        this.logger.error('browser launch failed', { error, channel: this.channel })
        throw new DriverUnavailableError('Browser could not be launched', { cause: error })
      }
      if (this.stealthLevel === 'full') await context.addInitScript(harden)
      this.launchedProxy.set(key, proxy?.server ?? null)
      context.on('close', () => {
        if (this.contexts.get(key) === context) this.contexts.delete(key)
      })
      this.contexts.set(key, context)
      return context
    })()

    this.launching.set(key, launch)
    try {
      return await launch
    } finally {
      this.launching.delete(key)
    }
  }

  private async closePage(page: Page): Promise<void> {
    try {
      await page.close()
    } catch (error) {
      this.logger.debug('probe tab already closed', { error })
    }
  }

  async openPortal(key: string, options: DriverCallOptions = {}): Promise<void> {
    const context = await this.context(key)
    if (options.signal?.aborted) return
    const page = context.pages()[0] ?? (await context.newPage())
    try {
      await page.goto(RIOT_PORTAL_URL, { waitUntil: 'domcontentloaded', timeout: DRIVER_NAVIGATION_TIMEOUT_MS })
    } catch (error) {
      // The window stays open for the user even if the first navigation is slow.
      this.logger.warn('portal navigation did not finish', { error })
    }
    await page.bringToFront()
  }

  // ── Auto sign-in (Riot auth host) ──
  async signIn(key: string, credentials: { username: string; password: string }, hooks: SignInHooks): Promise<SignInResult> {
    const proxy = hooks.proxy ?? pickProxy(hooks.proxyUrl ?? null, this.proxyPool, credentials.username)
    this.proxies.set(key, proxy)
    if (this.contexts.has(key) && this.launchedProxy.get(key) !== (proxy?.server ?? null)) {
      await this.closeSession(key, { deleteProfile: false })
    }
    const page = await this.workPage(key)
    try {
      await page.goto(RIOT_PORTAL_URL, { waitUntil: 'domcontentloaded', timeout: DRIVER_NAVIGATION_TIMEOUT_MS })
    } catch (error) {
      this.logger.warn('sign-in navigation failed', { error })
    }
    if (classifyRiotUrl(await this.settledUrl(page, hooks.signal)) === 'AUTHENTICATED') return { outcome: 'authenticated' }

    const username = await this.waitForVisible(page, RIOT_SIGNIN_USERNAME_SELECTORS, SIGNIN_STEP_WAIT_MS, hooks.signal)
    if (!username) {
      if (await this.anyVisible(page, RIOT_CHALLENGE_FRAME_SELECTORS)) return { outcome: 'verification_required' }
      return { outcome: 'form_not_found' }
    }
    await username.fill(credentials.username)

    let password = await this.firstVisible(page, RIOT_SIGNIN_PASSWORD_SELECTORS)
    if (!password) {
      await username.press('Enter')
      password = await this.waitForVisible(page, RIOT_SIGNIN_PASSWORD_SELECTORS, SIGNIN_STEP_WAIT_MS, hooks.signal)
    }
    if (!password) {
      if (await this.anyVisible(page, RIOT_CHALLENGE_FRAME_SELECTORS)) return { outcome: 'verification_required' }
      return { outcome: 'form_not_found' }
    }
    await password.fill(credentials.password)

    // A captcha widget may already be on the form; submit anyway and let resolveSignIn wait for the operator.
    const submit = await this.firstVisible(page, RIOT_SIGNIN_SUBMIT_SELECTORS)
    if (submit) await submit.click()
    else await password.press('Enter')

    const result = await this.resolveSignIn(page, hooks, proxy)
    this.logger.info('auto sign-in finished', { outcome: result.outcome })
    return result
  }

  private async signInCodeField(page: Page): Promise<boolean> {
    if (await this.firstVisible(page, RIOT_CODE_INPUT_SELECTORS)) return true
    return (await page.locator(RIOT_SPLIT_CODE_BOX_SELECTOR).filter({ visible: true }).count()) >= 4
  }

  private async fillSignInCode(page: Page, code: string): Promise<boolean> {
    const single = await this.firstVisible(page, RIOT_CODE_INPUT_SELECTORS)
    if (single) {
      await single.fill(code)
      return true
    }
    const boxes = page.locator(RIOT_SPLIT_CODE_BOX_SELECTOR).filter({ visible: true })
    if ((await boxes.count()) < code.length) return false
    for (let index = 0; index < code.length; index += 1) await boxes.nth(index).fill(code.charAt(index))
    return true
  }

  /** Watches the sign-in page until it lands signed in, shows an error/captcha, or asks for the e-mail code. */
  private async resolveSignIn(page: Page, hooks: SignInHooks, proxy: Proxy | null): Promise<SignInResult> {
    let deadline = this.clock.now().getTime() + SIGNIN_SETTLE_MS
    let codeHandled = false
    let challengeSeen = false
    while (this.clock.now().getTime() < deadline) {
      if (hooks.signal?.aborted) return { outcome: 'verification_required' }
      if (classifyRiotUrl(page.url()) === 'AUTHENTICATED') return { outcome: 'authenticated' }
      const credError = (await this.errorTexts(page)).find(text => /invalid|incorrect|wrong|credential|password|username|match/i.test(text))
      if (credError) return { outcome: 'rejected', message: credError }
      if (await this.anyVisible(page, RIOT_CHALLENGE_FRAME_SELECTORS)) {
        // Captcha stays with the operator: keep the window as is and wait for them to solve it, then carry on
        // (code entry / sign-in detection) automatically. Only hand over if it is still unsolved at the deadline.
        if (!challengeSeen) {
          challengeSeen = true
          deadline = Math.max(deadline, this.clock.now().getTime() + SIGNIN_CHALLENGE_WAIT_MS)
          const result = await solveCaptchaIfPresent(page, this.captcha, {
            proxy,
            label: 'signin',
            logger: this.logger,
            onManual: async () => {
              await page.bringToFront().catch(() => {})
              this.logger.info('auto sign-in waiting for the operator to solve a captcha')
            },
          })
          if (result === 'solved') {
            const submit = await this.firstVisible(page, RIOT_SIGNIN_SUBMIT_SELECTORS)
            if (submit) await submit.click().catch(() => {})
            await sleep(DRIVER_URL_POLL_MS * 4, hooks.signal)
            continue
          }
        }
        await sleep(DRIVER_URL_POLL_MS * 2, hooks.signal)
        continue
      }
      if (!codeHandled && (await this.signInCodeField(page))) {
        codeHandled = true
        const code = await hooks.requestCode()
        if (!code) return { outcome: 'code_unavailable' }
        if (!(await this.fillSignInCode(page, code.trim()))) return { outcome: 'form_not_found' }
        const submit = await this.firstVisible(page, RIOT_SIGNIN_SUBMIT_SELECTORS)
        if (submit) await submit.click().catch(() => {})
        else await page.keyboard.press('Enter').catch(() => {})
      }
      await sleep(DRIVER_URL_POLL_MS * 2, hooks.signal)
    }
    return classifyRiotUrl(page.url()) === 'AUTHENTICATED' ? { outcome: 'authenticated' } : { outcome: 'verification_required' }
  }

  private async settledUrl(page: Page, signal: AbortSignal | undefined): Promise<string> {
    const deadline = this.clock.now().getTime() + DRIVER_NAVIGATION_TIMEOUT_MS
    let last = page.url()
    let stableSince = this.clock.now().getTime()
    while (this.clock.now().getTime() < deadline) {
      await sleep(DRIVER_URL_POLL_MS, signal)
      const current = page.url()
      const now = this.clock.now().getTime()
      if (current !== last) {
        last = current
        stableSince = now
      } else if (now - stableSince >= DRIVER_URL_SETTLE_MS) {
        return current
      }
    }
    return last
  }

  private async anyVisible(page: Page, selectors: readonly string[]): Promise<boolean> {
    for (const selector of selectors) {
      if ((await page.locator(selector).filter({ visible: true }).count()) > 0) return true
    }
    return false
  }

  /** Reads (never touches) the operator's tabs: is a Riot sign-in page waiting for a captcha or a code? */
  private async operatorNeedsVerification(context: BrowserContext): Promise<boolean> {
    for (const page of context.pages()) {
      const url = page.url()
      if (classifyRiotUrl(url) !== 'LOGIN_REQUIRED') continue
      try {
        const state = classifyRiotPage({
          url,
          challengeVisible: await this.anyVisible(page, RIOT_CHALLENGE_FRAME_SELECTORS),
          codeInputVisible: await this.anyVisible(page, RIOT_CODE_INPUT_SELECTORS),
        })
        if (state === 'VERIFICATION_REQUIRED') return true
      } catch (error) {
        // The tab can navigate or close while it is read; that is not a verification signal.
        this.logger.debug('operator tab could not be inspected', { error })
      }
    }
    return false
  }

  /** True when one of the operator's tabs sits on a Riot sign-in host (reads `url()` only). */
  private operatorOnAuthHost(context: BrowserContext): boolean {
    return context.pages().some(page => classifyRiotUrl(page.url()) === 'LOGIN_REQUIRED')
  }

  async probeSession(key: string, options: DriverCallOptions = {}): Promise<SessionProbe> {
    const context = await this.context(key)
    // Checked first: opening a probe tab while Riot waits for a captcha or code could restart
    // the operator's sign-in, and the answer is already known.
    if (await this.operatorNeedsVerification(context)) {
      return { state: 'VERIFICATION_REQUIRED', checkedAt: this.clock.now().toISOString() }
    }
    // The operator is typing into Riot's sign-in page: a new tab would steal focus, and the answer is known.
    if (this.operatorOnAuthHost(context)) {
      return { state: 'LOGIN_REQUIRED', checkedAt: this.clock.now().toISOString() }
    }
    // Polled every few seconds: never open a probe tab. A tab already on the signed-in portal answers
    // the question by its URL alone; otherwise the operator's own window is pointed at the portal.
    const openPages = context.pages()
    if (openPages.some(page => classifyRiotUrl(page.url()) === 'AUTHENTICATED')) {
      return { state: 'AUTHENTICATED', checkedAt: this.clock.now().toISOString() }
    }
    const page = openPages[0] ?? (await context.newPage())
    try {
      await page.goto(RIOT_PORTAL_URL, { waitUntil: 'domcontentloaded', timeout: DRIVER_NAVIGATION_TIMEOUT_MS })
    } catch (error) {
      this.logger.warn('session probe navigation failed', { error })
      return { state: 'UNKNOWN', checkedAt: this.clock.now().toISOString() }
    }
    const url = await this.settledUrl(page, options.signal)
    return { state: classifyRiotUrl(url), checkedAt: this.clock.now().toISOString() }
  }

  // ── Form automation (signed-in portal only; never sign-in, captcha or 2FA pages) ──

  /** The operator's own window (first tab of the profile), brought to the front so they can watch. */
  private async workPage(key: string): Promise<Page> {
    const context = await this.context(key)
    const page = context.pages()[0] ?? (await context.newPage())
    await page.bringToFront()
    return page
  }

  private async firstVisible(scope: LocatorScope, selectors: readonly string[]): Promise<Locator | null> {
    for (const selector of selectors) {
      const locator = scope.locator(selector).filter({ visible: true }).first()
      if ((await locator.count()) > 0) return locator
    }
    return null
  }

  private async waitForVisible(page: Page, selectors: readonly string[], timeoutMs: number, signal: AbortSignal | undefined): Promise<Locator | null> {
    const deadline = this.clock.now().getTime() + timeoutMs
    for (;;) {
      const found = await this.firstVisible(page, selectors)
      if (found) return found
      if (this.clock.now().getTime() >= deadline) return null
      await sleep(DRIVER_URL_POLL_MS, signal)
    }
  }

  /** Loads the portal in the operator's window; false when it does not land signed in. */
  private async openSignedInPortal(page: Page, signal: AbortSignal | undefined): Promise<boolean> {
    try {
      await page.goto(RIOT_PORTAL_URL, { waitUntil: 'domcontentloaded', timeout: DRIVER_NAVIGATION_TIMEOUT_MS })
    } catch (error) {
      this.logger.warn('portal navigation for form automation failed', { error })
      return false
    }
    return classifyRiotUrl(await this.settledUrl(page, signal)) === 'AUTHENTICATED'
  }

  private async errorTexts(page: Page): Promise<string[]> {
    const texts: string[] = []
    for (const selector of RIOT_FORM_ERROR_SELECTORS) {
      const items = page.locator(selector).filter({ visible: true })
      const count = await items.count()
      for (let index = 0; index < count; index += 1) {
        const text = ((await items.nth(index).textContent()) ?? '').replace(/\s+/g, ' ').trim()
        if (text) texts.push(text.slice(0, DRIVER_ERROR_TEXT_MAX_CHARS))
      }
    }
    return texts
  }

  private async codeFieldVisible(page: Page): Promise<boolean> {
    if (await this.firstVisible(page, RIOT_FORM_CODE_INPUT_SELECTORS)) return true
    return (await page.locator(RIOT_SPLIT_CODE_BOX_SELECTOR).filter({ visible: true }).count()) >= 4
  }

  /**
   * Submits the form that contains `field` (its own submit button, else Enter in the field), then
   * watches the page: a new error wins, then a newly shown code field; silence means submitted.
   */
  private async submitFrom(page: Page, field: Locator, codeFieldWasVisible: boolean, signal: AbortSignal | undefined): Promise<FormAutomationResult> {
    const form = field.locator('xpath=ancestor::form[1]')
    const scope: LocatorScope = (await form.count()) > 0 ? form : page
    const button = await this.firstVisible(scope, RIOT_FORM_SUBMIT_SELECTORS)
    const before = new Set(await this.errorTexts(page))
    if (button) await button.click()
    else await field.press('Enter')

    const deadline = this.clock.now().getTime() + DRIVER_SUBMIT_SETTLE_MS
    while (this.clock.now().getTime() < deadline) {
      await sleep(DRIVER_URL_POLL_MS * 2, signal)
      const fresh = (await this.errorTexts(page)).find(text => !before.has(text))
      if (fresh) return { outcome: 'rejected', message: fresh }
      if (!codeFieldWasVisible && (await this.codeFieldVisible(page))) return { outcome: 'code_required' }
    }
    if (classifyRiotUrl(page.url()) === 'LOGIN_REQUIRED') return { outcome: 'login_required' }
    return { outcome: 'submitted' }
  }

  private async automate(step: string, run: () => Promise<FormAutomationResult>): Promise<FormAutomationResult> {
    const result = await run()
    // Outcome only: values typed into the page are never logged.
    this.logger.info('portal form automation finished', { step, outcome: result.outcome })
    return result
  }

  async requestEmailChange(key: string, newEmail: string, options: DriverCallOptions = {}): Promise<FormAutomationResult> {
    return this.automate('email', async () => {
      const page = await this.workPage(key)
      if (!(await this.openSignedInPortal(page, options.signal))) return { outcome: 'login_required' }
      await this.waitForVisible(page, [...RIOT_EMAIL_CHANGE_TRIGGER_SELECTORS, ...RIOT_EMAIL_INPUT_SELECTORS], DRIVER_FORM_WAIT_MS, options.signal)
      const trigger = await this.firstVisible(page, RIOT_EMAIL_CHANGE_TRIGGER_SELECTORS)
      if (trigger) await trigger.click()
      const input = await this.waitForVisible(page, RIOT_EMAIL_INPUT_SELECTORS, DRIVER_FORM_WAIT_MS, options.signal)
      if (!input) return { outcome: 'form_not_found' }
      await input.fill(newEmail)
      return this.submitFrom(page, input, false, options.signal)
    })
  }

  async enterVerificationCode(key: string, code: string, options: DriverCallOptions = {}): Promise<FormAutomationResult> {
    return this.automate('code', async () => {
      const page = await this.workPage(key)
      // Only codes asked for by the signed-in portal; sign-in 2FA stays with the operator.
      if (classifyRiotUrl(page.url()) !== 'AUTHENTICATED') return { outcome: 'login_required' }
      const single = await this.waitForVisible(page, RIOT_FORM_CODE_INPUT_SELECTORS, DRIVER_FORM_WAIT_MS / 4, options.signal)
      if (single) {
        await single.fill(code)
        return this.submitFrom(page, single, true, options.signal)
      }
      const boxes = page.locator(RIOT_SPLIT_CODE_BOX_SELECTOR).filter({ visible: true })
      if ((await boxes.count()) < code.length) return { outcome: 'form_not_found' }
      for (let index = 0; index < code.length; index += 1) await boxes.nth(index).fill(code.charAt(index))
      return this.submitFrom(page, boxes.last(), true, options.signal)
    })
  }

  private async passwordFields(page: Page): Promise<{ current: Locator; next: Locator; confirm: Locator } | null> {
    const current = await this.firstVisible(page, RIOT_CURRENT_PASSWORD_SELECTORS)
    const next = await this.firstVisible(page, RIOT_NEW_PASSWORD_SELECTORS)
    const confirm = await this.firstVisible(page, RIOT_CONFIRM_PASSWORD_SELECTORS)
    if (current && next && confirm) return { current, next, confirm }
    // Unnamed fields: only an unambiguous current / new / confirm trio is used.
    const visible = page.locator('input[type="password"]').filter({ visible: true })
    if ((await visible.count()) === 3) return { current: visible.nth(0), next: visible.nth(1), confirm: visible.nth(2) }
    return null
  }

  async changePassword(key: string, currentPassword: string, newPassword: string, options: DriverCallOptions = {}): Promise<FormAutomationResult> {
    return this.automate('password', async () => {
      const page = await this.workPage(key)
      if (!(await this.openSignedInPortal(page, options.signal))) return { outcome: 'login_required' }
      await this.waitForVisible(page, [...RIOT_PASSWORD_CHANGE_TRIGGER_SELECTORS, 'input[type="password"]'], DRIVER_FORM_WAIT_MS, options.signal)
      const trigger = await this.firstVisible(page, RIOT_PASSWORD_CHANGE_TRIGGER_SELECTORS)
      if (trigger) await trigger.click()
      await this.waitForVisible(page, ['input[type="password"]'], DRIVER_FORM_WAIT_MS, options.signal)
      const fields = await this.passwordFields(page)
      if (!fields) return { outcome: 'form_not_found' }
      await fields.current.fill(currentPassword)
      await fields.next.fill(newPassword)
      await fields.confirm.fill(newPassword)
      return this.submitFrom(page, fields.confirm, false, options.signal)
    })
  }

  async resetSession(key: string): Promise<void> {
    await this.closeSession(key, { deleteProfile: true })
  }

  async closeSession(key: string, options: { deleteProfile: boolean }): Promise<void> {
    const dir = this.profileDir(key)
    const pending = this.launching.get(key)
    if (pending) await pending
    const context = this.contexts.get(key)
    if (context) {
      this.contexts.delete(key)
      await context.close()
    }
    if (options.deleteProfile) await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }

  async shutdown(): Promise<void> {
    const contexts = [...this.contexts.entries()]
    this.contexts.clear()
    const results = await Promise.allSettled(contexts.map(([, context]) => context.close()))
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        this.logger.warn('browser context did not close cleanly', { key: contexts[index][0], error: result.reason })
      }
    })
  }
}
