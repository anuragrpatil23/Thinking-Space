// The app shell's fixed data, moved out of App.tsx unchanged (2026-12-18): the rail's list of
// tabs, and the small formatters the shell's panels use. Its icons come from the icon store (appIconsBlock.ts).
import { createElement } from 'react'
import { FlaskConical } from 'lucide-react'
import { TextNavIcon, type NavIcon } from '@/components/lego_blocks/units/appShellNavIconsBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { personalTabRouteBlock, type PersonalTabManifestBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'
import { PERSONAL_TABS_BLOCK } from '@/components/lego_blocks/units/personalTabsBlock'
import { PrivateSiResearchBlock } from '@/components/lego_blocks/units/privateFolderBlock'
import { OWNER_ONLY_ROUTES_BLOCK, isRouteHiddenBlock } from '@/services/lego_blocks/units/hiddenSurfacesBlock'
import type { RuntimeErrorReportBlock } from '@/services/lego_blocks/units/runtimeErrorBlock'
import type { ExplorerFolderColorPreferenceBlock } from '@/services/lego_blocks/units/vaultUiPreferencesBlock'
import type { SidebarChromeBlock } from '@/services/lego_blocks/units/sidebarChromeBlock'

// Nav icons stay Phosphor line glyphs in every state — the active pill's

// color inversion alone marks selection.

// Compose glyph — lucide's SquarePen pencil, but on a softer rounded square

// (corner radius 5 instead of 2) to match the ChatGPT-style compose mark.

export interface NavItem {
  to: string
  label: string
  icon: NavIcon
  /** Rail icon size override — defaults to the standard 17px; a text
   * mark reads smaller than the line glyphs so it gets 18px. */
  railIconClassName?: string
  /** The word under the icon when the rail shows names (Settings → Navigation); `label` when left out. */
  railLabel?: string
  activePaths?: string[]
  /** Right-clicking its icon offers "Refresh everything": it fetches things. */
  refreshes?: boolean
}

/** What the rail writes under an item's icon: short enough for its 64 px. */
export const railLabelOfBlock = (item: NavItem): string => item.railLabel ?? item.label

export const RAIL_ICON_CLASS = 'h-[17px] w-[17px]'

export interface GitActionSummary {
  mode: 'commit' | 'push'
  finishedAt: number
  message?: string
  error?: string
}

export interface SyncPanelAnchor {
  top: number
  right: number
}

export function sameRuntimeErrorReport(left: RuntimeErrorReportBlock, right: RuntimeErrorReportBlock): boolean {
  return left.source === right.source
    && left.title === right.title
    && left.message === right.message
    && left.detail === right.detail
    && left.stack === right.stack
    && left.componentStack === right.componentStack
    && left.location === right.location
}

export function formatRuntimeErrorDebugDetailsBlock(report: RuntimeErrorReportBlock): string {
  const sections = [
    `Title: ${report.title}`,
    report.location ? `Route: ${report.location}` : null,
    `Captured: ${new Date(report.capturedAt).toLocaleString()}`,
    '',
    report.detail,
    report.stack ? `\nStack:\n${report.stack}` : null,
    report.componentStack ? `\nComponent Stack:\n${report.componentStack}` : null,
  ]
  return sections
    .filter((part): part is string => typeof part === 'string' && part.length > 0)
    .join('\n')
}

export function formatSyncTimestamp(value: number | null): string {
  if (!value) return 'none yet'
  return new Date(value).toLocaleString()
}

// Schedules is reached from ⌘K, not the Tools list, but it still lights the

// Tools rail item so the rail never shows nothing selected.

export const TOOLS_NAV_ACTIVE_PATHS: readonly string[] = [
  '/tools',
  '/ai/schedules',
]

/** Whether a personal tab sits near the top of the rail, right after New Note (`order` below 0). */
export const isFrontTabBlock = (tab: PersonalTabManifestBlock): boolean => (tab.order ?? 100) < 0

const personalNavItem = (tab: PersonalTabManifestBlock): NavItem => {
  const text = tab.iconText
  return {
    to: personalTabRouteBlock(tab.id),
    label: tab.label,
    icon: text ? ({ className }) => createElement(TextNavIcon, { text, className }) : tab.icon as NavIcon,
    ...(text ? { railIconClassName: 'h-[18px] w-[18px]' } : {}),
    refreshes: Boolean(tab.sync),
  }
}

