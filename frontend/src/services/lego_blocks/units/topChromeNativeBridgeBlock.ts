import { registerPlugin } from '@capacitor/core'
import type { PluginListenerHandle } from '@capacitor/core'

export interface NativeTopChromeTabBridgeItem {
  id: string
  label: string
  active: boolean
  /** What its card draws an icon for: the page's address, or `file:pdf` and the like (tabPlaceBlock). */
  place: string
}

/** One personal tab's row in the native rail. */
export interface NativePersonalTabBridgeItem {
  /** Its address, `/tab/<id>`. */
  id: string
  label: string
  /** Drawn as text when given, else `iconPng`. */
  iconText?: string
  /** The icon as a PNG (base64, no prefix), one colour on clear: the native side tints it. */
  iconPng?: string
  /** Right after New Note, instead of after the app's own pages. */
  front: boolean
}

export interface TopChromeStateBlock {
  title: string
  visible?: boolean
  activeNavItemId?: string
  topBarCollapsed?: boolean
  bottomBarCollapsed?: boolean
  showSearch?: boolean
  canToggleSidebar?: boolean
  sidebarToggleActive?: boolean
  sidebarToggleLabel?: string
  tabs?: NativeTopChromeTabBridgeItem[]
  bottomBarHidden?: boolean
  canRefresh?: boolean
  /** True while a vault sync is in flight (past the visibility threshold) —
   *  animates the native refresh affordances. */
  syncActive?: boolean
  /** Processed/total file counts for the in-flight sync; 0 = indeterminate. */
  syncCompleted?: number
  syncTotal?: number
  /** Comma-joined route ids of the optional rail tabs this build has (the
   *  private folder's Reading). The native rail lists them
   *  only when named here; an empty string means the build has none. */
  optionalNavItemIds?: string
  /** The person's own tabs, in rail order. The native rail keeps the last list it was given, so its rows are there at launch. */
  personalTabs?: NativePersonalTabBridgeItem[]
  /** True when the content under the status bar is dark (night backdrop or
   *  dark app theme) — flips the native status-bar glyphs + top scrim. */
  topBarDark?: boolean
  /** True when the active page paints its own opaque strip under the status
   *  bar. The native scrim exists to keep the clock legible over content that
   *  scrolls beneath it; over an opaque page it has nothing to refract and
   *  reads as a grey smudge with a feathered edge (New Note, 2026-08-02). */
  topScrimHidden?: boolean
  /** False while the page has its own way to put the keyboard away, such as Search's Cancel: no blue ✓ over what stands above the keys. */
  keyboardDone?: boolean
  /** A menu or small panel of the page is open: a touch on the bars then only closes it. */
  menuOpen?: boolean
  /** The theme's page colour, `#rrggbb` (useThemeSurfaceColorBlock): the top veil's base, so it
   *  lands on the page in every theme instead of the blur's own grey. '' = none (the bare blur). */
  topScrimColor?: string
  /** Theme and light or dark, as drawn: a tab card shows only a picture taken in this look. */
  pageLook?: string
}

export type TopChromeEventPayload = {
  tabId?: string
  navItemId?: string
  path?: string
  /** Used by topChromeNavRequestRender to indicate forward push vs back pop. */
  direction?: 'forward' | 'back'
}

export type TopChromeEventName =
  | 'topChromeMenuTap'
  | 'topChromeSearchTap'
  | 'topChromeRefreshTap'
  | 'topChromeSidebarToggleTap'
  | 'topChromeCreateTap'
  | 'topChromeNewTabTap'
  | 'topChromePressOutside'
  | 'topChromeExpandBottomTap'
  | 'topChromeSelectTab'
  | 'topChromeCloseTab'
  | 'topChromeNavItemTap'
  | 'topChromeNavRequestRender'
  | 'topChromeNavDidFinish'

interface TopChromePluginBlock {
  /** What is left out stays as it was last told. */
  setState(options: Partial<Omit<TopChromeStateBlock, 'tabs' | 'personalTabs'>> & { tabsPayload?: string; personalTabsPayload?: string }): Promise<void>
  show(): Promise<void>
  hide(): Promise<void>
  addListener(
    eventName: TopChromeEventName,
    listenerFunc: (payload: TopChromeEventPayload) => void,
  ): Promise<PluginListenerHandle>
  // Native push navigation (iOS phone shell). No-op on platforms where the
  // plugin doesn't implement it (Capacitor falls back gracefully).
  pushNavigation(options: { path: string }): Promise<void>
  popNavigation(): Promise<void>
  didCommitNavigation(options: { path: string }): Promise<void>
  setNavigationStack(options: { stack: string[] }): Promise<void>
  leavingTab(options: { tabId: string; covered: boolean }): Promise<{ at: number }>
  forgetTabPicture(options: { tabId: string }): Promise<void>
}

