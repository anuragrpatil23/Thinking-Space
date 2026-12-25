import { useCallback, useState } from 'react'
import { STORAGE_KEYS, getJsonStorageItem, setJsonStorageItem } from '@/services/lego_blocks/units/storageKeyBlock'
import { readTableLayoutBlock, tableLayoutIdBlock, type TableLayoutBlock } from '@/services/lego_blocks/units/tableLayoutBlock'

/** The tables remembered; past this many, the ones set out longest ago are let go, but never one with views the person named. */
const KEPT = 200

type Kept = Record<string, unknown>

/** Where the person is: the tab, without what is open in it. */
function placeNow(): string {
  if (typeof window === 'undefined') return ''
  const path = window.location.hash.startsWith('#/') ? window.location.hash.slice(1) : window.location.pathname
  return path.split('?')[0]
}

/**
 * How the person has set out one table, remembered on this device (as a side
 * pane's width is). A table is known by its `layoutId`, else by the tab it is
 * in and its columns.
 */
export function useTableLayoutBlock(layoutId: string | false | undefined, columnKeys: readonly string[]) {
  const id = layoutId === false ? null : layoutId ?? tableLayoutIdBlock(placeNow(), columnKeys)
  const [state, setState] = useState(() => ({ id, layout: readKept(id) }))
  // The columns came later (they hang on the rows): what is kept for them is read now.
  if (state.id !== id && columnKeys.join() !== '') setState({ id, layout: readKept(id) })
  const layout = state.id === id ? state.layout : readKept(id)
  const change = useCallback((patch: Partial<TableLayoutBlock>) => {
    setState((before) => {
      const next = { ...before.layout, ...patch }
      if (before.id !== null) {
        const { [before.id]: _, ...others } = getJsonStorageItem<Kept>(STORAGE_KEYS.tableLayouts, {})
        const all = Object.entries(others)
        const rest = all.filter(([, one], at) => at > all.length - KEPT || readTableLayoutBlock(one).kept)
        setJsonStorageItem(STORAGE_KEYS.tableLayouts, Object.fromEntries([...rest, [before.id, next]]))
      }
      return { ...before, layout: next }
    })
  }, [])
  return { id, layout, change }
}

function readKept(id: string | null): TableLayoutBlock {
  return id === null ? {} : readTableLayoutBlock(getJsonStorageItem<Kept>(STORAGE_KEYS.tableLayouts, {})[id])
}
