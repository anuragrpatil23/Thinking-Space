import { readClaudeUsageLogTextBlock } from '@/services/lego_blocks/integrations/aiUsageLogBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { weekShareUsedBlock, type WeekShareUsedBlock } from '@/services/lego_blocks/units/weekShareUsedBlock'

export type { WeekShareUsedBlock }

/** How much of the week's usage these Claude Code sessions have taken since a moment. */
export const loadWeekShareUsedOrch = async (since: string, sessionIds: readonly string[]): Promise<WeekShareUsedBlock> =>
  weekShareUsedBlock(await readClaudeUsageLogTextBlock(getVaultFS()), { since, sessionIds })
