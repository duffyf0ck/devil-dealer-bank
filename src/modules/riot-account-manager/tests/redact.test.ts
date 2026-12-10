import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { createLogger } from '../infra/logger'
import { REDACTED, maskEmail, redact, redactString } from '../infra/redact'

describe('redaction', () => {
  test('masks e-mail addresses', () => {
    assert.equal(maskEmail('douay.deniz@gmail.com'), 'do***@gmail.com')
    assert.equal(maskEmail('a@b.co'), 'a***@b.co')
    assert.equal(maskEmail('broken'), REDACTED)
  })

  test('sensitive keys are removed at any depth', () => {
    const input = {
      password: 'hunter2',
      currentPasswordEnc: '{"v":1}',
      nested: { apiKey: 'k-123', token: 'tok', session: { cookie: 'riot_am_session=abc' } },
      list: [{ secret: 's' }, { accessSecret: 'mb' }],
      email: 'player@example.com',
      errorCode: 'PROVIDER_TIMEOUT',
      operationId: 'op-1',
    }
    const out = redact(input) as Record<string, unknown>
    const text = JSON.stringify(out)
    for (const secret of ['hunter2', '{"v":1}', 'k-123', 'tok', 'riot_am_session=abc', 's', 'mb', 'player@example.com']) {
      assert.ok(!text.includes(JSON.stringify(secret)), `leaked ${secret}`)
    }
    assert.equal(out.email, 'pl***@example.com')
    assert.equal(out.errorCode, 'PROVIDER_TIMEOUT', 'non-sensitive fields are kept')
    assert.equal(out.operationId, 'op-1')
  })

  test('free text: bearer tokens, key=value secrets, e-mails and long tokens are scrubbed', () => {
    const text = redactString(
      'Authorization: Bearer abc.def.ghi password=hunter2 api_key="xyz" mail me at player@example.com token ' +
        'a'.repeat(48) +
        ' hex ' +
        'f'.repeat(64),
    )
    for (const secret of ['abc.def.ghi', 'hunter2', 'xyz', 'player@example.com', 'a'.repeat(48), 'f'.repeat(64)]) {
      assert.ok(!text.includes(secret), `leaked ${secret}`)
    }
  })

  test('errors keep name/code but their messages are scrubbed; cycles are safe', () => {
    const error = Object.assign(new Error('failed for player@example.com with password=hunter2'), { code: 'E1' })
    const cyclic: Record<string, unknown> = { error }
    cyclic.self = cyclic
    const out = JSON.stringify(redact(cyclic))
    assert.ok(out.includes('E1'))
    assert.ok(!out.includes('hunter2'))
    assert.ok(!out.includes('player@example.com'))
    assert.ok(out.includes('[CIRCULAR]'))
  })

  test('logger output never contains plaintext credentials', () => {
    const lines: string[] = []
    const logger = createLogger({ level: 'debug', sink: (_level, line) => lines.push(line) })
    logger.info('login for player@example.com password=hunter2', { password: 'hunter2', newPassword: 'Zx9!Zx9!Zx9!', email: 'player@example.com' })
    logger.child({ token: 'session-token-value' }).warn('child', { nested: { secret: 'mailbox-secret' } })
    logger.debug('debug kept')
    const all = lines.join('\n')
    for (const secret of ['hunter2', 'Zx9!Zx9!Zx9!', 'player@example.com', 'session-token-value', 'mailbox-secret']) {
      assert.ok(!all.includes(secret), `leaked ${secret}`)
    }
    assert.equal(lines.length, 3)
    for (const line of lines) assert.doesNotThrow(() => JSON.parse(line))
  })

  test('log level threshold is honoured', () => {
    const lines: string[] = []
    const logger = createLogger({ level: 'warn', sink: (_level, line) => lines.push(line) })
    logger.debug('no')
    logger.info('no')
    logger.warn('yes')
    logger.error('yes')
    assert.equal(lines.length, 2)
  })
})