export const PRIMARY_NAV_ITEMS: NavItem[] = [
  { to: '/thinking-space', label: 'Thinking Space', railLabel: 'Space', icon: APP_ICONS.explorer },
  { to: '/new-thought', label: 'New Note', railLabel: 'New note', icon: APP_ICONS.newNote },
  ...PERSONAL_TABS_BLOCK.filter(isFrontTabBlock).map(personalNavItem),
  {
    to: '/thinking-organizer',
    label: 'Thinking Organizer',
    railLabel: 'Organizer',
    icon: APP_ICONS.organizer,
    activePaths: ['/file-organizer'],
  },
  // Reading holds the highlights and their review; AI Textbooks is one of its
  // views when the private folder provides it (privateFolderBlock), and
  // keeps its own address.
  { to: '/reading', label: 'Reading', icon: APP_ICONS.reading, activePaths: ['/textbooks'] },
  ...(PrivateSiResearchBlock ? [{ to: '/si-research', label: 'si-research', icon: FlaskConical }] : []),
  // The person's own tabs, found on disk (personalTabsBlock.ts): one rail item each, never listed by hand.
  // One whose order is below 0 sits near the top, above.
  ...PERSONAL_TABS_BLOCK.filter(tab => !isFrontTabBlock(tab)).map(personalNavItem),
].filter(item => !isRouteHiddenBlock(item.to))

/** The same items with each personal tab as `tabs` names it (the person may rename one in Settings). */
export function withPersonalTabNamesBlock(items: NavItem[], tabs: PersonalTabManifestBlock[]): NavItem[] {
  const named = new Map(tabs.map(tab => [personalTabRouteBlock(tab.id), tab]))
  return items.map((item) => {
    const tab = named.get(item.to)
    return tab ? personalNavItem(tab) : item
  })
}

// The native iOS rail is a fixed list (RailView.swift); the owner's rows (Reading,

// si-research) show there only when this build has them, so it is told which ones exist.

export const NATIVE_OPTIONAL_NAV_ITEM_IDS = PRIMARY_NAV_ITEMS
  .map(item => item.to)
  .filter(to => OWNER_ONLY_ROUTES_BLOCK.has(to))
  .join(',')

export const TOOLS_NAV_ITEM: NavItem = {
  to: '/tools',
  label: 'Tools',
  icon: APP_ICONS.tools,
  activePaths: TOOLS_NAV_ACTIVE_PATHS as string[],
}

// Vault Graph is a primary destination (a place you explore), not a quick

// utility — so it sits on the main rail right after Tools rather than inside it.

export const VAULT_GRAPH_NAV_ITEM: NavItem = {
  to: '/vault-graph',
  label: 'Thinking Space Graph',
  railLabel: 'Graph',
  icon: APP_ICONS.graph,
}

// Custom Shapes glyph for Tools — lucide's Shapes layout (triangle top,

// square bottom-left, circle bottom-right) and stroke weight, but with a

// true equilateral triangle (side 7.8, height 7.8 × √3⁄2 ≈ 6.75), which the

// stock glyph doesn't have.

export function escapeCssAttrValueBlock(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
}

export function buildExplorerFolderColorCssBlock(rules: ExplorerFolderColorPreferenceBlock[], scope = ''): string {
  if (!Array.isArray(rules) || rules.length === 0) return ''
  const blocks: string[] = []
  for (const rule of rules) {
    const path = rule.folderPath.trim()
    const color = rule.color.trim()
    if (!path || !color) continue
    const escapedPath = escapeCssAttrValueBlock(path)
    const selectors = [
      `${scope}.ltm-app-shell .ltm-explorer-folder-row[data-path="${escapedPath}"] .ltm-explorer-folder-icon`,
    ]
    if (rule.includeDescendants) {
      selectors.push(
        `${scope}.ltm-app-shell .ltm-explorer-folder-row[data-path^="${escapedPath}/"] .ltm-explorer-folder-icon`,
      )
    }
    blocks.push(`${selectors.join(',\n')} { color: ${color}; }`)
  }
  return blocks.join('\n')
}

/** One side-panel or header toggle in the top bar, and which tab it speaks for. */
export interface SidebarChromeButtonConfig {
  id: string
  show: boolean
  block: SidebarChromeBlock<any>
  collapsed: boolean
  headerVisible?: boolean
  showHeaderToggle?: boolean
  toggleLabels: { show: string; hide: string }
  headerToggleLabels?: { show: string; hide: string }
  variant?: 'default' | 'soft'
  /** Where the button is rendered in the top toolbar. */
  position?: 'inline' | 'capacitor-menu' | 'left-aligned'
}
