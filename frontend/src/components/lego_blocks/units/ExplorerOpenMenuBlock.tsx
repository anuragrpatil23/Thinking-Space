import { explorerRowMenuEntriesBlock, type ExplorerRowMenuActionsBlock } from '@/components/lego_blocks/units/explorerRowMenuBlock'
import ContextMenuBlock from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import type { ExplorerMenuAtBlock } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'

/** The menu of the row it was asked for at, if any. */
export default function ExplorerOpenMenuBlock({ at, actions, onIos, onClose }: { at: ExplorerMenuAtBlock | null; actions: ExplorerRowMenuActionsBlock; onIos: boolean; onClose: () => void }) {
  return at && <ContextMenuBlock entries={explorerRowMenuEntriesBlock(at, actions, onIos)} position={{ x: at.x, y: at.y }} onClose={onClose} />
}
