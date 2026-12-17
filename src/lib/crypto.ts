const ALGORITHM = 'AES-GCM'
const KEY_LENGTH = 256

function getKey(): string {
  const key = process.env.ENCRYPTION_KEY
  if (!key) throw new Error('ENCRYPTION_KEY is not set')
  return key
}

async function importKey(hexKey: string): Promise<CryptoKey> {
  const keyBytes = Buffer.from(hexKey, 'hex')
  return crypto.subtle.importKey('raw', keyBytes, { name: ALGORITHM }, false, [
    'encrypt',
    'decrypt',
  ])
}

export async function encrypt(plaintext: string): Promise<string> {
  const key = await importKey(getKey())
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encoded = new TextEncoder().encode(plaintext)

  const cipherBuffer = await crypto.subtle.encrypt(
    { name: ALGORITHM, iv },
    key,
    encoded
  )

  const cipherArray = new Uint8Array(cipherBuffer)
  const tag = cipherArray.slice(-16)
  const ct = cipherArray.slice(0, -16)

  return JSON.stringify({
    ct: Buffer.from(ct).toString('base64'),
    iv: Buffer.from(iv).toString('base64'),
    tag: Buffer.from(tag).toString('base64'),
  })
}

export async function decrypt(ciphertext: string): Promise<string> {
  const key = await importKey(getKey())
  const { ct, iv, tag } = JSON.parse(ciphertext)

  const ctBytes = Buffer.from(ct, 'base64')
  const ivBytes = Buffer.from(iv, 'base64')
  const tagBytes = Buffer.from(tag, 'base64')

  const combined = new Uint8Array(ctBytes.length + tagBytes.length)
  combined.set(ctBytes)
  combined.set(tagBytes, ctBytes.length)

  const decrypted = await crypto.subtle.decrypt(
    { name: ALGORITHM, iv: ivBytes },
    key,
    combined
  )

  return new TextDecoder().decode(decrypted)
}

export function generateEncryptionKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return Buffer.from(bytes).toString('hex')
}
