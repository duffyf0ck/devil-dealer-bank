import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'
import type { BrowserType } from 'playwright-core'
import { RIOT_CHALLENGE_FRAME_SELECTORS, RIOT_CODE_INPUT_SELECTORS } from '../config/constants'
import { createLogger } from '../infra/logger'
import { PlaywrightRiotDriver } from '../riot/playwright.driver'
import type { Clock } from '../infra/clock'

const KEY = '0f8fad5b-d9cb-469f-a165-70867728950e'
const LOGIN_URL = 'https://authenticate.riotgames.com/?client_id=x'
const PORTAL_URL = 'https://account.riotgames.com/'

/** Minimal stand-in for a Playwright page: a URL plus the selectors that are currently visible. */
class FakePage {
  currentUrl: string
  readonly visible: Set<string>
  readonly landsOn: string

  constructor(url: string, visible: string[] = [], landsOn = url) {
    this.currentUrl = url
    this.visible = new Set(visible)
    this.landsOn = landsOn
  }

  url(): string {
    return this.currentUrl
  }

  locator(selector: string) {
    return {
      filter: (options: { visible: boolean }) => {
        assert.equal(options.visible, true)
        return { count: async () => (this.visible.has(selector) ? 1 : 0) }
      },
    }
  }

  async goto(): Promise<void> {
    this.currentUrl = this.landsOn
  }

  async bringToFront(): Promise<void> {}

  async close(): Promise<void> {}
}

class FakeContext {
  readonly openPages: FakePage[]
  readonly opened: FakePage[] = []
  newPageLandsOn = PORTAL_URL

  constructor(pages: FakePage[]) {
    this.openPages = pages
  }

  pages(): FakePage[] {
    return this.openPages
  }

  async newPage(): Promise<FakePage> {
    const page = new FakePage('about:blank', [], this.newPageLandsOn)
    this.opened.push(page)
    return page
  }

  private readonly closeHandlers: Array<() => void> = []

  on(event: string, handler: () => void): void {
    if (event === 'close') this.closeHandlers.push(handler)
  }

  /** Simulates the operator closing the browser window. */
  closeByOperator(): void {
    for (const handler of this.closeHandlers) handler()
  }

  async close(): Promise<void> {}
}

let profileRoot = ''

beforeEach(async () => {
  profileRoot = await mkdtemp(path.join(tmpdir(), 'riot-am-driver-'))
})

afterEach(async () => {
  await rm(profileRoot, { recursive: true, force: true })
})

/** Advances on every read so the driver URL-settle loop finishes without real waiting on the clock. */
function tickingClock(): Clock {
  let t = Date.parse('2026-11-25T10:00:00.000Z')
  return { now: () => new Date((t += 500)) }
}

function driverFor(context: FakeContext): PlaywrightRiotDriver {
  const chromium = { launchPersistentContext: async () => context } as unknown as BrowserType
  return new PlaywrightRiotDriver({
    channel: 'chrome',
    profileRoot,
    logger: createLogger({ level: 'error' }),
    clock: tickingClock(),
    loadModule: () => ({ chromium }),
  })
}

describe('Playwright driver: verification in the operator window', () => {
  test('a visible captcha frame on the Riot sign-in page is reported without opening a probe tab', async () => {
    const context = new FakeContext([new FakePage(LOGIN_URL, [RIOT_CHALLENGE_FRAME_SELECTORS[0]])])
    const probe = await driverFor(context).probeSession(KEY)
    assert.equal(probe.state, 'VERIFICATION_REQUIRED')
    assert.equal(context.opened.length, 0, 'the operator sign-in is not disturbed')
  })

  test('a visible one-time code field is reported the same way', async () => {
    const context = new FakeContext([new FakePage(LOGIN_URL, [RIOT_CODE_INPUT_SELECTORS[0]])])
    assert.equal((await driverFor(context).probeSession(KEY)).state, 'VERIFICATION_REQUIRED')
  })

  test('an operator tab on the Riot sign-in host answers LOGIN_REQUIRED without opening a probe tab', async () => {
    const context = new FakeContext([new FakePage(LOGIN_URL)])
    const probe = await driverFor(context).probeSession(KEY)
    assert.equal(probe.state, 'LOGIN_REQUIRED')
    assert.equal(context.opened.length, 0, 'no tab is opened while the operator signs in')
  })

  test('an operator tab already on the portal answers AUTHENTICATED without navigating or opening a tab', async () => {
    const page = new FakePage(PORTAL_URL, [], LOGIN_URL)
    const context = new FakeContext([page])
    const probe = await driverFor(context).probeSession(KEY)
    assert.equal(probe.state, 'AUTHENTICATED')
    assert.equal(context.opened.length, 0, 'polling never opens a probe tab')
    assert.equal(page.url(), PORTAL_URL, 'the operator tab is not reloaded')
  })

  test('a blank operator tab is pointed at the portal instead of opening a probe tab', async () => {
    const page = new FakePage('about:blank', [], PORTAL_URL)
    const context = new FakeContext([page])
    const probe = await driverFor(context).probeSession(KEY)
    assert.equal(probe.state, 'AUTHENTICATED')
    assert.equal(context.opened.length, 0)
    assert.equal(page.url(), PORTAL_URL)
  })

  test('repeated probes never open tabs', async () => {
    const context = new FakeContext([new FakePage('about:blank', [], PORTAL_URL)])
    const driver = driverFor(context)
    for (let i = 0; i < 5; i++) assert.equal((await driver.probeSession(KEY)).state, 'AUTHENTICATED')
    assert.equal(context.opened.length, 0)
  })

  test('markers on a non-Riot tab are ignored', async () => {
    const context = new FakeContext([new FakePage('https://example.com/', [RIOT_CHALLENGE_FRAME_SELECTORS[0]], PORTAL_URL)])
    const probe = await driverFor(context).probeSession(KEY)
    assert.equal(probe.state, 'AUTHENTICATED')
    assert.equal(context.opened.length, 0)
  })
})

describe('Playwright driver: closed operator window', () => {
  test('background session checks never relaunch a window the operator closed', async () => {
    let launches = 0
    const context = new FakeContext([new FakePage(LOGIN_URL)])
    const chromium = { launchPersistentContext: async () => { launches += 1; return context } } as unknown as BrowserType
    const driver = new PlaywrightRiotDriver({
      channel: 'chrome',
      profileRoot,
      logger: createLogger({ level: 'error' }),
      clock: tickingClock(),
      loadModule: () => ({ chromium }),
    })
    assert.equal((await driver.probeSession(KEY)).state, 'LOGIN_REQUIRED')
    assert.equal(launches, 1)

    context.closeByOperator()
    for (let i = 0; i < 3; i++) assert.equal((await driver.probeSession(KEY)).state, 'UNKNOWN')
    assert.equal(launches, 1, 'no new browser window while the operator keeps it closed')

    await driver.openPortal(KEY)
    assert.equal(launches, 2, 'an explicit action reopens it')
    assert.equal((await driver.probeSession(KEY)).state, 'LOGIN_REQUIRED')
  })
})
