/** Okuma hatası. `message` doğrudan arayüzde gösterilir; içinde kimlik bilgisi ya da token bulunmaz. */
export class ReadError extends Error {
  readonly code: 'auth' | 'network' | 'rate_limit' | 'maintenance' | 'shape' | 'region' | 'http' | 'client'
  /** Aynı isteği biraz sonra yinelemek işe yarayabilir */
  readonly retryable: boolean

  constructor(code: ReadError['code'], message: string, retryable = false) {
    super(message)
    this.name = 'ReadError'
    this.code = code
    this.retryable = retryable
  }
}

export function messageOf(error: unknown): string {
  return error instanceof ReadError ? error.message : 'Beklenmeyen hata. Tekrar dene.'
}
