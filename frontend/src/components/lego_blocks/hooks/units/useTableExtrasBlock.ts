import { useState } from 'react'
import type { DataTableExtraBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'

/** What belongs to the shared table and opens over its rows: one at a time. */
export function useTableExtrasBlock<T>({ extras = [], enabled }: { extras?: Array<DataTableExtraBlock<T>>; enabled: boolean }) {
  const [openKey, setOpenKey] = useState<string | null>(null)
  /** How often each was cleared: it is made anew then, with nothing typed in it. */
  const [rounds, setRounds] = useState<Record<string, number>>({})
  const all = enabled ? extras : []
  return {
    all,
    openKey,
    toggle: (key: string) => setOpenKey(now => (now === key ? null : key)),
    /** Those there are now: the open one, and one closed with something asked, which has to stay as it was left. */
    made: all.filter(extra => extra.key === openKey || extra.asked).map(extra => ({ extra, round: `${extra.key}-${rounds[extra.key] ?? 0}` })),
    clear: (extra: DataTableExtraBlock<T>) => {
      extra.asked?.onClear()
      setRounds(now => ({ ...now, [extra.key]: (now[extra.key] ?? 0) + 1 }))
    },
  }
}
