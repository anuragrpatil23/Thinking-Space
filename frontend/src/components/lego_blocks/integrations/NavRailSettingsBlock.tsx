import { useEffect, useState } from 'react'
import { ChevronDown, ChevronUp, Eye, EyeOff } from 'lucide-react'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { setNavRailLabelsShownBlock } from '@/services/lego_blocks/units/navRailLabelsSettingBlock'
import { useNavRailLabelsShownBlock } from '@/components/lego_blocks/hooks/shared/useNavRailLabelsShownBlock'
import {
  SETTINGS_PANE_WIDTH_BLOCK,
  SettingsGroupBlock,
  SettingsRowBlock,
  SettingsSectionHeaderBlock,
} from '@/components/lego_blocks/units/SettingsGroupBlock'
import { usePrimaryNavItemsBlock } from '@/components/lego_blocks/hooks/shared/usePersonalTabNamesBlock'
import { TOOLS_NAV_ITEM, VAULT_GRAPH_NAV_ITEM, type NavItem } from '@/components/lego_blocks/units/appShellPartsBlock'
import { cn } from '@/lib/utils'
import {
  applyNavRailPrefsBlock,
  getNavRailPrefsBlock,
  moveNavRailItemBlock,
  NAV_RAIL_PREFS_EVENT,
  resetNavRailPrefsBlock,
  setNavRailHomePositionBlock,
  setNavRailItemHiddenBlock,
  type NavRailPrefsBlock,
} from '@/services/lego_blocks/units/navRailPrefsBlock'

// Per-profile sidebar customization: reorder or hide the main rail icons.
// Hidden pages stay routable and in the ⌘K palette — this only shapes the rail.

// Every page on the rail, the person's own tabs among them. Home, Settings and the profile are the
// app's fixed anchors.
const itemOf = (item: NavItem) => ({ id: item.to, label: item.label })
const TOOLS_ITEMS = [TOOLS_NAV_ITEM, VAULT_GRAPH_NAV_ITEM].map(itemOf)

export function NavRailSettingsBlock() {
  const manageable = { primary: usePrimaryNavItemsBlock().map(itemOf), tools: TOOLS_ITEMS }
  const labelsShown = useNavRailLabelsShownBlock()
  const [prefs, setPrefs] = useState<NavRailPrefsBlock>(() => getNavRailPrefsBlock())

  useEffect(() => {
    const listener = () => setPrefs(getNavRailPrefsBlock())
    window.addEventListener(NAV_RAIL_PREFS_EVENT, listener)
    return () => window.removeEventListener(NAV_RAIL_PREFS_EVENT, listener)
  }, [])

  const renderGroup = (group: 'primary' | 'tools', heading: string) => {
    const groupItems = manageable[group]
    // Display order = prefs-ordered, but including hidden items so they can be
    // toggled back on from where they'd reappear.
    const orderedVisible = applyNavRailPrefsBlock(
      groupItems.map((item) => ({ to: item.id })),
      { order: prefs.order, hidden: [], homePosition: prefs.homePosition },
    ).map((entry) => entry.to)
    return (
      <SettingsGroupBlock heading={heading}>
        {orderedVisible.map((id, index) => {
          const item = groupItems.find((entry) => entry.id === id)
          if (!item) return null
          const hidden = prefs.hidden.includes(id)
          return (
            <SettingsRowBlock
              key={id}
              label={(
                <span className={cn('block truncate', hidden && 'text-muted-foreground line-through')}>
                  {item.label}
                </span>
              )}
              control={(
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={index === 0}
                    aria-label={`Move ${item.label} up`}
                    onClick={() => moveNavRailItemBlock(orderedVisible, id, 'up')}
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={index === orderedVisible.length - 1}
                    aria-label={`Move ${item.label} down`}
                    onClick={() => moveNavRailItemBlock(orderedVisible, id, 'down')}
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={hidden ? `Show ${item.label}` : `Hide ${item.label}`}
                    onClick={() => setNavRailItemHiddenBlock(id, !hidden)}
                  >
                    {hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </Button>
                </>
              )}
            />
          )
        })}
      </SettingsGroupBlock>
    )
  }

  return (
    <>
      <SettingsSectionHeaderBlock
        title="Navigation"
        description={(
          <>
            Reorder or hide sidebar icons for this profile. Hidden pages stay reachable from quick
            search (⌘K) — this only shapes the rail. Shortcuts ⌘1…⌘{'n'} follow the visible order.
          </>
        )}
      />

      <SettingsGroupBlock heading="Look">
        <SettingsRowBlock
          label="Show names under the icons"
          description="Writes each page's name under its icon in the side rail."
          control={<Switch checked={labelsShown} onCheckedChange={setNavRailLabelsShownBlock} aria-label="Show names under the icons" />}
        />
      </SettingsGroupBlock>

      <SettingsGroupBlock heading="Home glyph">
        <SettingsRowBlock
          label="Home position"
          control={(
            <WorkspaceSegmentedBlock
              ariaLabel="Home position"
              options={[{ value: 'top', label: 'Top' }, { value: 'bottom', label: 'Bottom' }]}
              value={prefs.homePosition === 'bottom' ? 'bottom' : 'top'}
              onChange={setNavRailHomePositionBlock}
            />
          )}
        />
      </SettingsGroupBlock>

      {renderGroup('primary', 'Main rail')}
      {renderGroup('tools', 'Tools group')}

      <div className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'flex flex-wrap gap-2')}>
        <Button type="button" variant="outline" size="sm" onClick={resetNavRailPrefsBlock}>
          Reset to Default
        </Button>
      </div>
    </>
  )
}
