import { useEffect, useMemo, useRef, useState } from 'react'
import { PERSONAL_TABS_BLOCK } from '@/components/lego_blocks/units/personalTabsBlock'
import { indexTabFindBlock, type TabFindIndexBlock } from '@/services/lego_blocks/units/tabFindBlock'

/**
 * What the person's tabs offer to ⌘K (`find` in tab.tsx), of the tabs in `shown`. Nothing is fetched
 * while `asked` is 0; each new number reads it again, and what was read before stays until then.
 * A tab that is slow or fails holds up none of the others.
 */
export function useTabFindBlock(asked: number, shown: ReadonlySet<string>): TabFindIndexBlock[] {
  const [byTab, setByTab] = useState<ReadonlyMap<string, TabFindIndexBlock>>(new Map())
  const answered = useRef(0)

  useEffect(() => {
    if (asked === 0 || asked === answered.current) return
    answered.current = asked
    for (const { id, find } of PERSONAL_TABS_BLOCK) {
      if (!find || !shown.has(id)) continue
      void find()
        .then(({ default: read }) => read())
        .then((found) => {
          if (answered.current === asked) setByTab(now => new Map(now).set(id, indexTabFindBlock(id, found)))
        })
        .catch((cause: unknown) => console.warn(`[CommandPalette] The tab "${id}" could not say what it holds:`, cause))
    }
  }, [asked, shown])

  return useMemo(() => [...byTab.values()].filter(({ tabId }) => shown.has(tabId)), [byTab, shown])
}
