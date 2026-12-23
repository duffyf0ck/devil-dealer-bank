/** Başka bir sitenin, açık panel üzerinden komut göndermesini engeller. */
export function isForeign(request: Request): boolean {
  const origin = request.headers.get('origin')
  return origin !== null && URL.parse(origin)?.host !== request.headers.get('host')
}
