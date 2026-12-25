import { syncWhenBlock } from '@/components/lego_blocks/units/ui/SyncSheetPartsBlock'
import { readAutoCommitBlock } from '@/services/lego_blocks/integrations/autoCommitStateBlock'
import { heldLineBlock } from '@/services/lego_blocks/units/autoCommitRulesBlock'

/** One line on how the folder's own push went; null where it is off, or has not had its turn yet. */
export function autoCommitLineBlock(vaultRoot: string): { text: string; isBad: boolean } | null {
  const { isOn, held, problem, pushedAt } = readAutoCommitBlock(vaultRoot)
  if (!isOn) return null
  if (held.length > 0) return { text: heldLineBlock(held), isBad: true }
  if (problem) return { text: problem, isBad: true }
  return pushedAt ? { text: `Pushed ${syncWhenBlock(new Date(pushedAt).toISOString())}`, isBad: false } : null
}
