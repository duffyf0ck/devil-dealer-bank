import type { Locator, Page } from 'playwright-core'

export const rand = (min: number, max: number): number => min + Math.random() * (max - min)

export async function idle(page: Page, min = 350, max = 1_200): Promise<void> {
  await page.waitForTimeout(rand(min, max))
}

export async function typeHuman(locator: Locator, text: string): Promise<void> {
  await locator.click()
  await locator.fill('')
  await new Promise(resolve => setTimeout(resolve, rand(70, 180)))
  for (const char of text) {
    await locator.pressSequentially(char, { delay: rand(30, 95) })
    if (Math.random() < 0.04) await new Promise(resolve => setTimeout(resolve, rand(120, 380)))
  }
}

export async function clickHuman(page: Page, locator: Locator): Promise<void> {
  const box = await locator.boundingBox().catch(() => null)
  if (box) {
    await page.mouse.move(box.x + box.width * rand(0.3, 0.7), box.y + box.height * rand(0.3, 0.7), {
      steps: Math.floor(rand(8, 20)),
    })
    await new Promise(resolve => setTimeout(resolve, rand(50, 170)))
  }
  await locator.click()
}
