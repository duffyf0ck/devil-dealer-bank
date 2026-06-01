import { Account } from '@/types'

export function formatAccountForCopy(account: Account): string {
  const skinList = account.skins.map(s => s.display_name).join(', ') || 'Yok'

  return [
    '─────────────────────────────────────',
    account.account_code,
    '─────────────────────────────────────',
    `user:  ${account.username}`,
    `pass:  ${account.password}`,
    `mail:  ${account.email}`,
    `mpass: ${account.email_password}`,
    '─────────────────────────────────────',
    `Rank: ${account.rank}  |  ${account.region}  |  Lv.${account.level}`,
    `VP: ${account.vp_balance.toLocaleString()}  |  Battle Pass: ${account.has_battlepass ? 'Var' : 'Yok'}`,
    `Skinler: ${skinList}`,
    '─────────────────────────────────────',
    `Satış: $${account.sell_price_usd}`,
    '─────────────────────────────────────',
  ].join('\n')
}
