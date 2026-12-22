import { type Dispatch, type SetStateAction } from 'react'
import { Link, type Location } from 'react-router-dom'
import { X } from 'lucide-react'
import { isNavItemActiveBlock } from '@/services/lego_blocks/units/navItemActiveBlock'
import { type NavItem, TOOLS_NAV_ITEM, VAULT_GRAPH_NAV_ITEM } from '@/components/lego_blocks/units/appShellPartsBlock'
import { AppBrandGlyph } from '@/components/lego_blocks/units/appShellNavIconsBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'

/** The navigation drawer on narrow screens (not iPhone, which has native tabs), moved out of App.tsx unchanged (2026-12-18). */
export default function AppMobileDrawerBlock({
  compactNav,
  drawerBottomInset,
  drawerOpen,
  handleDrawerTouchEnd,
  handleDrawerTouchMove,
  handleDrawerTouchStart,
  iPhoneMode,
  location,
  openCommandPalette,
  primaryNavItems,
  resolveWorkspaceNavigationRoute,
  setDrawerOpen,
  utilityNavItems,
}: {
  compactNav: boolean
  drawerBottomInset: number
  drawerOpen: boolean
  handleDrawerTouchEnd: () => void
  handleDrawerTouchMove: (event: React.TouchEvent<HTMLElement>) => void
  handleDrawerTouchStart: (event: React.TouchEvent<HTMLElement>) => void
  iPhoneMode: boolean
  location: Location
  openCommandPalette: () => void
  primaryNavItems: NavItem[]
  resolveWorkspaceNavigationRoute: (route: string) => string
  setDrawerOpen: Dispatch<SetStateAction<boolean>>
  utilityNavItems: NavItem[]
}) {
  return (
    <>
    {compactNav && drawerOpen && !iPhoneMode && (
      <>
        <div
          className="ltm-mobile-drawer-overlay ltm-shell-motion-overlay fixed inset-0 z-40 bg-background/65 backdrop-blur-sm"
          onClick={() => setDrawerOpen(false)}
        />
        <aside
          className="ltm-mobile-drawer ltm-shell-mobile-drawer ltm-shell-drawer-surface ltm-shell-motion-drawer fixed inset-y-0 left-0 z-50 flex flex-col"
          onTouchStart={handleDrawerTouchStart}
          onTouchMove={handleDrawerTouchMove}
          onTouchEnd={handleDrawerTouchEnd}
          onTouchCancel={handleDrawerTouchEnd}
        >
          <div className="ltm-mobile-drawer-header ltm-shell-segment-header flex h-14 items-center justify-between px-3">
            <Link
              to="/"
              onClick={() => setDrawerOpen(false)}
              className="inline-flex items-center gap-2 text-sm font-semibold tracking-tight"
            >
              <span className="inline-flex h-6 w-6 items-center justify-center overflow-hidden rounded-full">
                <AppBrandGlyph />
              </span>
              Home
            </Link>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="ltm-shell-action ltm-touch-target inline-flex h-8 w-8 items-center justify-center rounded-md"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div
            className="ltm-mobile-drawer-content flex min-h-0 flex-1 flex-col p-3"
            style={drawerBottomInset ? { paddingBottom: `${drawerBottomInset + 12}px` } : undefined}
          >
            <div className="ltm-nav-scroll -mx-1.5 -my-1 min-h-0 flex-1 overflow-y-auto px-1.5 py-1">
              <div className="space-y-1">
                <div className="px-2 pb-1 text-label font-medium text-muted-foreground">
                  Core
                </div>
                {primaryNavItems.map((item) => {
                  const Icon = item.icon
                  const active = isNavItemActiveBlock(location.pathname, item)
                  return (
                    <Link
                      key={item.to}
                      to={resolveWorkspaceNavigationRoute(item.to)}
                      onClick={() => setDrawerOpen(false)}
                      className={`ltm-motion-fast ltm-touch-row flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                        active ? 'ltm-tile bg-tile font-semibold text-foreground shadow-picked-row' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  )
                })}
              </div>

              <div className="mt-5 space-y-1 border-t border-border/60 pt-3">
                {(() => {
                  const Icon = TOOLS_NAV_ITEM.icon
                  const active = isNavItemActiveBlock(location.pathname, TOOLS_NAV_ITEM)
                  return (
                    <Link
                      to={TOOLS_NAV_ITEM.to}
                      onClick={() => setDrawerOpen(false)}
                      className={`ltm-motion-fast ltm-touch-row flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                        active ? 'ltm-tile bg-tile font-semibold text-foreground shadow-picked-row' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span className="truncate">{TOOLS_NAV_ITEM.label}</span>
                    </Link>
                  )
                })()}
                {(() => {
                  const Icon = VAULT_GRAPH_NAV_ITEM.icon
                  const active = isNavItemActiveBlock(location.pathname, VAULT_GRAPH_NAV_ITEM)
                  return (
                    <Link
                      to={VAULT_GRAPH_NAV_ITEM.to}
                      onClick={() => setDrawerOpen(false)}
                      className={`ltm-motion-fast ltm-touch-row flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                        active ? 'ltm-tile bg-tile font-semibold text-foreground shadow-picked-row' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span className="truncate">{VAULT_GRAPH_NAV_ITEM.label}</span>
                    </Link>
                  )
                })()}
              </div>

              <div className="mt-5 space-y-1">
                <div className="px-2 pb-1 text-label font-medium text-muted-foreground">
                  Workspace
                </div>
                {utilityNavItems.map((item) => {
                  const Icon = item.icon
                  const active = isNavItemActiveBlock(location.pathname, item)
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setDrawerOpen(false)}
                      className={`ltm-motion-fast ltm-touch-row flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                        active ? 'ltm-tile bg-tile font-semibold text-foreground shadow-picked-row' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  )
                })}
              </div>
            </div>

            <div className="ltm-shell-segment-footer mt-3 space-y-2 pt-3">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false)
                  openCommandPalette()
                }}
                className="ltm-shell-action ltm-motion-fast ltm-touch-row inline-flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
                aria-label="Open quick search"
              >
                <APP_ICONS.search className="h-4 w-4" />
                <span className="truncate">Search</span>
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="ltm-shell-action ltm-motion-fast ltm-touch-row inline-flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
                aria-label="Collapse drawer"
              >
                <X className="h-4 w-4" />
                <span className="truncate">Collapse drawer</span>
              </button>
            </div>
          </div>
        </aside>
      </>
    )}
    </>
  )
}
