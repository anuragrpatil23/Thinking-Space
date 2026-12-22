// F9 sync: the app's sync engine (syncEngineOrch) over F9's companies, with its
// records in the vault (f9SyncLedgerBlock) and its days counted by the market's
// close (lastSettleBlock). Datasets are added by loadF9SyncEngineBlock, the one
// place that composes it. The app asks for what is due when it comes to the front
// (useF9AppSyncBlock); everything else is asked for by a person.

import { f9CompaniesRootBlock, f9CompanyFolderBlock } from '@/personal_extension/services/lego_blocks/units/f9CompanyFolderBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { startActivity } from '@/services/lego_blocks/units/backgroundActivityBlock'
import { createSyncEngineOrch, type SyncEngineBlock } from '@/services/orchestrators/syncEngineOrch'
import { readWebullExecutionSettingsOrch } from './webullExecutionSettingsOrch'
import {
  f9TrackedTickersBlock,
  readF9SyncFactsBlock,
  readF9SyncLedgerBlock,
  readF9SyncYoursBlock,
  writeF9SyncFactsBlock,
  writeF9SyncLedgerBlock,
  writeF9SyncYoursBlock,
} from '../lego_blocks/integrations/f9SyncLedgerBlock'
import { f9SyncCompanyBlock, type F9SyncCompanyBlock, type F9SyncFactsBlock } from '../lego_blocks/units/f9SyncPlanBlock'
import { lastSettleBlock } from '../lego_blocks/units/f9SyncScheduleBlock'

export type F9SyncEngineBlock = SyncEngineBlock<F9SyncCompanyBlock, F9SyncFactsBlock>

export const f9SyncOrch: F9SyncEngineBlock = createSyncEngineOrch<F9SyncCompanyBlock, F9SyncFactsBlock>({
  label: 'F9 sync',
  dayStart: lastSettleBlock,
  roster: async (root, yours) =>
    [...yours].sort().map(ticker => f9SyncCompanyBlock({ ticker, yours: true, folder: f9CompanyFolderBlock(root, ticker), pricesRoot: f9CompaniesRootBlock(root) })),
  now: () => new Date(),
  sleep: ms => new Promise(resolve => setTimeout(resolve, ms)),
  root: async () => {
    // Without a vault there is nothing to sync
    try { getVaultFS() } catch { return null }
    return (await readWebullExecutionSettingsOrch()).executionFolderPath || null
  },
  readLedger: readF9SyncLedgerBlock,
  writeLedger: writeF9SyncLedgerBlock,
  readFacts: readF9SyncFactsBlock,
  writeFacts: writeF9SyncFactsBlock,
  readYours: readF9SyncYoursBlock,
  writeYours: writeF9SyncYoursBlock,
  tracked: f9TrackedTickersBlock,
  activity: label => startActivity({ kind: 'generic', channel: 'ambient', label }),
})