const TopChrome = registerPlugin<TopChromePluginBlock>('TopChrome')

/** The person's tabs as last told. Their icons are pictures: with every step of a sync's count they were most of what crossed. */
let personalTabsTold = ''

export async function setTopChromeStateBlock(options: TopChromeStateBlock): Promise<void> {
  const { tabs, personalTabs, ...rest } = options
  const personalTabsPayload = personalTabs ? JSON.stringify(personalTabs) : personalTabsTold
  const isNews = personalTabsPayload !== personalTabsTold
  personalTabsTold = personalTabsPayload
  try {
    await TopChrome.setState({
      ...rest,
      tabsPayload: JSON.stringify(tabs ?? []),
      ...(isNews ? { personalTabsPayload } : {}),
    })
  } catch (error) {
    if (isNews) personalTabsTold = '' // it may not have come: told again with the next word
    throw error
  }
}

/** Only this one word: the rest of the chrome stays as it was last told. */
export async function setKeyboardDoneShownBlock(shown: boolean): Promise<void> {
  await TopChrome.setState({ keyboardDone: shown })
}

export async function setMenuOpenBlock(open: boolean): Promise<void> {
  await TopChrome.setState({ menuOpen: open })
}

export async function showTopChromeBlock(): Promise<void> {
  await TopChrome.show()
}

export async function hideTopChromeBlock(): Promise<void> {
  await TopChrome.hide()
}

export async function addTopChromeListenerBlock(
  eventName: TopChromeEventName,
  handler: (payload: TopChromeEventPayload) => void,
): Promise<PluginListenerHandle> {
  return TopChrome.addListener(eventName, handler)
}

/** Said before the next tab is drawn: the shell takes the card's picture of this one. Answers when it did (`Date.now()`), or 0 when it had it already. */
export async function leavingNativeTabBlock(tabId: string, covered: boolean): Promise<number> {
  return (await TopChrome.leavingTab({ tabId, covered })).at
}

export async function forgetNativeTabPictureBlock(tabId: string): Promise<void> {
  await TopChrome.forgetTabPicture({ tabId })
}

// MARK: - Native push navigation bridge (iPhone shell)

export async function pushNativeNavigationBlock(path: string): Promise<void> {
  await TopChrome.pushNavigation({ path })
}

export async function popNativeNavigationBlock(): Promise<void> {
  await TopChrome.popNavigation()
}

export async function commitNativeNavigationBlock(path: string): Promise<void> {
  await TopChrome.didCommitNavigation({ path })
}

export async function setNativeNavigationStackBlock(stack: string[]): Promise<void> {
  await TopChrome.setNavigationStack({ stack })
}

// Forward-mutation registry — for content opens that don't have a URL
// representation (RSS article, notebook view, etc.). The caller's onForward
// closure runs after Swift takes the snapshot but before the slide animates,
// so the new content is in place by the time the animation reveals it.

// Pending forward closure waiting for the next requestRender event. Single
// slot — assumes pushes are sequential (the UI flow is "user tap → push →
// animation" with no overlapping pushes). If a second push fires before
// the first commits, the second's closure replaces the first's (and the
// first never runs).
let pendingForwardBlock: (() => void) | null = null

/**
 * Push a detail screen with a state mutation as the forward action.
 *
 * Use this for content that doesn't live in the URL — RSS articles, notebook
 * views, browser overlays, etc. The hook auto-consumes the closure when
 * Swift fires the forward render event AND skips the navigate(path) step,
 * so the URL set by the caller's mutation (via setSearchParams) sticks.
 *
 * Multiple pushes can share the same `basePath` — Swift's stack allows
 * same-path entries; only the count matters for canPop.
 */
export async function pushNativeWithForwardBlock(basePath: string, onForward: () => void): Promise<void> {
  pendingForwardBlock = onForward
  await TopChrome.pushNavigation({ path: basePath })
}

/** Hook-internal: pop and return the pending forward closure, if any. */
export function consumePendingForwardBlock(): (() => void) | null {
  const cb = pendingForwardBlock
  pendingForwardBlock = null
  return cb
}
