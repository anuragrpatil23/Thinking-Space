import { useMemo } from 'react'
import { CalendarClock } from 'lucide-react'
import type { CommandItem } from '@/components/orchestrators/CommandPaletteOrch'
import { usePrimaryNavItemsBlock } from '@/components/lego_blocks/hooks/shared/usePersonalTabNamesBlock'
import { VAULT_GRAPH_NAV_ITEM, railLabelOfBlock, type NavItem } from '@/components/lego_blocks/units/appShellPartsBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { isRouteHiddenBlock } from '@/services/lego_blocks/units/hiddenSurfacesBlock'
import { applyNavRailPrefsBlock, type NavRailPrefsBlock } from '@/services/lego_blocks/units/navRailPrefsBlock'

/** The app's places: which the rail shows, which ⌘K offers, and what each address is called. */
export function useAppPlacesBlock(navRailPrefs: NavRailPrefsBlock) {
  const allPrimaryNavItems = usePrimaryNavItemsBlock()
  const primaryNavItems = useMemo(() => applyNavRailPrefsBlock(allPrimaryNavItems, navRailPrefs), [allPrimaryNavItems, navRailPrefs])
  const lowerNavItems = useMemo(
    () => applyNavRailPrefsBlock([VAULT_GRAPH_NAV_ITEM], navRailPrefs),
    [navRailPrefs],
  )
  const utilityNavItems = useMemo<NavItem[]>(
    () => [{ to: '/settings', label: 'Settings', icon: APP_ICONS.settings }],
    [],
  )

  const baseCommandItems = useMemo<CommandItem[]>(() => ([
    { to: '/', label: 'Home', icon: APP_ICONS.home, group: 'Core', keywords: 'dashboard start' },
    // What the rail hides too: a page switched off there still opens from here.
    ...applyNavRailPrefsBlock([...allPrimaryNavItems, VAULT_GRAPH_NAV_ITEM], { ...navRailPrefs, hidden: [] }).map(item => ({
      to: item.to,
      label: item.label,
      icon: item.icon,
      group: 'Core' as const,
      activePaths: item.activePaths,
      keywords: (item.activePaths ?? []).join(' '),
    })),
    ...utilityNavItems.map(item => ({
      to: item.to,
      label: item.label,
      icon: item.icon,
      group: 'Workspace' as const,
      activePaths: item.activePaths,
    })),
    // Schedules is not on the rail; ⌘K is its door.
    { to: '/ai/schedules', label: 'Schedules', icon: CalendarClock, group: 'Workspace' as const, keywords: 'ai scheduled jobs automation' },
  ] satisfies CommandItem[]).filter(item => !isRouteHiddenBlock(item.to)), [allPrimaryNavItems, navRailPrefs, utilityNavItems])

  const routeLabelByPath = useMemo(() => {
    const entries = new Map<string, string>()
    entries.set('/', 'Home')
    entries.set('/home-canvas', 'Home')
    // Also what the rail hides and an item's other addresses: a page is named wherever it was opened from.
    for (const item of [...allPrimaryNavItems, VAULT_GRAPH_NAV_ITEM]) for (const path of [...(item.activePaths ?? []), item.to]) entries.set(path, item.label)
    entries.set('/feed', 'Feed')
    baseCommandItems.forEach((item) => {
      entries.set(item.to, item.label)
    })
    return entries
  }, [allPrimaryNavItems, baseCommandItems])

  // Each place by its rail name, the hidden ones too (a place the rail hides can still be open).
  const placeLabelByPath = useMemo(() => (() => {
    const items = [...allPrimaryNavItems, VAULT_GRAPH_NAV_ITEM]
    return new Map([...routeLabelByPath, ...items.flatMap(item => [...(item.activePaths ?? []), item.to].map(path => [path, railLabelOfBlock(item)] as const))])
  })(), [allPrimaryNavItems, routeLabelByPath])

  return { primaryNavItems, lowerNavItems, utilityNavItems, baseCommandItems, routeLabelByPath, placeLabelByPath }
}
