import assert from 'node:assert/strict'
import { describe, test } from 'node:test'

/** RAM Agent ayrı bir CommonJS sürecidir; iptal kuralları ağsız, tarayıcısız bu dosyada durur. */
const cancel = (await import(new URL('../../../../agent/lib/cancel.js', import.meta.url).href)).default as {
  CANCELLED: string
  canRetry(message: string, attempts: number, max: number): boolean
  explain(message: string): string
  isCancelled(sb: unknown, id: string): Promise<boolean>
  patchUnlessCancelled(sb: unknown, id: string, fields: Record<string, unknown>): Promise<boolean>
  untilCancelled<T>(job: Promise<T>, check: () => unknown, everyMs: number): Promise<T>
}

type Row = { id: string; status: string; [key: string]: unknown }

/** Kuyruk tablosunun kuralların kullandığı kadarı. */
function fakeQueue(rows: Row[], broken = false) {
  return {
    from() {
      const tests: ((row: Row) => boolean)[] = []
      let fields: Record<string, unknown> | null = null
      const run = () => {
        if (broken) return { data: null, error: { message: 'bağlantı yok' } }
        const hits = rows.filter(row => tests.every(matches => matches(row)))
        if (fields !== null) for (const row of hits) Object.assign(row, fields)
        return { data: hits.map(row => ({ ...row })), error: null }
      }
      const query = {
        select: () => query,
        update: (next: Record<string, unknown>) => { fields = next; return query },
        eq: (key: string, value: unknown) => { tests.push(row => row[key] === value); return query },
        in: (key: string, values: unknown[]) => { tests.push(row => values.includes(row[key])); return query },
        maybeSingle: async () => { const { data, error } = run(); return { data: data?.[0] ?? null, error } },
        then: (done: (value: unknown) => unknown) => Promise.resolve(run()).then(done),
      }
      return query
    },
  }
}

const RETRY = { status: 'pending', attempts: 1, step: null, error_message: 'pencere kapandi' }

describe('panelden iptal edilen satır agent tarafında da biter', () => {
  test('iptal edilen satır yeniden sıraya konmaz', async () => {
    const rows: Row[] = [{ id: 'eski', status: 'failed', error_message: 'operatör iptal etti' }]
    assert.equal(await cancel.patchUnlessCancelled(fakeQueue(rows), 'eski', RETRY), false)
    assert.deepEqual(rows, [{ id: 'eski', status: 'failed', error_message: 'operatör iptal etti' }])
  })

  test('iptal edilmemiş satır eskisi gibi yeniden denenir', async () => {
    const rows: Row[] = [{ id: 'a', status: 'processing' }, { id: 'b', status: 'processing' }]
    assert.equal(await cancel.patchUnlessCancelled(fakeQueue(rows), 'a', RETRY), true)
    assert.equal(rows[0].status, 'pending')
    assert.equal(rows[1].status, 'processing')
  })

  test('iptal: satır failed ya da silinmiş; bağlantı hatası iptal sayılmaz', async () => {
    const rows: Row[] = [{ id: 'iptal', status: 'failed' }, { id: 'suruyor', status: 'processing' }]
    assert.equal(await cancel.isCancelled(fakeQueue(rows), 'iptal'), true)
    assert.equal(await cancel.isCancelled(fakeQueue(rows), 'silinmis'), true)
    assert.equal(await cancel.isCancelled(fakeQueue(rows), 'suruyor'), false)
    assert.equal(await cancel.isCancelled(fakeQueue(rows, true), 'iptal'), false)
  })
})

describe('hangi hata kendiliğinden yeniden denenir', () => {
  test('giriş sırasındaki geçici hata denenir, hak bitince durur', () => {
    assert.equal(cancel.canRetry('pencere kapandi', 1, 3), true)
    assert.equal(cancel.canRetry('pencere kapandi', 3, 3), false)
  })

  test('form gönderildikten sonraki hata, yanlış şifre ve erişilemeyen posta denenmez', () => {
    for (const message of ['guncelleme: mail onay linki alinamadi', 'guncelleme: Timeout', 'giris reddedildi: x', '2FA kodu alinamadi (imap erisilemedi: x)']) {
      assert.equal(cancel.canRetry(message, 1, 3), false, message)
    }
  })

  test('onay maili gelmediyse panel ne yapılacağını söyler, diğer hatalar aynen kalır', () => {
    const text = cancel.explain('guncelleme: mail onay linki alinamadi')
    assert.match(text, /onay maili yeni kutuya gelmedi/)
    assert.ok(text.length <= 300)
    assert.equal(cancel.explain('pencere kapandi'), 'pencere kapandi')
  })
})

describe('giriş beklerken iptal', () => {
  test('bitmeyen giriş iptal gelince hemen bırakılır', async () => {
    let looks = 0
    await assert.rejects(
      cancel.untilCancelled(new Promise(() => undefined), () => ++looks >= 3, 5),
      (error: unknown) => error instanceof Error && error.message === cancel.CANCELLED,
    )
    assert.equal(looks, 3)
  })

  test('iptal yoksa girişin sonucu ve hatası aynen geçer, izleme durur', async () => {
    let looks = 0
    const check = () => { looks += 1; return false }
    assert.equal(await cancel.untilCancelled(new Promise(done => setTimeout(done, 30, 'tamam')), check, 5), 'tamam')
    const seen = looks
    await new Promise(done => setTimeout(done, 30))
    assert.equal(looks, seen)
    await assert.rejects(cancel.untilCancelled(Promise.reject(new Error('giris reddedildi')), check, 5), /giris reddedildi/)
  })

  test('durum okunamazsa giriş kesilmez', async () => {
    const check = () => { throw new Error('bağlantı yok') }
    assert.equal(await cancel.untilCancelled(new Promise(done => setTimeout(done, 25, 'tamam')), check, 5), 'tamam')
  })
})
