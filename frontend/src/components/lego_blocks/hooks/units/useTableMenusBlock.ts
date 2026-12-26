import { useCallback, useMemo, useState } from 'react'
import { learnMadeOfBlock } from '@/components/lego_blocks/units/tableMadeOfBlock'
import type { MadeOfBlock } from '@/services/lego_blocks/units/madeOfBlock'

export type TableMenuKindBlock = 'heading' | 'columns' | 'filter' | 'group' | 'name'

/** Which of the shared table's menus is open, and where: one at a time, and beside them the menu of a cell. */
export function useTableMenusBlock() {
  const [open, setOpen] = useState<{ kind: TableMenuKindBlock; key: string; anchor: Element } | null>(null)
  const [cell, setCell] = useState<{ x: number; y: number; line: number; column: number; on: Element; /** Its cell was selected by the right-click alone. */ isNew?: boolean } | null>(null)
  const [card, setCard] = useState<{ of: MadeOfBlock; anchor: Element } | null>(null)
  return {
    open,
    /** The column whose own menu, or page of the Filter menu, is open. */
    openKey: open?.kind === 'heading' || open?.kind === 'filter' ? open.key : null,
    show: (kind: TableMenuKindBlock, anchor: Element, key = '') => setOpen({ kind, key, anchor }),
    /** A button of the bar: it opens its menu, and closes whichever is open. */
    press: (kind: TableMenuKindBlock, anchor: Element) => setOpen(now => (now ? null : { kind, key: '', anchor })),
    pressHeading: (key: string, anchor: Element) => setOpen(now => (now?.kind === 'heading' && now.key === key ? null : { kind: 'heading', key, anchor })),
    close: useCallback(() => setOpen(null), []),
    /** Once something in it is picked: not when that was to ask for a name in its place. */
    closePicked: useCallback(() => setOpen(now => (now?.kind === 'name' ? now : null)), []),
    anchor: useMemo(() => ({ current: open?.anchor as HTMLElement | null }), [open?.anchor]),
    cell,
    showCell: setCell,
    closeCell: useCallback(() => setCell(null), []),
    /** What a figure is made of, in a card beside it. */
    card,
    showCard: useCallback((of: MadeOfBlock, anchor: Element) => { learnMadeOfBlock(); setCard({ of, anchor }) }, []),
    closeCard: useCallback(() => setCard(null), []),
  }
}

export type TableMenusBlock = ReturnType<typeof useTableMenusBlock>
