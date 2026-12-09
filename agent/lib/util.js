'use strict'
// [AGENT-ISOLATED] Ana Next.js uygulaması bu dosyayı import ETMEZ.
const crypto = require('crypto')

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'

function log(...a) { console.log(`[${new Date().toLocaleTimeString('tr-TR')}]`, ...a) }
function logStep(step, ...a) { log(`[${step}]`, ...a) }

function generatePassword(prefix = 'Vinegar.') {
  const bytes = crypto.randomBytes(10)
  let s = ''
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length]
  return prefix + s
}

function assert(cond, msg) { if (!cond) throw new Error(msg) }

module.exports = { log, logStep, generatePassword, assert }
