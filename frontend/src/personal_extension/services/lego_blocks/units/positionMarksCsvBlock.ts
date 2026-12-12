// Webull's view of every position at each sync, kept per company in
// <execution>/<TICKER>/position-history/webull-YYYY-MM.csv. Webull only ever
// reports a snapshot (quantity, average cost, last price, value), so this is
// how a position gets a price history at all: each sync adds a row. A change
// in quantity or average cost between rows also shows an add or a trim.
//
// Beside it, position-history/market-YYYY-MM.csv holds the market's daily
// quote for the same contracts (followedOptionQuotesBlock): Webull's marks say
// what the broker valued it at, the market file what it traded at.
//
// Before 2026-10-31 the rows went to one position-marks.csv per company, keyed
// by the position file's name. Those were moved here that day, so the oldest
// rows carry that name as their position id.

export const POSITION_HISTORY_DIR_BLOCK = 'position-history'
export const POSITION_MARKS_HEADER_BLOCK = 'synced_at,position_id,account,kind,expiry,strike,right,quantity,avg_cost,last_price,market_value,unrealized_pl'

export interface PositionMarkBlock {
  /** ISO time of the sync */
  at: string
  /** Webull's position id, or the old file name for rows moved from position-marks.csv */
  positionId: string
  account: string
  /** 'stock' or 'option'; '' when an old row did not say */
  kind: string
  expiry: string
  strike: string
  /** 'call' or 'put' for an option */
  right: string
  quantity: string
  avgCost: string
  lastPrice: string
  marketValue: string
  unrealizedPl: string
}

/** The month's file for a sync at `at`, relative to the company folder. */
export const webullMarksMonthFileBlock = (at: string) => `${POSITION_HISTORY_DIR_BLOCK}/webull-${at.slice(0, 7)}.csv`

function csvCellBlock(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

/** The marks whose figures differ from their position's last row in `existing` (all of them when it has none). */
export function changedMarksBlock(existing: string | null, marks: PositionMarkBlock[]): PositionMarkBlock[] {
  const last = new Map<string, string>()
  for (const line of (existing ?? '').split('\n').slice(1)) {
    const cells = line.split(',')
    if (cells.length > 11) last.set(cells[1], cells.slice(7, 12).join(','))
  }
  return marks.filter(m => last.get(m.positionId) !== [m.quantity, m.avgCost, m.lastPrice, m.marketValue, m.unrealizedPl].map(csvCellBlock).join(','))
}

export function appendPositionMarksBlock(existing: string | null, marks: PositionMarkBlock[]): string {
  const base = existing && existing.trim() ? existing.replace(/\n*$/, '\n') : `${POSITION_MARKS_HEADER_BLOCK}\n`
  const rows = marks.map((m) => [m.at, m.positionId, m.account, m.kind, m.expiry, m.strike, m.right, m.quantity, m.avgCost, m.lastPrice, m.marketValue, m.unrealizedPl]
    .map(csvCellBlock).join(','))
  return rows.length === 0 ? base : `${base}${rows.join('\n')}\n`
}

export interface PositionMarkRowBlock {
  at: string
  quantity: number | null
  avgCost: number | null
  lastPrice: number | null
  marketValue: number | null
}

/** Rows for one position, oldest first. */
export function readPositionMarksBlock(csv: string, positionId: string): PositionMarkRowBlock[] {
  const num = (v: string | undefined) => {
    const n = Number(v)
    return v !== undefined && v !== '' && Number.isFinite(n) ? n : null
  }
  return csv.split('\n').slice(1)
    .map((line) => line.split(','))
    .filter((cells) => cells[1] === positionId)
    .map((cells) => ({ at: cells[0], quantity: num(cells[7]), avgCost: num(cells[8]), lastPrice: num(cells[9]), marketValue: num(cells[10]) }))
    .sort((a, b) => a.at.localeCompare(b.at))
}
