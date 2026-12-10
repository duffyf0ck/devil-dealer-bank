export interface Fingerprint {
  userAgent: string
  viewport: { width: number; height: number }
  seed: number
}

const PROFILES: readonly Omit<Fingerprint, 'seed'>[] = [
  {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    viewport: { width: 1536, height: 864 },
  },
  {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
    viewport: { width: 1920, height: 1080 },
  },
]

function hash(value: string): number {
  let out = 7
  for (const char of value) out = (out * 31 + char.charCodeAt(0)) | 0
  return Math.abs(out)
}

export function pickFingerprint(accountId: string): Fingerprint {
  const base = PROFILES[hash(accountId) % PROFILES.length]
  return { ...base, seed: hash(accountId) % 255 }
}

export function harden(): void {
  const seed = 41
  Object.defineProperty(navigator, 'webdriver', { get: () => undefined })
  Object.defineProperty(navigator, 'languages', { get: () => ['tr-TR', 'tr', 'en-US', 'en'] })
  Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] })
  Object.defineProperty(navigator, 'mimeTypes', { get: () => [1, 2] })
  Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 })
  Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 })
  const win = window as unknown as { chrome?: { runtime?: object; app?: object } }
  win.chrome = win.chrome ?? {}
  win.chrome.runtime = win.chrome.runtime ?? {}
  win.chrome.app = win.chrome.app ?? { isInstalled: false }

  const permissions = navigator.permissions
  if (permissions?.query) {
    const original = permissions.query.bind(permissions)
    permissions.query = ((descriptor: PermissionDescriptor) =>
      descriptor.name === 'notifications'
        ? Promise.resolve({ state: Notification.permission, onchange: null } as PermissionStatus)
        : original(descriptor)) as typeof permissions.query
  }

  try {
    const gl = WebGLRenderingContext.prototype.getParameter
    WebGLRenderingContext.prototype.getParameter = function (parameter: number) {
      if (parameter === 37445) return 'Intel Inc.'
      if (parameter === 37446) return 'Intel Iris OpenGL Engine'
      return gl.call(this, parameter)
    }
  } catch {}

  try {
    const toDataUrl = HTMLCanvasElement.prototype.toDataURL
    HTMLCanvasElement.prototype.toDataURL = function (this: HTMLCanvasElement, ...args: unknown[]) {
      try {
        const context = this.getContext('2d')
        if (context && this.width > 0 && this.height > 0) {
          const pixel = context.getImageData(0, 0, 1, 1)
          pixel.data[0] = (pixel.data[0] + seed) % 255
          context.putImageData(pixel, 0, 0)
        }
      } catch {}
      return toDataUrl.apply(this, args as [])
    } as typeof HTMLCanvasElement.prototype.toDataURL
  } catch {}
}
