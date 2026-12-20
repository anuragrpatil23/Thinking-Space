import { type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import { Link, type Location } from 'react-router-dom'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/lego_blocks/units/ui/tooltip'
import { isNavItemActiveBlock } from '@/services/lego_blocks/units/navItemActiveBlock'
import { ProfileSwitcherBlock } from '@/components/lego_blocks/integrations/ProfileSwitcherBlock'
import { hideNavRailItemBlock, reorderNavRailItemBlock, type NavRailPrefsBlock } from '@/services/lego_blocks/units/navRailPrefsBlock'
import { REFRESH_ALL_EVENT_BLOCK } from '@/services/lego_blocks/units/refreshAllEventBlock'
import { type NavItem, RAIL_ICON_CLASS, railLabelOfBlock } from '@/components/lego_blocks/units/appShellPartsBlock'
import { useNavRailLabelsShownBlock } from '@/components/lego_blocks/hooks/shared/useNavRailLabelsShownBlock'
import { RailLabelBlock, railItemShapeBlock } from '@/components/lego_blocks/units/RailLabelBlock'

/** The side rail on wide screens (tabs, Home, edit mode, settings), moved out of App.tsx unchanged (2026-12-18). */
export default function AppDesktopRailBlock({
  allowHomeRailDrop,
  cancelRailLongPress,
  clearRailDraggedId,
  compactNav,
  dropHomeRailAt,
  location,
  navRailPrefs,
  primaryNavItems,
  railDraggedIdRef,
  railEditMode,
  railMenu,
  renderHomeRailItem,
  resolveWorkspaceNavigationRoute,
  setRailEditMode,
  setRailMenu,
  shortcutHint,
  startRailLongPress,
  suppressRailExitClickRef,
  toolsNavItems,
  utilityNavItems,
}: {
  allowHomeRailDrop: (event: React.DragEvent) => void
  cancelRailLongPress: () => void
  clearRailDraggedId: () => void
  compactNav: boolean
  dropHomeRailAt: (position: "top" | "bottom") => (event: React.DragEvent) => void
  location: Location
  navRailPrefs: NavRailPrefsBlock
  primaryNavItems: (NavItem | { label: string; icon: ({ className }: { className?: string; }) => JSX.Element; to: string; railIconClassName?: string; activePaths?: string[]; })[]
  railDraggedIdRef: MutableRefObject<string | null>
  railEditMode: boolean
  railMenu: { x: number; y: number; } | null
  renderHomeRailItem: () => JSX.Element
  resolveWorkspaceNavigationRoute: (route: string) => string
  setRailEditMode: Dispatch<SetStateAction<boolean>>
  setRailMenu: Dispatch<SetStateAction<{ x: number; y: number; } | null>>
  shortcutHint: (digit: number) => string
  startRailLongPress: () => void
  suppressRailExitClickRef: MutableRefObject<boolean>
  toolsNavItems: NavItem[]
  utilityNavItems: NavItem[]
}) {
  const labelsShown = useNavRailLabelsShownBlock()
  return (
    <>
    {!compactNav && (
      <aside
        className={`ltm-shell-sidebar ltm-shell-nav-surface ltm-sidebar-collapsed hidden w-16 shrink-0 lg:block ${railEditMode ? 'ltm-rail-edit-mode' : ''}`}
        data-ltm-nav-region="rail"
        onClick={() => {
          // Click anywhere in the rail finishes edit mode — except the
          // × hide buttons (they stopPropagation) and the press that
          // just entered it (suppressed above).
          if (!railEditMode) return
          if (suppressRailExitClickRef.current) { suppressRailExitClickRef.current = false; return }
          setRailEditMode(false)
        }}
      >
        <TooltipProvider delayDuration={0}>
        <div className="flex h-full flex-col px-2 py-3">
        <div
          className="ltm-nav-scroll ltm-sidebar-nav-scroll -mx-1.5 -my-1 min-h-0 flex-1 overflow-y-auto px-1.5 py-1"
          onDragOver={allowHomeRailDrop}
          onDrop={dropHomeRailAt('top')}
        >
          <div className="ltm-sidebar-nav-group space-y-1">
            {navRailPrefs.homePosition !== 'bottom' && renderHomeRailItem()}
            {primaryNavItems.map((item, index) => {
              const Icon = item.icon
              const active = isNavItemActiveBlock(location.pathname, item)
              return (
                <Tooltip key={item.to}>
                  <TooltipTrigger asChild>
                    <Link
                      to={resolveWorkspaceNavigationRoute(item.to)}
                      draggable={railEditMode}
                      onPointerDown={startRailLongPress}
                      onPointerUp={cancelRailLongPress}
                      onPointerLeave={cancelRailLongPress}
                      onClick={(event) => { if (railEditMode) event.preventDefault() }}
                      onContextMenu={item.to === '/webull' ? (event) => { event.preventDefault(); setRailMenu({ x: event.clientX, y: event.clientY }) } : undefined}
                      onDragStart={() => { railDraggedIdRef.current = item.to }}
                      onDragEnd={clearRailDraggedId}
                      onDragOver={(event) => { if (railEditMode) event.preventDefault() }}
                      onDrop={(event) => {
                        event.preventDefault()
                        const dragged = railDraggedIdRef.current
                        if (dragged && dragged !== '/') reorderNavRailItemBlock(primaryNavItems.map(entry => entry.to), dragged, item.to)
                      }}
                      className={`ltm-motion-fast ltm-touch-row ltm-rail-item ltm-rail-manageable relative flex items-center justify-center rounded-lg transition-colors ${railItemShapeBlock(labelsShown)} ${
                        active ? 'ltm-tile bg-tile text-foreground shadow-picked-row' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                      }`}
                    >
                      <span className="relative inline-flex">
                        <Icon className={item.railIconClassName ?? RAIL_ICON_CLASS} />
                        {railEditMode && (
                          <button
                            type="button"
                            aria-label={`Hide ${item.label} from this profile`}
                            onClick={(event) => {
                              event.preventDefault()
                              event.stopPropagation()
                              hideNavRailItemBlock(item.to)
                            }}
                            className="absolute -right-2.5 -top-2.5 z-10 flex h-[17px] w-[17px] items-center justify-center rounded-full bg-ink/80 text-caption font-bold leading-none text-white shadow-md ring-2 ring-[hsl(var(--background))]"
                          >
                            ×
                          </button>
                        )}
                      </span>
                      {labelsShown && <RailLabelBlock text={railLabelOfBlock(item)} />}
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent side="right">{railEditMode ? 'Drag to reorder · × to hide · click away to finish' : `${item.label}${shortcutHint(index + 1)}`}</TooltipContent>
                </Tooltip>
              )
            })}
          </div>

          <div className="ltm-sidebar-nav-group space-y-1">
            {toolsNavItems.map((item, index) => {
              const Icon = item.icon
              const active = isNavItemActiveBlock(location.pathname, item)
              return (
                <Tooltip key={item.to}>
                  <TooltipTrigger asChild>
                    <Link
                      to={item.to}
                      draggable={railEditMode}
                      onPointerDown={startRailLongPress}
                      onPointerUp={cancelRailLongPress}
                      onPointerLeave={cancelRailLongPress}
                      onClick={(event) => { if (railEditMode) event.preventDefault() }}
                      onDragStart={() => { railDraggedIdRef.current = item.to }}
                      onDragEnd={clearRailDraggedId}
                      onDragOver={(event) => { if (railEditMode) event.preventDefault() }}
                      onDrop={(event) => {
                        event.preventDefault()
                        const dragged = railDraggedIdRef.current
                        if (dragged && dragged !== '/') reorderNavRailItemBlock(toolsNavItems.map(entry => entry.to), dragged, item.to)
                      }}
                      className={`ltm-motion-fast ltm-touch-row ltm-rail-item ltm-rail-manageable relative flex items-center justify-center rounded-lg transition-colors ${railItemShapeBlock(labelsShown)} ${
                        active ? 'ltm-tile bg-tile text-foreground shadow-picked-row' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                      }`}
                    >
                      <span className="relative inline-flex">
                        <Icon className="h-[18px] w-[18px]" />
                        {railEditMode && (
                          <button
                            type="button"
                            aria-label={`Hide ${item.label} from this profile`}
                            onClick={(event) => {
                              event.preventDefault()
                              event.stopPropagation()
                              hideNavRailItemBlock(item.to)
                            }}
                            className="absolute -right-2.5 -top-2.5 z-10 flex h-[17px] w-[17px] items-center justify-center rounded-full bg-ink/80 text-caption font-bold leading-none text-white shadow-md ring-2 ring-[hsl(var(--background))]"
                          >
                            ×
                          </button>
                        )}
                      </span>
                      {labelsShown && <RailLabelBlock text={railLabelOfBlock(item)} />}
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent side="right">{railEditMode ? 'Drag to reorder · × to hide · click away to finish' : `${item.label}${shortcutHint(primaryNavItems.length + 1 + index)}`}</TooltipContent>
                </Tooltip>
              )
            })}
          </div>
        </div>

        <div
          className="ltm-sidebar-actions"
          onDragOver={allowHomeRailDrop}
          onDrop={dropHomeRailAt('bottom')}
        >
          <div className="ltm-sidebar-actions-group space-y-1">
            {utilityNavItems.map((item) => {
              const Icon = item.icon
              const active = isNavItemActiveBlock(location.pathname, item)
              return (
                <Tooltip key={item.to}>
                  <TooltipTrigger asChild>
                    <Link
                      to={item.to}
                      className={`ltm-motion-fast ltm-touch-row ltm-rail-item flex items-center justify-center rounded-lg transition-colors ${railItemShapeBlock(labelsShown)} ${
                        active ? 'ltm-tile bg-tile text-foreground shadow-picked-row' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                      }`}
                    >
                      <Icon className={item.railIconClassName ?? RAIL_ICON_CLASS} />
                      {labelsShown && <RailLabelBlock text={railLabelOfBlock(item)} />}
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent side="right">{item.label}</TooltipContent>
                </Tooltip>
              )
            })}
            <div className="mt-2">
              <ProfileSwitcherBlock />
            </div>
            {navRailPrefs.homePosition === 'bottom' && renderHomeRailItem()}
            {railMenu && (
              <div
                role="menu"
                style={{ left: railMenu.x, top: railMenu.y }}
                className="ltm-popover fixed z-50 min-w-[180px] rounded-md p-1 text-sm text-foreground"
                onPointerDown={(event) => event.stopPropagation()}
              >
                <button
                  type="button"
                  role="menuitem"
                  className="w-full rounded px-2 py-1.5 text-left hover:bg-accent"
                  onClick={() => { window.dispatchEvent(new CustomEvent(REFRESH_ALL_EVENT_BLOCK)); setRailMenu(null) }}
                >
                  Refresh everything
                </button>
              </div>
            )}
          </div>
        </div>
        </div>
        </TooltipProvider>
      </aside>
    )}
    </>
  )
}
