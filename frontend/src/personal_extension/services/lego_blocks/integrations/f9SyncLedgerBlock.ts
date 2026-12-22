// F9 sync's files in the vault, under <F9-execution>/sync/:
//   <dataset>.json  one dataset's ledger (syncPlanBlock): ticker -> last sync
//   yours.json      the companies in your lists, as the F9 page last saw them
//   companies.json  what kind of thing each company is (f9SyncPlanBlock.F9SyncFactsBlock)
// They live in the vault, not in this computer's storage, so every device
// knows what has already been fetched and none fetches it twice.

import { f9CompaniesRootBlock, f9CompanyFolderBlock } from '@/personal_extension/services/lego_blocks/units/f9CompanyFolderBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import type { SyncLedgerBlock } from '@/services/lego_blocks/units/syncPlanBlock'
import type { F9SyncFactsBlock } from '../units/f9SyncPlanBlock'

const TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/
const trim = (root: string) => root.replace(/\/+$/, '')
const syncDir = (root: string) => `${trim(root)}/sync`

async function readJsonBlock<T>(path: string, fallback: T): Promise<T> {
  try {
    const parsed = JSON.parse(await getVaultFS().read(path)) as T
    return parsed && typeof parsed === 'object' ? parsed : fallback
  } catch {
    return fallback
  }
}

/** Writes only when the text changed: an identical rewrite would still be re-uploaded. */
async function writeJsonBlock(root: string, name: string, value: unknown): Promise<void> {
  const fs = getVaultFS()
  const path = `${syncDir(root)}/${name}`
  const text = `${JSON.stringify(value, null, 1)}\n`
  if ((await fs.read(path).catch(() => null)) === text) return
  if (!(await fs.exists(syncDir(root)).catch(() => false))) await fs.mkdir(syncDir(root)).catch(() => undefined)
  await fs.write(path, text)
}

export function readF9SyncLedgerBlock(root: string, dataset: string): Promise<SyncLedgerBlock> {
  return readJsonBlock<SyncLedgerBlock>(`${syncDir(root)}/${dataset}.json`, {})
}

export function writeF9SyncLedgerBlock(root: string, dataset: string, ledger: SyncLedgerBlock): Promise<void> {
  // Sorted, so two devices write the same file for the same facts
  return writeJsonBlock(root, `${dataset}.json`, Object.fromEntries(Object.entries(ledger).sort(([a], [b]) => a.localeCompare(b))))
}

export async function readF9SyncYoursBlock(root: string): Promise<string[]> {
  const saved = await readJsonBlock<{ tickers?: unknown }>(`${syncDir(root)}/yours.json`, {})
  return Array.isArray(saved.tickers) ? saved.tickers.filter((t): t is string => typeof t === 'string' && TICKER.test(t)) : []
}

export function writeF9SyncYoursBlock(root: string, tickers: string[]): Promise<void> {
  return writeJsonBlock(root, 'yours.json', { tickers: [...new Set(tickers.filter(t => TICKER.test(t)))].sort() })
}

export function readF9SyncFactsBlock(root: string): Promise<Record<string, F9SyncFactsBlock>> {
  return readJsonBlock<Record<string, F9SyncFactsBlock>>(`${syncDir(root)}/companies.json`, {})
}

export function writeF9SyncFactsBlock(root: string, facts: Record<string, F9SyncFactsBlock>): Promise<void> {
  return writeJsonBlock(root, 'companies.json', Object.fromEntries(Object.entries(facts).sort(([a], [b]) => a.localeCompare(b))))
}

/**
 * Companies with an index note of their own that already hold prices. Only watched companies
 * have folders in companies/ too, with prices but no index, so a folder or prices alone is not enough.
 */
export async function f9TrackedTickersBlock(root: string): Promise<string[]> {
  const fs = getVaultFS()
  const { folders } = await fs.list(f9CompaniesRootBlock(root)).catch(() => ({ folders: [] as string[] }))
  const names = folders.filter(n => TICKER.test(n))
  const has = await Promise.all(names.map(async n => {
    const folder = f9CompanyFolderBlock(root, n)
    const [index, prices] = await Promise.all([`${folder}/${n}-index.md`, `${folder}/prices.csv`].map(p => fs.exists(p).catch(() => false)))
    return index && prices
  }))
  return names.filter((_, i) => has[i])
}
