import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Account } from '@/types'
import { formatDeliveryMessage, mailboxUrl, readableMailboxLink } from '@/lib/copy-format'

const base: Account = {
  id: 'a1', account_code: 'DD-1', username: 'ornekhesap', password: 'Ab%1&x:9#',
  email: 'kutu@vinegarr.shop', email_password: 'mP-2:z', rank: 'Platinum', rank_order: 5,
  region: 'EU', level: 23, vp_balance: 0, has_battlepass: false, buy_price_usd: 10,
  sell_price_usd: 25, profit_usd: 15, status: 'in_stock', buyer: null, notes: null,
  bomba_marked_at: null, sold_at: null, created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z', deleted_at: null, skins: [], tags: [],
}

describe('sohbet teslimat mesajı', () => {
  it('FranklyMail kutusu: bilgiler girilir, kutu bağlantısı webmail.franklymail.com olur', () => {
    assert.equal(formatDeliveryMessage(base), [
      'Your account is ready, you can log in now. Here are the account details:',
      'Riot ID (login): ornekhesap',
      'Password: Ab%1&x:9#',
      'Email address: kutu@vinegarr.shop',
      'Email password: mP-2:z',
      "Open the account's mailbox at http s://web mail.franklymail.com with this email address and email password. The account's information and verification codes arrive there.",
      'Thank you for your purchase!',
    ].join('\n'))
  })

  it('YopMail kutusunda şifre satırı yok, bağlantı yopmail.com', () => {
    const text = formatDeliveryMessage({ ...base, email: 'kutu@yopmail.com', email_password: '' })
    assert.ok(!text.includes('Email password:'))
    assert.ok(text.includes("Open the account's mailbox at http s://yopmail .com with this email address."))
  })

  it('mail yoksa mail satırları ve kutu paragrafı çıkar', () => {
    assert.equal(formatDeliveryMessage({ ...base, email: '', email_password: '' }), [
      'Your account is ready, you can log in now. Here are the account details:',
      'Riot ID (login): ornekhesap',
      'Password: Ab%1&x:9#',
      'Thank you for your purchase!',
    ].join('\n'))
  })

  it('bilinen servisler kendi web arayüzüne gider', () => {
    assert.equal(mailboxUrl('x@gmail.com'), 'https://mail.google.com')
    assert.equal(mailboxUrl('x@outlook.com'), 'https://outlook.live.com/mail')
    assert.equal(mailboxUrl('x@vinegarr.shop'), 'https://webmail.franklymail.com')
  })

  it('G2G linki engellemesin diye adres boşlukla bölünür, düz URL kalmaz', () => {
    assert.equal(readableMailboxLink('https://webmail.franklymail.com'), 'http s://web mail.franklymail.com')
    assert.equal(readableMailboxLink('https://mail.google.com'), 'http s://mail .google.com')
    assert.equal(readableMailboxLink('https://outlook.live.com/mail'), 'http s://outlook .live.com/mail')
    const text = formatDeliveryMessage(base)
    assert.ok(!/https?:\/\//.test(text), 'mesajda düz URL olmamalı')
  })
})
