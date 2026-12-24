// ⌘K: jump to a page, a file, or something a personal tab holds (`find` in its tab.tsx). App owns whether it is open and the list of
// pages; everything typed, ranked and shown lives here, so a keystroke draws
// this and not the whole shell.
import { startAtContentBlock } from '@/components/lego_blocks/units/windowPartsBlock'
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { NavIcon } from '@/components/lego_blocks/units/appShellNavIconsBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import HighlightedNameBlock from '@/components/lego_blocks/units/HighlightedNameBlock'
import { explorerFileIconColorBlock, fileKindIconBlock } from '@/components/lego_blocks/units/explorerFileIconBlock'
import { OverlaySurfaceBlock } from '@/components/lego_blocks/units/ui/OverlaySurfaceBlock'
import UniversalSearchBlock from '@/components/lego_blocks/integrations/UniversalSearchBlock'
import { UNIVERSAL_SEARCH_COMMAND_MODAL_PRESET_BLOCK, UNIVERSAL_SEARCH_PHONE_SHEET_PRESET_BLOCK } from '@/components/lego_blocks/units/universalSearchPresetBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { useKeyboardWithoutDoneBlock } from '@/components/lego_blocks/hooks/shared/useKeyboardWithoutDoneBlock'
import { useNativeChromeImmersionBlock } from '@/components/lego_blocks/hooks/shared/useNativeChromeImmersionBlock'
import { useVaultSearchBlock } from '@/components/lego_blocks/hooks/units/useVaultSearchBlock'
import { useSearchLinesBlock } from '@/components/lego_blocks/hooks/units/useSearchLinesBlock'
import { useTabFindBlock } from '@/components/lego_blocks/hooks/useTabFindBlock'
import { cn } from '@/lib/utils'
import { isPersonalTabRouteBlock, personalTabPlaceRouteBlock, personalTabRouteBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'
import { isTabFindRecordBlock, rankTabFindBlock } from '@/services/lego_blocks/units/tabFindBlock'
import { foldSearchTextBlock } from '@/services/lego_blocks/units/vaultSearchWordsBlock'
import { listRecentVaultFilesOrch } from '@/services/orchestrators/vaultSearchOrch'
import { isNavItemActiveBlock } from '@/services/lego_blocks/units/navItemActiveBlock'
import { setSearchHighlightQueryBlock } from '@/services/lego_blocks/units/searchHighlightTermsBlock'
import type { SearchLineBlock } from '@/services/lego_blocks/units/searchLineBlock'
import { shownFileNameBlock } from '@/services/lego_blocks/units/shownFileNameBlock'
import { rankVaultSearchBlock, vaultSearchTokensBlock, type VaultSearchDoc, type VaultSearchHit } from '@/services/lego_blocks/units/vaultSearchRankBlock'
import { normalizeTabRoute, parseTabRoute } from '@/services/lego_blocks/integrations/workspaceTabsBlock'
import { configuredVaultNameBlock } from '@/services/lego_blocks/units/vaultNameBlock'

export interface CommandItem {
  to: string
  label: string
  group: 'Recent' | 'Core' | 'Workspace' | 'Files' | 'In a tab'
  activePaths?: string[]
  keywords?: string
  description?: string
  /** Its icon on the rail, or the one of its kind of file. */
  icon?: NavIcon
  iconClassName?: string
  /** A file's own path. */
  path?: string
  /** Found by the words inside it. */
  isInText?: boolean
  /** Said at the end of the row: the tab that holds it. */
  from?: string
}

function buildThinkingSpaceFileRoute(path: string): string {
  return `/thinking-space?file=${encodeURIComponent(path)}`
}

const FILE_LIMIT = 40
// A common word is in hundreds of a tab's things; the best few are enough, and notes keep their room.
const TAB_THING_LIMIT = 20
const RECENT_FILES = 30
// Notes you visited lately (any tab), listed first when ⌘K opens empty.
const RECENT_VISITS = 8
// On a phone, before anything is typed: a screen of it, the keyboard down. Its pages are in the drawer.
const PHONE_RECENT = 12

/** A palette command as a search doc: label is its name, keywords its tags. */
function commandItemSearchDocBlock(item: CommandItem): VaultSearchDoc {
  return {
    path: item.to,
    kind: 'file',
    name: foldSearchTextBlock(item.label),
    title: '',
    tags: foldSearchTextBlock(item.keywords ?? ''),
    folder: '',
    content: foldSearchTextBlock(`${item.description ?? ''} ${item.group}`),
    mtime: 0,
  }
}

/** A vault file as a palette row: its name, and the folder it lives in. */
function fileCommandItemBlock(hit: Pick<VaultSearchHit, 'path'> & Partial<VaultSearchHit>): CommandItem {
  const cut = hit.path.lastIndexOf('/')
  const folder = cut > 0 ? hit.path.slice(0, cut) : ''
  const where = folder || (configuredVaultNameBlock() ?? 'Your folder')
  const name = hit.path.slice(cut + 1)
  return {
    to: buildThinkingSpaceFileRoute(hit.path),
    label: shownFileNameBlock(name),
    description: hit.reason === 'content' ? `${where} · matched inside the note` : where,
    icon: fileKindIconBlock(name),
    iconClassName: explorerFileIconColorBlock(name, false),
    path: hit.path,
    isInText: hit.reason === 'content',
    group: 'Files',
  }
}

interface CommandPaletteOrchProps {
  open: boolean
  /** Goes up each time the palette is asked for, also while it is already open: the box empties. */
  openCount: number
  onClose: () => void
  /** The pages and tools it can jump to, in the order they show before anything is typed. */
  commands: CommandItem[]
  currentRoute: string
  /** Routes visited lately in any tab, newest first. */
  getRecentVisits: () => string[]
  /** Where a page's route really leads (the organizer reopens where it was). */
  resolveRoute: (route: string) => string
  vaultReady: boolean
  topPadding: number
  bottomPadding: number
  phone: boolean
  /** In the iPhone and iPad app it dims the page and the native bars go, as for a side sheet. */
  asSheet: boolean
}

/** The notes visited lately in any tab, and the files changed lately: read again each time the palette opens. */
function useRecentItems({ open, vaultReady, currentRoute, getRecentVisits }: Pick<CommandPaletteOrchProps, 'open' | 'vaultReady' | 'currentRoute' | 'getRecentVisits'>) {
  const [recentFileItems, setRecentFileItems] = useState<CommandItem[]>([])
  const [recentVisitItems, setRecentVisitItems] = useState<CommandItem[]>([])
  const currentRouteRef = useRef(currentRoute)
  useEffect(() => {
    currentRouteRef.current = currentRoute
  }, [currentRoute])

  const loadRecent = useCallback(async () => {
    if (!vaultReady) return
    // Notes visited in any tab come first (where you were), then files changed lately.
    const here = normalizeTabRoute(currentRouteRef.current)
    const visitedPaths: string[] = []
    for (const route of getRecentVisits()) {
      if (route === here) continue
      const file = parseTabRoute(route).search.get('file')?.trim()
      if (file && !visitedPaths.includes(file)) visitedPaths.push(file)
      if (visitedPaths.length >= RECENT_VISITS) break
    }
    setRecentVisitItems(visitedPaths.map(path => ({ ...fileCommandItemBlock({ path }), group: 'Recent' as const })))
    const visited = new Set(visitedPaths)
    const recent = await listRecentVaultFilesOrch(RECENT_FILES + visitedPaths.length)
    setRecentFileItems(recent
      .filter(file => !visited.has(file.path))
      .slice(0, RECENT_FILES)
      .map(file => fileCommandItemBlock({ path: file.path })))
  }, [getRecentVisits, vaultReady])

  useEffect(() => {
    if (!open) return
    if (!vaultReady) return
    let cancelled = false
    void loadRecent()
      .catch((error) => {
        if (!cancelled) {
          console.warn('[CommandPalette] Failed to load command palette files:', error)
        }
      })
    return () => {
      cancelled = true
    }
  }, [open, loadRecent, vaultReady])

  return { recentVisitItems, recentFileItems }
}

/** What the palette shows for these words: pages, files and things in tabs on one scale; before any, where you were. */
function usePaletteItems({ open, openCount, commands, currentRoute, getRecentVisits, vaultReady, phone }: CommandPaletteOrchProps, query: string): CommandItem[] {
  const { recentVisitItems, recentFileItems } = useRecentItems({ open, vaultReady, currentRoute, getRecentVisits })
  // ⌘K asks the shared vault search engine for files, and ranks its own
  // commands with the same scorer, so pages and files sort on one scale.
  const fileRanking = useVaultSearchBlock(open ? query : '', {
    kind: 'file',
    limit: FILE_LIMIT,
  })
  const commandDocs = useMemo(() => commands.map(commandItemSearchDocBlock), [commands])
  const commandByKey = useMemo(() => new Map(commands.map(item => [item.to, item])), [commands])
  // Only of tabs that are on the rail: what the person hid stays out of here too.
  const shownTabs = useMemo(() => new Set(commands.filter(item => isPersonalTabRouteBlock(item.to)).map(item => item.to.slice(personalTabRouteBlock('').length))), [commands])
  const tabThings = useTabFindBlock(open && vaultReady && query.trim() ? openCount : 0, shownTabs)
  return useMemo<CommandItem[]>(() => {
    const trimmed = query.trim()
    if (!trimmed) return phone ? [...recentVisitItems, ...recentFileItems].slice(0, PHONE_RECENT) : [...recentVisitItems, ...commands, ...recentFileItems]
    const scored = [
      ...rankVaultSearchBlock(commandDocs, trimmed).hits
        .map(hit => ({ score: hit.score, item: commandByKey.get(hit.path)! })),
      ...(fileRanking?.hits ?? [])
        .filter(hit => !isTabFindRecordBlock(tabThings, hit.path))
        .map(hit => ({ score: hit.score, item: fileCommandItemBlock(hit) })),
      ...rankTabFindBlock(tabThings, trimmed, TAB_THING_LIMIT).map(({ tabId, item, score }) => ({
        score,
        item: { to: personalTabPlaceRouteBlock(tabId, item.place), label: item.title, description: item.description, group: 'In a tab' as const, from: commandByKey.get(personalTabRouteBlock(tabId))?.label, icon: commandByKey.get(personalTabRouteBlock(tabId))?.icon },
      })),
    ]
    return scored.sort((a, b) => b.score - a.score).map(entry => entry.item)
  }, [commandByKey, commands, commandDocs, fileRanking, phone, query, recentFileItems, recentVisitItems, tabThings])
}

const NO_WORDS: readonly string[] = []

function PaletteRow({ item, tokens, line }: { item: CommandItem; tokens: readonly string[]; line: SearchLineBlock | undefined }) {
  const Icon = item.icon ?? APP_ICONS.note
  const folder = item.path?.split('/').slice(-2, -1)[0] ?? ''
  const end = item.from ?? (item.group === 'Recent' ? 'Recent' : null)
  return (
    <div className="ltm-motion-fast ltm-touch-row flex w-full items-center rounded-control px-0 py-0 text-left text-reading leading-5 transition-colors">
      <Icon className={cn('mr-3 h-4 w-4 shrink-0', item.iconClassName ?? 'text-muted-foreground')} />
      <div className="min-w-0 flex-1">
        <div className="truncate" title={item.label}><HighlightedNameBlock text={item.label} tokens={item.path ? tokens : NO_WORDS} /></div>
        {item.description && (
          <div className="mt-0.5 truncate text-caption text-muted-foreground" title={line && item.path}>
            {/* The folder it is in, short, so that the words have the room. */}
            {line ? <>{folder && `${folder} · `}<HighlightedNameBlock text={line.text} tokens={line.words} /></> : item.description}
          </div>
        )}
      </div>
      {end && <span className="ml-3 shrink-0 text-label text-muted-foreground">{end}</span>}
    </div>
  )
}

/** On a phone the search is the next screen, as every sheet there. A finger that moves the results puts the keyboard away. */
function PhoneSearchSheet({ inputRef, children }: { inputRef: RefObject<HTMLInputElement>; children: ReactNode }) {
  return (
    <div role="dialog" aria-modal="true" aria-label="Quick search" tabIndex={-1} data-ltm-sheet="" className="fixed inset-0 flex flex-col bg-background outline-none">
      <div className="flex min-h-0 flex-1 flex-col px-3 pt-2" onTouchMove={(event) => { if (event.target !== inputRef.current) inputRef.current?.blur() }}>{children}</div>
    </div>
  )
}

export default memo(function CommandPaletteOrch(props: CommandPaletteOrchProps) {
  const { open, openCount, onClose, resolveRoute, topPadding, bottomPadding, phone, asSheet } = props
  useNativeChromeImmersionBlock(open && asSheet)
  useKeyboardWithoutDoneBlock(open && phone)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement | null>(null)
  // Emptied while rendering, not in an effect, so the old words never reach the
  // screen or the search engine.
  const [seenOpenCount, setSeenOpenCount] = useState(openCount)
  if (openCount !== seenOpenCount) {
    setSeenOpenCount(openCount)
    setQuery('')
  }

  const paletteItems = usePaletteItems(props, query)
  const lines = useSearchLinesBlock(useMemo(() => paletteItems.filter(item => item.isInText && item.path).map(item => item.path!), [paletteItems]), query, asSheet)
  const tokens = useMemo(() => vaultSearchTokensBlock(query), [query])

  const runItem = useCallback((item: CommandItem) => {
    // A file opened from a search shows where the words are inside it.
    if (item.group === 'Files' && query.trim()) setSearchHighlightQueryBlock(query)
    onClose()
    setQuery('')
    navigate(resolveRoute(item.to))
    // Once the search has given the focus back
    requestAnimationFrame(() => startAtContentBlock())
  }, [query, navigate, onClose, resolveRoute])

  useEffect(() => {
    if (!open) return
    const handle = window.setTimeout(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    }, 0)
    return () => window.clearTimeout(handle)
  }, [open])

  if (!open) return null

  const search = (
    <UniversalSearchBlock
      className={phone ? 'flex min-h-0 flex-1 flex-col' : 'flex min-h-0 flex-col'}
      {...(phone ? UNIVERSAL_SEARCH_PHONE_SHEET_PRESET_BLOCK : UNIVERSAL_SEARCH_COMMAND_MODAL_PRESET_BLOCK)} {...(!query.trim() && { emptyMessage: 'Type a name, or a word in it.' })}
      items={paletteItems}
      preRanked
      query={query}
      onQueryChange={setQuery}
      onSelect={runItem}
      getItemKey={item => `${item.group}:${item.to}`}
      getItemLabel={item => item.label}
      getItemDescription={item => item.description}
      placeholder={phone ? 'Find a page or a file' : 'Find a page, a file or anything in your tabs'}
      open
      onEscapeKeyDown={onClose}
      inputRef={inputRef}
      fieldEnd={phone && <Button variant="link" className="min-h-11 shrink-0 px-2 text-lead" onClick={onClose}>Cancel</Button>}
      itemClassName={(item) => {
        const active = isNavItemActiveBlock(pathname, item)
        // The page you are on is marked, not filled: a solid block of the text
        // colour is the main button's look (UI-STYLES), and read as a black flash.
        return active ? 'rounded-control font-semibold' : 'rounded-control hover:bg-muted'
      }}
      renderItem={item => <PaletteRow item={item} tokens={tokens} line={item.isInText && item.path ? lines.get(item.path) : undefined} />}
    />
  )

  if (phone) return (
    <OverlaySurfaceBlock layer={60} onClose={onClose} focusIn="always">
      <PhoneSearchSheet inputRef={inputRef}>{search}</PhoneSearchSheet>
    </OverlaySurfaceBlock>
  )

  return (
    <OverlaySurfaceBlock layer={60} onClose={onClose} focusIn="always" inPlace>
      <div
        className={`ltm-cmd-overlay ltm-shell-motion-overlay fixed inset-0 z-50 ${asSheet ? 'bg-[var(--scrim)]' : 'bg-background/70'}`}
        onClick={onClose}
      />
      <div
        className="fixed inset-0 z-[60] flex items-start justify-center p-3 sm:p-4"
        data-ltm-shell-region="command-stage"
        style={{ paddingTop: `${topPadding}px`, paddingBottom: `${bottomPadding}px` }}
        onClick={onClose}
      >
        <div
          className="outline-none ltm-cmd-card ltm-shell-command-card ltm-shell-command-surface ltm-shell-motion-modal flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-2xl"
          role="dialog"
          aria-modal="true"
          aria-label="Quick search"
          tabIndex={-1}
          onClick={e => e.stopPropagation()}
        >
          {/* The list gives way to a short window and scrolls; the field and the hint stay. */}
          <div className="flex min-h-0 flex-col p-3">
            {search}
          </div>
          <div className="ltm-shell-segment-footer shrink-0 px-3 py-2 text-caption text-muted-foreground">
            Return opens · Esc closes
          </div>
        </div>
      </div>
    </OverlaySurfaceBlock>
  )
})
