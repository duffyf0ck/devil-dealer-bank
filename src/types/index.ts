export type AccountStatus = 'in_stock' | 'bomba' | 'reserved' | 'sold'

export type Region = 'EU' | 'NA' | 'AP' | 'LATAM' | 'BR' | 'KR'

export interface Skin {
  id: string
  account_id?: string
  skin_code: string
  display_name: string
  weapon: string
  tier: 'Exclusive' | 'Premium' | 'Deluxe' | 'Select'
  vp_cost: number
  market_value: number
}

export interface Tag {
  id: string
  tag_name: string
  tag_color: string
  is_system: boolean
}

export interface Account {
  id: string
  account_code: string
  username: string
  password: string
  email: string
  email_password: string
  rank: string
  rank_order: number
  region: Region
  level: number
  vp_balance: number
  has_battlepass: boolean
  buy_price_usd: number
  sell_price_usd: number
  profit_usd: number
  status: AccountStatus
  buyer: string | null
  notes: string | null
  bomba_marked_at: string | null
  sold_at: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null
  skins: Skin[]
  tags: Tag[]
}

export interface SaleLog {
  id: string
  account_id: string
  account_code: string
  sell_price_usd: number
  buy_price_usd: number
  profit_usd: number
  buyer: string | null
  sold_at: string
  days_in_stock: number
  rank_at_sale: string
  region_at_sale: string
}

export interface DashboardStats {
  total_in_stock: number
  total_bomba: number
  total_reserved: number
  total_sold: number
  stock_value: number
  month_profit: number
  month_sales: number
  avg_profit_per_sale: number
}
