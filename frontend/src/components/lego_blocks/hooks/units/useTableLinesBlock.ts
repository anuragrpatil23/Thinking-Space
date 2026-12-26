import { useCallback, useMemo, useRef, useState } from 'react'
import { useWindowedRowsBlock } from '@/components/lego_blocks/hooks/shared/useWindowedRowsBlock'
import type { TableColumnsBlock } from '@/components/lego_blocks/hooks/units/useTableColumnsBlock'
import type { useTableGroupsBlock } from '@/components/lego_blocks/hooks/units/useTableGroupsBlock'
import type { useTableViewBlock } from '@/components/lego_blocks/hooks/units/useTableViewBlock'
import type { DataTableAskedBlock } from '@/components/lego_blocks/units/ui/dataTableAskedBlock'
import type { DataTableRefsBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { tableLinesBlock } from '@/services/lego_blocks/units/tableLinesBlock'

/** Past this many lines, only the ones on screen are drawn (useWindowedRowsBlock). */
const WINDOWED_FROM_LINES = 150

/**
 * The lines of the shared table, a group's own and its rows', and which of them
 * are drawn: what the person folded, how many show of a table with a `limit`,
 * and what is on screen.
 */
export function useTableLinesBlock<T>({ asked, columns, view, grouping, isAway, refs }: {
  asked: DataTableAskedBlock<T>
  columns: TableColumnsBlock<T>
  view: ReturnType<typeof useTableViewBlock<T>>
  grouping: ReturnType<typeof useTableGroupsBlock<T>>
  /** Another look stands in place of the rows. */
  isAway: boolean
  refs: DataTableRefsBlock
}) {
  const { rowKey, childrenOf, rowFolds, rowStartsOpen, limit, compact } = asked
  const { isFlat, groups, startsOpen } = grouping
  const { sight, search, inOrder } = view
  const [showAll, setShowAll] = useState(false)
  // Only what the person has changed from how it starts: the rows may still be loading.
  const [flipped, setFlipped] = useState<ReadonlySet<string>>(new Set())
  const flip = useCallback((id: string) => setFlipped((before) => {
    const next = new Set(before)
    if (!next.delete(id)) next.add(id)
    return next
  }), [])
  // While something is searched for, what leads to a match stands open: the groups, and the rows over it. The person
  // may fold those for this one search; how they had folded them before comes back after it.
  const openedKeys = useMemo(() => new Set(sight ? Array.from(sight.opened, key => `row:${key}`) : []), [sight])
  const foldId = (id: string) => (search !== null && (id.startsWith('group:') || openedKeys.has(id)) ? `${search}${id}` : id)
  const foldIdOf = useRef(foldId)
  foldIdOf.current = foldId
  const foldRow = useCallback((key: string) => flip(foldIdOf.current(`row:${key}`)), [flip])

  /** `whole`: with nothing folded away, for a file. */
  const linesOf = (whole: boolean) => tableLinesBlock({
    rows: grouping.rows,
    rowKey,
    childrenOf: isFlat ? undefined : childrenOf && ((row, open) => {
      const all = childrenOf(row, open)
      const some = sight ? all.filter(child => sight.inSight.has(rowKey(child))) : all
      return some.length > 1 ? inOrder(some) : some
    }),
    rowFolds: isFlat ? undefined : rowFolds,
    rowStartsOpen: whole ? () => true : sight ? row => sight.opened.has(rowKey(row)) || (rowStartsOpen?.(row) ?? false) : rowStartsOpen,
    isFlipped: id => !whole && flipped.has(foldId(id)),
    groups,
    groupOf: grouping.groupOf,
    groupsFollowRows: grouping.followsRows,
    foldGroups: grouping.folds,
    groupStartsOpen: whole || search !== null ? undefined : startsOpen,
  })
  // `foldId` hangs on the search and what it opened.
  const lines = useMemo(() => linesOf(false), [grouping.rows, grouping.groupOf, grouping.followsRows, grouping.folds, isFlat, inOrder, sight, search, openedKeys, flipped, rowKey, childrenOf, rowFolds, rowStartsOpen, groups, startsOpen]) // eslint-disable-line react-hooks/exhaustive-deps

  const isOver = limit !== undefined && lines.rowCount > limit
  const count = isOver && !showAll ? lines.countFor(limit) : lines.count
  const windowed = useWindowedRowsBlock({
    body: refs.body,
    clip: asked.maxHeight ? refs.box : undefined,
    count,
    enabled: !asked.inText && count > WINDOWED_FROM_LINES && !asked.scrollsInParent,
    isHeld: isAway,
    estimate: columns.isCards ? 66 : compact ? 28 : asked.dense ? 33 : 40,
  })
  return {
    lines,
    allLines: () => linesOf(true),
    /** How many lines there are to scroll through. */
    count,
    windowed,
    flipped,
    foldRow,
    foldGroup: (id: string) => flip(foldId(`group:${id}`)),
    foldGroups: (isOpen: boolean) => setFlipped((before) => {
      const next = new Set(before)
      for (const { id } of groups ?? []) {
        const key = foldId(`group:${id}`)
        if (isOpen === (search !== null || (startsOpen?.(id) ?? true))) next.delete(key)
        else next.add(key)
      }
      return next
    }),
    /** The "Show 12 more" line under a table with a `limit`. */
    more: isOver ? { isOpen: showAll, count: lines.rowCount - limit!, onPress: () => setShowAll(value => !value) } : null,
  }
}

export type TableShownLinesBlock<T> = ReturnType<typeof useTableLinesBlock<T>>
