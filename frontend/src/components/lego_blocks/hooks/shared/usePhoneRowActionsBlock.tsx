import { useMemo, type ReactNode } from 'react'
import { useExplorerMenuBlock } from '@/components/lego_blocks/hooks/shared/useExplorerMenuBlock'
import { useExplorerRenameBlock } from '@/components/lego_blocks/hooks/shared/useExplorerRenameBlock'
import ExplorerOpenMenuBlock from '@/components/lego_blocks/units/ExplorerOpenMenuBlock'
import { explorerRowMenuEntriesBlock } from '@/components/lego_blocks/units/explorerRowMenuBlock'
import ExplorerRowRenameBlock from '@/components/lego_blocks/units/ExplorerRowRenameBlock'
import type { SwipeActionBlock } from '@/components/lego_blocks/units/ui/SwipeRowBlock'
import type { ExplorerPathKind, NodeState, VaultExplorerBlockProps } from '@/components/lego_blocks/units/vaultExplorerPartsBlock'

const NOTHING_TO_SELECT = () => {}

/** What can be done to a row of the iPhone's files: Move and Delete by a push to the left, and by holding it the menu the whole tree has, with renaming in the row. */
export function usePhoneRowActionsBlock({ actions, nodes, loadPath, reread, setUnfolded }: {
  actions: Partial<VaultExplorerBlockProps>
  nodes: Record<string, NodeState>
  loadPath: (path: string, force?: boolean) => Promise<void>
  reread: () => void
  setUnfolded: (change: (was: string[]) => string[]) => void
}) {
  const { pendingRename, setPendingRename, inlineRename, setInlineRename, renameJustOpenedRef, bindRowRef, beginInlineRename, cancelInlineRename, commitInlineRename } = useExplorerRenameBlock({ nodes, selectRow: NOTHING_TO_SELECT, loadPath, onRenamePath: actions.onRenamePath, hideEndings: true })
  const setExpandedPaths = useMemo(() => (change: string[] | ((was: string[]) => string[])) => setUnfolded(was => (typeof change === 'function' ? change(was) : change)), [setUnfolded])
  const { contextMenu, setContextMenu, runContextAction } = useExplorerMenuBlock({ selectRow: NOTHING_TO_SELECT, setPendingRename, setExpandedPaths, loadPath, refreshRoot: reread })
  const menuActions = { ...actions, runContextAction, beginInlineRename }

  const rowProps = (path: string, kind: ExplorerPathKind) => {
    const entries = explorerRowMenuEntriesBlock({ x: 0, y: 0, path, kind }, menuActions, true)
    const swipe = (key: string, label: string, tone: SwipeActionBlock['tone']): SwipeActionBlock[] => entries.flatMap(entry => (entry.key === key && 'onClick' in entry && !entry.disabled ? [{ key, label, tone, onAction: entry.onClick }] : []))
    const isRenamed = inlineRename?.path === path && inlineRename.kind === kind
    return {
      path,
      actions: [...swipe('move', 'Move', 'muted'), ...swipe('delete', 'Delete', 'destructive')],
      onHold: (at: { x: number; y: number }) => { setPendingRename(null); setContextMenu({ ...at, path, kind }) },
      rowRef: bindRowRef(kind, path),
      rename: isRenamed && <ExplorerRowRenameBlock from={{ setInlineRename, renameJustOpenedRef, commitInlineRename, cancelInlineRename }} value={inlineRename.value} label={`Rename ${kind}`} className="h-9 text-section" />,
    }
  }
  const menu: ReactNode = <ExplorerOpenMenuBlock at={contextMenu} actions={menuActions} onIos onClose={() => setContextMenu(null)} />
  return { rowProps, menu, runContextAction, pendingRename }
}
