// What F9 sync's things are: companies, by ticker. The planning itself is the app's
// (syncPlanBlock); this is only what F9 adds to it.

import type { SyncResultBlock, SyncThingBlock } from '@/services/lego_blocks/units/syncPlanBlock'

/**
 * What kind of thing a company is, learned once (from its price chart) and kept in
 * sync/companies.json. Datasets say what they cover in these terms, so a fund is
 * never asked for analyst estimates and a foreign listing never for SEC filings.
 */
export interface F9SyncFactsBlock {
  type?: 'stock' | 'fund' | 'index' | 'other'
  /** The currency it trades in: USD for a US listing */
  currency?: string
  exchange?: string
}

export type F9SyncResultBlock = SyncResultBlock<F9SyncFactsBlock>

/** A company to keep up to date. Its `id` is its ticker: make one with f9SyncCompanyBlock. */
export interface F9SyncCompanyBlock extends SyncThingBlock<F9SyncFactsBlock> {
  ticker: string
  /** The folder that holds its files */
  folder: string
  /** The root its prices.csv is filed under (`<pricesRoot>/<TICKER>/prices.csv`) */
  pricesRoot: string
  /** A market line (SPY), not a company: prices and quotes only, and not counted among them */
  index?: boolean
  /** Anything else a dataset's own code needs (its universe row) */
  extra?: unknown
}

export function f9SyncCompanyBlock(company: Omit<F9SyncCompanyBlock, 'id' | 'uncounted'>): F9SyncCompanyBlock {
  return { ...company, id: company.ticker, ...(company.index ? { uncounted: true } : {}) }
}

// The general kinds datasets cover, from what is known of a company (unknown counts as covered).
/** A company, not a fund or an index: what has estimates, calls, reports */
export const isOperatingCompanyBlock = (c: F9SyncCompanyBlock) => !c.index && c.facts?.type !== 'fund' && c.facts?.type !== 'index'
/** Listed in the US (trades in dollars): what the SEC has filings for */
export const isUsListingBlock = (c: F9SyncCompanyBlock) => !c.facts?.currency || c.facts.currency === 'USD'
