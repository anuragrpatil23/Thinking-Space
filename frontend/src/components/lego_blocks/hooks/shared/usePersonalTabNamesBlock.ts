import { useMemo, useSyncExternalStore } from 'react'
import { PRIMARY_NAV_ITEMS, withPersonalTabNamesBlock, type NavItem } from '@/components/lego_blocks/units/appShellPartsBlock'
import { PERSONAL_TABS_BLOCK } from '@/components/lego_blocks/units/personalTabsBlock'
import type { PersonalTabManifestBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'
import { namedPersonalTabBlock, personalTabNamesBlock, subscribePersonalTabNamesBlock } from '@/services/lego_blocks/units/personalTabNamesBlock'

/** Every personal tab under the name and icon the person gave it; follows Settings at once. */
export function useNamedPersonalTabsBlock(): PersonalTabManifestBlock[] {
  const names = useSyncExternalStore(subscribePersonalTabNamesBlock, personalTabNamesBlock)
  return useMemo(() => PERSONAL_TABS_BLOCK.map(tab => namedPersonalTabBlock(tab, names[tab.id])), [names])
}

/** The rail's main pages, the personal tabs among them under the person's own names. */
export function usePrimaryNavItemsBlock(): NavItem[] {
  const tabs = useNamedPersonalTabsBlock()
  return useMemo(() => withPersonalTabNamesBlock(PRIMARY_NAV_ITEMS, tabs), [tabs])
}
