import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { type WorkspaceTabHistoryBlockApi } from '@/components/lego_blocks/hooks/useWorkspaceTabHistoryBlock'
import { getPlaceLabelBlock } from '@/services/lego_blocks/integrations/workspaceTabsBlock'

/**
 * The menu on Back: the places it would step through, the nearest first, and over them the start of
 * the personal tab on screen. A place goes back that many steps; the start is a new step, so Back
 * returns from it. `placeLabelByPath` is each page's name by its address, as the rail has it.
 */
export function useBackMenuBlock(
  { getBackPlaces, goBackBy }: Pick<WorkspaceTabHistoryBlockApi, 'getBackPlaces' | 'goBackBy'>,
  placeLabelByPath: Map<string, string>,
): () => ContextMenuEntryBlock[] {
  const navigate = useNavigate()
  return useCallback(() => {
    const { start, places } = getBackPlaces()
    const rows = places.map(({ route, steps, title }): ContextMenuEntryBlock => {
      const page = getPlaceLabelBlock(route, placeLabelByPath)
      return { key: String(steps), label: title ?? page, detail: title && title !== page ? page : undefined, onClick: () => goBackBy(steps) }
    })
    if (start === null) return rows
    const first: ContextMenuEntryBlock = { key: 'start', label: `Start of ${getPlaceLabelBlock(start, placeLabelByPath)}`, onClick: () => { void navigate(start) } }
    return rows.length > 0 ? [first, { key: 'line', kind: 'separator' }, ...rows] : [first]
  }, [getBackPlaces, goBackBy, navigate, placeLabelByPath])
}
