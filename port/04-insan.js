'use strict'
const rand = (a, b) => a + Math.random() * (b - a)

const idle = (page, a = 350, b = 1200) => page.waitForTimeout(rand(a, b))

async function type(locator, text) {
  await locator.click()
  await locator.fill('')
  await new Promise(r => setTimeout(r, rand(70, 180)))
  for (const ch of text) {
    await locator.pressSequentially(ch, { delay: rand(30, 95) })
    if (Math.random() < 0.04) await new Promise(r => setTimeout(r, rand(120, 380)))
  }
}

async function clickHuman(page, locator) {
  const box = await locator.boundingBox().catch(() => null)
  if (box) {
    await page.mouse.move(
      box.x + box.width * rand(0.3, 0.7),
      box.y + box.height * rand(0.3, 0.7),
      { steps: Math.floor(rand(8, 20)) }
    )
    await new Promise(r => setTimeout(r, rand(50, 170)))
  }
  await locator.click()
}

async function waitAny(page, selectors, timeout = 20000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    for (const sel of selectors) {
      try {
        if (await page.locator(sel).first().isVisible()) return sel
      } catch (e) {}
    }
    await page.waitForTimeout(250)
  }
  return null
}

module.exports = { idle, type, clickHuman, waitAny, rand }
