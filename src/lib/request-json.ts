/** Panelin kendi API'sine istek; hata yanıtındaki açıklamayı `Error` olarak verir. */
export async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: 'no-store', ...init })
  const data = await res.json().catch(() => null) as (T & { error?: string }) | null
  if (!res.ok) throw new Error(data?.error ?? `Sunucu ${res.status} döndürdü`)
  return data as T
}

export const postJson = <T>(url: string, body: unknown, signal?: AbortSignal) =>
  requestJson<T>(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal })
