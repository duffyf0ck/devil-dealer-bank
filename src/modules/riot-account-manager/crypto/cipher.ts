import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

/**
 * AES-256-GCM credential encryption.
 * Envelope (TEXT column): {"v":1,"kid":"<8 hex>","iv":"<b64>","ct":"<b64>","tag":"<b64>"}.
 * Every ciphertext is bound to its table/row/field through the AAD, so a value copied to
 * another row or column fails authentication instead of decrypting.
 */

const ALGORITHM = 'aes-256-gcm'
const ENVELOPE_VERSION = 1
const IV_BYTES = 12
const TAG_BYTES = 16
const KEY_BYTES = 32

export type CipherTable = 'riot_accounts' | 'riot_operations' | 'riot_mailboxes'

export type CipherField =
  | 'current_email'
  | 'current_password'
  | 'current_email_password'
  | 'new_email'
  | 'new_password'
  | 'previous_password'
  | 'address'
  | 'access_secret'

export function credentialAad(table: CipherTable, rowId: string, field: CipherField): string {
  return `riot-am:${table}:${rowId}:${field}`
}

/** Raised when a ciphertext cannot be authenticated. Never carries plaintext or ciphertext. */
export class CredentialDecryptionError extends Error {
  constructor(reason: string) {
    super(`Credential decryption failed: ${reason}`)
    this.name = 'CredentialDecryptionError'
  }
}

export interface CredentialCipher {
  /** Short public identifier of the key (first 8 hex chars of SHA-256(key)). */
  readonly keyId: string
  encrypt(plaintext: string, aad: string): string
  decrypt(envelope: string, aad: string): string
}

interface Envelope {
  v: number
  kid: string
  iv: string
  ct: string
  tag: string
}

function parseEnvelope(raw: string): Envelope {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new CredentialDecryptionError('malformed envelope')
  }
  if (typeof parsed !== 'object' || parsed === null) throw new CredentialDecryptionError('malformed envelope')
  const record = parsed as Record<string, unknown>
  const { v, kid, iv, ct, tag } = record
  if (typeof v !== 'number' || typeof kid !== 'string' || typeof iv !== 'string' || typeof ct !== 'string' || typeof tag !== 'string') {
    throw new CredentialDecryptionError('malformed envelope')
  }
  return { v, kid, iv, ct, tag }
}

export function createCredentialCipher(keyHex: string): CredentialCipher {
  if (!/^[0-9a-fA-F]{64}$/.test(keyHex)) throw new Error('Encryption key must be 64 hex characters')
  const key = Buffer.from(keyHex, 'hex')
  if (key.length !== KEY_BYTES) throw new Error('Encryption key must be 32 bytes')
  const keyId = createHash('sha256').update(key).digest('hex').slice(0, 8)

  return {
    keyId,

    encrypt(plaintext: string, aad: string): string {
      const iv = randomBytes(IV_BYTES)
      const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES })
      cipher.setAAD(Buffer.from(aad, 'utf8'))
      const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
      const envelope: Envelope = {
        v: ENVELOPE_VERSION,
        kid: keyId,
        iv: iv.toString('base64'),
        ct: ct.toString('base64'),
        tag: cipher.getAuthTag().toString('base64'),
      }
      return JSON.stringify(envelope)
    },

    decrypt(raw: string, aad: string): string {
      const envelope = parseEnvelope(raw)
      if (envelope.v !== ENVELOPE_VERSION) throw new CredentialDecryptionError('unsupported version')
      if (envelope.kid !== keyId) throw new CredentialDecryptionError('unknown key id')
      const iv = Buffer.from(envelope.iv, 'base64')
      const tag = Buffer.from(envelope.tag, 'base64')
      const ct = Buffer.from(envelope.ct, 'base64')
      if (iv.length !== IV_BYTES) throw new CredentialDecryptionError('invalid nonce')
      if (tag.length !== TAG_BYTES) throw new CredentialDecryptionError('invalid tag')
      const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES })
      decipher.setAAD(Buffer.from(aad, 'utf8'))
      decipher.setAuthTag(tag)
      try {
        return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8')
      } catch {
        throw new CredentialDecryptionError('authentication failed')
      }
    },
  }
}
