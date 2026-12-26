import { forwardRef, memo, useEffect, useImperativeHandle, useMemo, useRef, type CSSProperties, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import { Link, useLocation, type LinkProps } from 'react-router-dom'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/lego_blocks/units/ui/tooltip'
import { isNavItemActiveBlock } from '@/services/lego_blocks/units/navItemActiveBlock'
import ContextMenuBlock from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import UpdateReadyRailBlock from '@/components/lego_blocks/integrations/UpdateReadyRailBlock'
import { ProfileSwitcherBlock } from '@/components/lego_blocks/integrations/ProfileSwitcherBlock'
import { hideNavRailItemBlock, reorderNavRailItemBlock, type NavRailPrefsBlock } from '@/services/lego_blocks/units/navRailPrefsBlock'
import { askForTypingBlock } from '@/services/lego_blocks/units/newNoteRequestBlock'
import { REFRESH_ALL_EVENT_BLOCK } from '@/services/lego_blocks/units/refreshAllEventBlock'
import { type NavItem, RAIL_ICON_CLASS, railLabelOfBlock } from '@/components/lego_blocks/units/appShellPartsBlock'
import { AppBrandGlyph } from '@/components/lego_blocks/units/appShellNavIconsBlock'
import { useNavRailLabelsShownBlock } from '@/components/lego_blocks/hooks/shared/useNavRailLabelsShownBlock'
import { RailLabelBlock, railItemShapeBlock } from '@/components/lego_blocks/units/RailLabelBlock'

/**
 * A rail item's link. It reads the address itself, so a switch of place draws the links alone, not
 * the rail with a tooltip around each of them (switching-places.md, "Why nothing hidden redraws").
 */
const RailLinkBlock = forwardRef<HTMLAnchorElement, LinkProps & { item: Pick<NavItem, 'to' | 'label' | 'activePaths'>; isPlain?: boolean }>(
  function RailLinkBlock({ item, isPlain = false, className, ...props }, ref) {
    const active = isNavItemActiveBlock(useLocation().pathname, item)
    const link = useRef<HTMLAnchorElement | null>(null)
    useImperativeHandle(ref, () => link.current as HTMLAnchorElement)
    // With more places than the rail has room for, the open one is brought into sight: its white tile, cut off, looked like an empty shape
    useEffect(() => { if (active) link.current?.scrollIntoView?.({ block: 'nearest' }) }, [active])
    const look = active ? 'ltm-tile bg-tile text-foreground shadow-picked-row' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
    return <Link ref={link} {...props} aria-label={item.label} aria-current={active ? 'page' : undefined} className={isPlain ? className : `${className} ${look}`} />
  },
)

/** Holding an item to edit the rail, and dragging it: the same functions for as long as the rail is there. */
interface RailHandlingBlock {
  startRailLongPress: () => void
  cancelRailLongPress: () => void
  clearRailDraggedId: () => void
  railDraggedIdRef: MutableRefObject<string | null>
  setRailMenu: Dispatch<SetStateAction<{ x: number; y: number } | null>>
}

const RailItemBlock = memo(function RailItemBlock({ item, to = item.to, group, tip, handling, railEditMode, labelsShown }: {
  item: NavItem
  /** Where it leads, when that is not its own address (a tab that stays loaded opens where it was left). */
  to?: string
  /** The items it can be dragged among. Without them it stays put and cannot be hidden (Settings). */
  group?: NavItem[]
  tip: string
  handling: RailHandlingBlock
  railEditMode: boolean
  labelsShown: boolean
}) {
  const Icon = item.icon
  const { railDraggedIdRef, setRailMenu } = handling
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <RailLinkBlock
          item={item}
          to={to}
          {...(group && {
            draggable: railEditMode,
            onPointerDown: handling.startRailLongPress,
            onPointerUp: handling.cancelRailLongPress,
            onPointerLeave: handling.cancelRailLongPress,
            onClick: (event: React.MouseEvent) => {
              if (railEditMode) event.preventDefault()
              else if (item.to === '/new-thought') askForTypingBlock()
            },
            onDragStart: () => { railDraggedIdRef.current = item.to },
            onDragEnd: handling.clearRailDraggedId,
            onDragOver: (event: React.DragEvent) => { if (railEditMode) event.preventDefault() },
            onDrop: (event: React.DragEvent) => {
              event.preventDefault()
              const dragged = railDraggedIdRef.current
              if (dragged && dragged !== '/') reorderNavRailItemBlock(group.map(entry => entry.to), dragged, item.to)
            },
          })}
          onContextMenu={item.refreshes ? (event) => { event.preventDefault(); setRailMenu({ x: event.clientX, y: event.clientY }) } : undefined}
          className={`ltm-motion-fast ltm-touch-row ltm-rail-item ${group ? 'ltm-rail-manageable relative ' : ''}flex items-center justify-center rounded-lg transition-colors ${railItemShapeBlock(labelsShown)}`}
        >
          <span className="relative inline-flex">
            <Icon className={item.railIconClassName ?? RAIL_ICON_CLASS} />
            {group && railEditMode && (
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
        </RailLinkBlock>
      </TooltipTrigger>
      <TooltipContent side="right">{group && railEditMode ? 'Drag to reorder · × to hide · click away to finish' : tip}</TooltipContent>
    </Tooltip>
  )
})

const HOME_ITEM = { to: '/', label: 'Home', activePaths: ['/home-canvas'] }

/** Home, at the top of the rail or in the bottom corner (navRailPrefs.homePosition); dragged between the two while editing. */
const HomeRailItemBlock = memo(function HomeRailItemBlock({ tip, handling, railEditMode, labelsShown }: {
  tip: string
  handling: RailHandlingBlock
  railEditMode: boolean
  labelsShown: boolean
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <RailLinkBlock
          item={HOME_ITEM}
          isPlain
          to="/"
          style={labelsShown ? ({ '--ltm-home-ring-top': 'calc(0.375rem + 14px)' } as CSSProperties) : undefined}
          draggable={railEditMode}
          onPointerDown={handling.startRailLongPress}
          onPointerUp={handling.cancelRailLongPress}
          onPointerLeave={handling.cancelRailLongPress}
          onClick={(event) => { if (railEditMode) event.preventDefault() }}
          onDragStart={() => { handling.railDraggedIdRef.current = '/' }}
          onDragEnd={handling.clearRailDraggedId}
          className={`ltm-shell-logo ltm-motion-fast ltm-rail-item ltm-rail-manageable inline-flex w-full items-center justify-center rounded-lg transition-colors ${labelsShown ? 'flex-col gap-0.5 py-1.5' : 'h-10 [@media(pointer:coarse)]:h-11'}`}
        >
          <span className="inline-flex h-7 w-7 items-center justify-center overflow-hidden rounded-full">
            <AppBrandGlyph className="h-full w-full" />
          </span>
          {labelsShown && <RailLabelBlock text="Home" />}
        </RailLinkBlock>
      </TooltipTrigger>
      <TooltipContent side="right">{railEditMode ? 'Drag to the top or bottom · click away to finish' : tip}</TooltipContent>
    </Tooltip>
  )
})

/**
 * The side rail on wide screens (tabs, Home, edit mode, settings). Memoised, and it does not read
 * the address: App.tsx draws several times on a switch of place, and the rail has nothing new to show.
 */
export default memo(function AppDesktopRailBlock({
  allowHomeRailDrop,
  cancelRailLongPress,
  clearRailDraggedId,
  compactNav,
  dropHomeRailAt,
  navRailPrefs,
  primaryNavItems,
  railDraggedIdRef,
  railEditMode,
  railMenu,
  resolveWorkspaceNavigationRoute,
  setRailEditMode,
  setRailMenu,
  shortcutHint,
  startRailLongPress,
  suppressRailExitClickRef,
  lowerNavItems,
  utilityNavItems,
}: {
  allowHomeRailDrop: (event: React.DragEvent) => void
  cancelRailLongPress: () => void
  clearRailDraggedId: () => void
  compactNav: boolean
  dropHomeRailAt: (position: "top" | "bottom") => (event: React.DragEvent) => void
  navRailPrefs: NavRailPrefsBlock
  primaryNavItems: NavItem[]
  railDraggedIdRef: MutableRefObject<string | null>
  railEditMode: boolean
  railMenu: { x: number; y: number; } | null
  resolveWorkspaceNavigationRoute: (route: string) => string
  setRailEditMode: Dispatch<SetStateAction<boolean>>
  setRailMenu: Dispatch<SetStateAction<{ x: number; y: number; } | null>>
  shortcutHint: (digit: number) => string
  startRailLongPress: () => void
  suppressRailExitClickRef: MutableRefObject<boolean>
  lowerNavItems: NavItem[]
  utilityNavItems: NavItem[]
}) {
  const labelsShown = useNavRailLabelsShownBlock()
  const handling = useMemo(
    () => ({ startRailLongPress, cancelRailLongPress, clearRailDraggedId, railDraggedIdRef, setRailMenu }),
    [startRailLongPress, cancelRailLongPress, clearRailDraggedId, railDraggedIdRef, setRailMenu],
  )
  const shared = { handling, railEditMode, labelsShown }
  const home = <HomeRailItemBlock tip={`Home${shortcutHint(0)}`} {...shared} />
  return (
    <>
    {!compactNav && (
      <nav
        aria-label="Places"
        className={`ltm-shell-sidebar ltm-window-part ltm-shell-nav-surface ltm-sidebar-collapsed hidden w-16 shrink-0 lg:block ${railEditMode ? 'ltm-rail-edit-mode' : ''}`}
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
            {navRailPrefs.homePosition !== 'bottom' && home}
            {primaryNavItems.map((item, index) => (
              <RailItemBlock key={item.to} item={item} to={resolveWorkspaceNavigationRoute(item.to)} group={primaryNavItems} tip={`${item.label}${shortcutHint(index + 1)}`} {...shared} />
            ))}
          </div>

          <div className="ltm-sidebar-nav-group space-y-1">
            {lowerNavItems.map((item, index) => (
              <RailItemBlock key={item.to} item={item} group={lowerNavItems} tip={`${item.label}${shortcutHint(primaryNavItems.length + 1 + index)}`} {...shared} />
            ))}
          </div>
        </div>

        <div
          className="ltm-sidebar-actions"
          onDragOver={allowHomeRailDrop}
          onDrop={dropHomeRailAt('bottom')}
        >
          <div className="ltm-sidebar-actions-group space-y-1">
            <UpdateReadyRailBlock />
            {utilityNavItems.map(item => <RailItemBlock key={item.to} item={item} tip={item.label} {...shared} />)}
            <div className="mt-2">
              <ProfileSwitcherBlock />
            </div>
            {navRailPrefs.homePosition === 'bottom' && home}
            {railMenu && (
              <ContextMenuBlock
                position={railMenu}
                onClose={() => setRailMenu(null)}
                entries={[{ key: 'refresh', label: 'Refresh everything', onClick: () => { window.dispatchEvent(new CustomEvent(REFRESH_ALL_EVENT_BLOCK)) } }]}
              />
            )}
          </div>
        </div>
        </div>
        </TooltipProvider>
      </nav>
    )}
    </>
  )
})
