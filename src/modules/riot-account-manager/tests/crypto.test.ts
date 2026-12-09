import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { describe, test } from 'node:test'
import { PASSWORD_CHARSETS } from '../config/constants'
import { CredentialDecryptionError, createCredentialCipher, credentialAad } from '../crypto/cipher'
import { DEFAULT_PASSWORD_POLICY, generatePassword, passwordSatisfiesPolicy } from '../crypto/password'

const KEY = randomBytes(32).toString('hex')

describe('credential cipher (AES-256-GCM)', () => {
  const cipher = createCredentialCipher(KEY)
  const aad = credentialAad('riot_accounts', '6a1f0c1e-1111-4222-8333-944455556666', 'current_password')

  test('encryption round-trip', () => {
    for (const plaintext of ['hunter2!', 'çğıöşü — ünicode ✓', '', 'x'.repeat(1000)]) {
      assert.equal(cipher.decrypt(cipher.encrypt(plaintext, aad), aad), plaintext)
    }
  })

  test('envelope format and unique nonce per encryption', () => {
    const a = JSON.parse(cipher.encrypt('same', aad)) as Record<string, unknown>
    const b = JSON.parse(cipher.encrypt('same', aad)) as Record<string, unknown>
    assert.equal(a.v, 1)
    assert.equal(a.kid, cipher.keyId)
    assert.match(String(a.kid), /^[0-9a-f]{8}$/)
    assert.equal(Buffer.from(String(a.iv), 'base64').length, 12)
    assert.equal(Buffer.from(String(a.tag), 'base64').length, 16)
    assert.notEqual(a.iv, b.iv)
    assert.notEqual(a.ct, b.ct)
    assert.ok(!JSON.stringify(a).includes('same'))
  })

  test('tampering is detected (ciphertext, tag, nonce)', () => {
    const envelope = JSON.parse(cipher.encrypt('secret-value', aad)) as Record<string, string>
    const flip = (b64: string): string => {
      const buf = Buffer.from(b64, 'base64')
      buf[0] ^= 0x01
      return buf.toString('base64')
    }
    for (const field of ['ct', 'tag', 'iv']) {
      const tampered = JSON.stringify({ ...envelope, [field]: flip(envelope[field]) })
      assert.throws(() => cipher.decrypt(tampered, aad), CredentialDecryptionError, field)
    }
  })

  test('ciphertext moved to another row or field does not decrypt (AAD binding)', () => {
    const envelope = cipher.encrypt('secret-value', aad)
    assert.throws(() => cipher.decrypt(envelope, credentialAad('riot_accounts', 'other-row', 'current_password')), CredentialDecryptionError)
    assert.throws(() => cipher.decrypt(envelope, credentialAad('riot_accounts', '6a1f0c1e-1111-4222-8333-944455556666', 'current_email')), CredentialDecryptionError)
  })

  test('a different key is rejected; malformed envelopes are rejected without leaking content', () => {
    const other = createCredentialCipher(randomBytes(32).toString('hex'))
    const envelope = cipher.encrypt('secret-value', aad)
    assert.throws(() => other.decrypt(envelope, aad), CredentialDecryptionError)
    assert.throws(() => cipher.decrypt('not json', aad), CredentialDecryptionError)
    assert.throws(() => cipher.decrypt(JSON.stringify({ v: 2, kid: cipher.keyId, iv: '', ct: '', tag: '' }), aad), CredentialDecryptionError)
    try {
      other.decrypt(envelope, aad)
    } catch (error) {
      assert.ok(error instanceof Error && !error.message.includes('secret-value'))
    }
  })

  test('invalid keys are refused', () => {
    assert.throws(() => createCredentialCipher('abc'))
    assert.throws(() => createCredentialCipher('z'.repeat(64)))
  })
})

describe('password generation', () => {
  test('meets the policy: length and every character class', () => {
    for (let i = 0; i < 200; i += 1) {
      const password = generatePassword()
      assert.equal(password.length, DEFAULT_PASSWORD_POLICY.length)
      assert.ok(passwordSatisfiesPolicy(password), password.length.toString())
    }
  })

  test('uses only the allowed (unambiguous) alphabet', () => {
    const alphabet = Object.values(PASSWORD_CHARSETS).join('')
    const sample = Array.from({ length: 50 }, () => generatePassword()).join('')
    for (const ch of sample) assert.ok(alphabet.includes(ch), `unexpected ${ch}`)
    assert.ok(!/[lIO01]/.test(sample))
  })

  test('is unpredictable: no repeats across many generations', () => {
    const seen = new Set(Array.from({ length: 1000 }, () => generatePassword()))
    assert.equal(seen.size, 1000)
  })

  test('class coverage holds even for an adversarial random source', () => {
    const alwaysZero = (): number => 0
    const password = generatePassword({ length: 16, classes: ['lower', 'upper', 'digit', 'symbol'] }, alwaysZero)
    assert.ok(passwordSatisfiesPolicy(password, { length: 16, classes: ['lower', 'upper', 'digit', 'symbol'] }))
  })

  test('invalid policies are refused', () => {
    assert.throws(() => generatePassword({ length: 4, classes: ['lower'] }))
    assert.throws(() => generatePassword({ length: 500, classes: ['lower'] }))
    assert.throws(() => generatePassword({ length: 20, classes: [] }))
  })
})
