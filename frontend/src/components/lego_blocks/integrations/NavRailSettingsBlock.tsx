import { useEffect, useState } from 'react'
import { ChevronDown, ChevronUp, GripVertical } from 'lucide-react'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { setNavRailLabelsShownBlock } from '@/services/lego_blocks/units/navRailLabelsSettingBlock'
import { useNavRailLabelsShownBlock } from '@/components/lego_blocks/hooks/shared/useNavRailLabelsShownBlock'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { usePrimaryNavItemsBlock } from '@/components/lego_blocks/hooks/shared/usePersonalTabNamesBlock'
import { TOOLS_NAV_ITEM, VAULT_GRAPH_NAV_ITEM, type NavItem } from '@/components/lego_blocks/units/appShellPartsBlock'
import { showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { cn } from '@/lib/utils'
import {
  applyNavRailPrefsBlock,
  getNavRailPrefsBlock,
  moveNavRailItemBlock,
  NAV_RAIL_PREFS_EVENT,
  reorderNavRailItemBlock,
  resetNavRailPrefsBlock,
  setNavRailHomePositionBlock,
  setNavRailItemHiddenBlock,
  setNavRailPrefsBlock,
  type NavRailPrefsBlock,
} from '@/services/lego_blocks/units/navRailPrefsBlock'

// Per-profile side rail: which pages are on it, and in what order. A page switched off
// stays routable and in search — this only shapes the rail.

// Every page on the rail, the person's own tabs among them. Home, Settings and the profile are the
// app's fixed anchors.
const itemOf = (item: NavItem) => ({ id: item.to, label: item.label })
const TOOLS_ITEMS = [TOOLS_NAV_ITEM, VAULT_GRAPH_NAV_ITEM].map(itemOf)

export function NavRailSettingsBlock() {
  const manageable = { primary: usePrimaryNavItemsBlock().map(itemOf), tools: TOOLS_ITEMS }
  const labelsShown = useNavRailLabelsShownBlock()
  const [prefs, setPrefs] = useState<NavRailPrefsBlock>(() => getNavRailPrefsBlock())
  const [dragged, setDragged] = useState<string | null>(null)

  useEffect(() => {
    const listener = () => setPrefs(getNavRailPrefsBlock())
    window.addEventListener(NAV_RAIL_PREFS_EVENT, listener)
    return () => window.removeEventListener(NAV_RAIL_PREFS_EVENT, listener)
  }, [])

  const renderGroup = (group: 'primary' | 'tools', heading: string, footnote?: string) => {
    const groupItems = manageable[group]
    // Hidden ones are listed too, where they would come back.
    const order = applyNavRailPrefsBlock(
      groupItems.map((item) => ({ to: item.id })),
      { order: prefs.order, hidden: [], homePosition: prefs.homePosition },
    ).map((entry) => entry.to)
    return (
      <SettingsGroupBlock heading={heading} footnote={footnote}>
        {order.map((id, index) => {
          const item = groupItems.find((entry) => entry.id === id)
          if (!item) return null
          const shown = !prefs.hidden.includes(id)
          return (
            <div
              key={id}
              draggable
              onDragStart={(event) => { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', id); setDragged(id) }}
              onDragEnd={() => setDragged(null)}
              // The row under the pointer gives way as you drag, so the list always shows where it will land.
              onDragOver={(event) => { if (dragged && order.includes(dragged)) { event.preventDefault(); reorderNavRailItemBlock(order, dragged, id) } }}
              onDrop={(event) => event.preventDefault()}
              className={cn(dragged === id && 'bg-muted/60')}
            >
              <SettingsRowBlock
                className="py-2"
                label={<span className={cn('block truncate', !shown && 'text-muted-foreground')}>{item.label}</span>}
                control={(
                  <>
                    <Switch checked={shown} onCheckedChange={(next) => setNavRailItemHiddenBlock(id, !next)} aria-label={`Show ${item.label} on the rail`} />
                    <button
                      type="button"
                      aria-label={`Move ${item.label}: up and down arrow keys`}
                      title="Drag to move"
                      onKeyDown={(event) => {
                        const direction = event.key === 'ArrowUp' ? 'up' : event.key === 'ArrowDown' ? 'down' : null
                        if (!direction) return
                        event.preventDefault()
                        moveNavRailItemBlock(order, id, direction)
                      }}
                      className="rounded-sm p-1 text-muted-foreground/60 [@media(pointer:coarse)]:hidden"
                    >
                      <GripVertical className="h-4 w-4" aria-hidden />
                    </button>
                    {/* A finger has no hover and may not drag: it gets two buttons instead of the grip. */}
                    <span className="hidden [@media(pointer:coarse)]:flex">
                      <Button type="button" variant="ghost" size="sm" disabled={index === 0} aria-label={`Move ${item.label} up`} onClick={() => moveNavRailItemBlock(order, id, 'up')}><ChevronUp className="h-4 w-4" /></Button>
                      <Button type="button" variant="ghost" size="sm" disabled={index === order.length - 1} aria-label={`Move ${item.label} down`} onClick={() => moveNavRailItemBlock(order, id, 'down')}><ChevronDown className="h-4 w-4" /></Button>
                    </span>
                  </>
                )}
              />
            </div>
          )
        })}
      </SettingsGroupBlock>
    )
  }

  const reset = () => {
    const before = prefs
    resetNavRailPrefsBlock()
    showTabNoticeBlock({ text: 'Side rail put back as it came.', action: { label: 'Undo', run: () => setNavRailPrefsBlock(before) } })
  }

  return (
    <>
      <SettingsGroupBlock>
        <SettingsRowBlock
          as="label"
          label="Show names under the icons"
          control={<Switch checked={labelsShown} onCheckedChange={setNavRailLabelsShownBlock} aria-label="Show names under the icons" />}
        />
        <SettingsRowBlock
          label="Home sits at the"
          control={(
            <WorkspaceSegmentedBlock
              ariaLabel="Home sits at the"
              size="md"
              equalWidths
              options={[{ value: 'top', label: 'Top' }, { value: 'bottom', label: 'Bottom' }]}
              value={prefs.homePosition === 'bottom' ? 'bottom' : 'top'}
              onChange={setNavRailHomePositionBlock}
            />
          )}
        />
      </SettingsGroupBlock>

      {renderGroup('primary', 'What is on it')}
      {renderGroup('tools', 'Tools', 'A page you switch off still opens from search.')}

      <SettingsGroupBlock>
        <SettingsRowBlock label="Put it back as it came" inline control={<Button type="button" variant="outline" size="sm" onClick={reset}>Reset</Button>} />
      </SettingsGroupBlock>
    </>
  )
}
