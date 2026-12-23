import type { Account } from '@/types'

const LINE = '─────────────────────────────────────'

export function formatAccountForCopy(account: Account): string {
  return [
    LINE,
    account.account_code,
    LINE,
    `user:  ${account.username}`,
    `pass:  ${account.password}`,
    `mail:  ${account.email}`,
    `mpass: ${account.email_password}`,
    LINE,
    `Rank: ${account.rank}  |  ${account.region}  |  Lv.${account.level}`,
    `VP: ${account.vp_balance.toLocaleString()}  |  BP: ${account.has_battlepass ? 'VAR' : 'YOK'}`,
    `Skinler: ${account.skins.map(s => s.display_name).join(', ') || 'Yok'}`,
    LINE,
    `Satış: $${account.sell_price_usd}`,
    LINE,
  ].join('\n')
}
