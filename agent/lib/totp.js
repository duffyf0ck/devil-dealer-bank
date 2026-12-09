'use strict'
const crypto = require('crypto')

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

function decodeBase32(s) {
  const clean = s.replace(/[\s-]/g, '').toUpperCase().replace(/=+$/, '')
  let bits = 0, value = 0
  const out = []
  for (const ch of clean) {
    const idx = B32.indexOf(ch)
    if (idx < 0) continue
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 0xff); bits -= 8 }
  }
  return Buffer.from(out)
}

function code(secret, step, digits) {
  const st = step || 30
  const dg = digits || 6
  const key = decodeBase32(secret)
  const counter = Math.floor(Date.now() / 1000 / st)
  const buf = Buffer.alloc(8)
  buf.writeUInt32BE(Math.floor(counter / 4294967296), 0)
  buf.writeUInt32BE(counter >>> 0, 4)
  const hmac = crypto.createHmac('sha1', key).update(buf).digest()
  const off = hmac[hmac.length - 1] & 0x0f
  const num = (hmac.readUInt32BE(off) & 0x7fffffff) % Math.pow(10, dg)
  return String(num).padStart(dg, '0')
}

module.exports = { code }
