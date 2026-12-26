import type { ComponentType } from 'react'
import {
  AppWindow, BookOpen, HardDrive, Eye, Info, KeyRound, Laptop, PanelLeft, Shapes, Sparkles, UserRound, Wrench,
} from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'

// The pages of Settings, how they are grouped, and the old names that still open them.
//
// A page id is what `/settings?tab=` takes and what the sidebar selects. Ids that were
// pages before the 2026-12-22 regrouping are kept as aliases, so every link anyone
// made still opens the page its setting moved to. Personal tabs are `tab:<id>`.

export type SettingsPageId =
  | 'profile'
  | 'appearance'
  | 'writing'
  | 'home'
  | 'navigation'
  | 'explorer'
  | 'projects'
  | 'ai_activity'
  | 'rss'
  | 'ai'
  | 'accounts'
  | 'space_profiles'
  | 'folder'
  | 'this_mac'
  | 'advanced'
  | 'about'
  | 'example_tabs'

export type SettingsPageRefBlock = SettingsPageId | `tab:${string}`

export interface SettingsPageBlock {
  id: SettingsPageId
  label: string
  /** A line under the page's title, only where the title and the rows do not say enough. */
  description?: string
  /** Everything on the page is kept on this device only: said once beside the title, not on each group. */
  device?: boolean
  icon: ComponentType<{ className?: string }>
  /** The phone list's tile colour: one of the named tones. */
  tone: SettingsToneBlock
}

export type SettingsToneBlock = 'blue' | 'indigo' | 'violet' | 'fuchsia' | 'rose' | 'orange' | 'lime' | 'teal' | 'cyan' | 'slate'

export interface SettingsPageGroupBlock {
  heading: string
  pages: SettingsPageBlock[]
}

/** The groups of the sidebar, in order. "Your tabs" is put together from the tabs themselves. */
export const SETTINGS_PAGE_GROUPS_BLOCK: SettingsPageGroupBlock[] = [
  {
    heading: 'General',
    pages: [
      { id: 'appearance', label: 'Appearance', icon: Eye, tone: 'violet' },
      { id: 'writing', label: 'Reading and writing', icon: BookOpen, tone: 'fuchsia', device: true },
      { id: 'home', label: 'Home', icon: APP_ICONS.home, tone: 'orange' },
      { id: 'navigation', label: 'Side rail', icon: PanelLeft, tone: 'slate', device: true },
      { id: 'explorer', label: 'Explorer', icon: APP_ICONS.explorer, tone: 'lime' },
    ],
  },
  {
    heading: 'Your work',
    pages: [
      { id: 'projects', label: 'Projects', icon: APP_ICONS.projects, tone: 'blue' },
      { id: 'ai_activity', label: 'Activity', icon: APP_ICONS.activity, tone: 'teal' },
      { id: 'rss', label: 'Feed', icon: APP_ICONS.feed, tone: 'rose' },
      { id: 'accounts', label: 'Accounts', icon: KeyRound, tone: 'blue', device: true },
      { id: 'ai', label: 'AI', icon: Sparkles, tone: 'violet', device: true },
    ],
  },
  {
    heading: 'This device',
    pages: [
      { id: 'space_profiles', label: 'Thinking Space profiles', icon: AppWindow, tone: 'fuchsia', description: 'Each profile has its own folder, window, search and sign-ins.', device: true },
      { id: 'folder', label: 'Folder and sync', icon: HardDrive, tone: 'indigo' },
      { id: 'this_mac', label: 'This Mac', icon: Laptop, tone: 'teal', device: true, description: 'What goes on by itself on this Mac, also while the app is closed.' },
      { id: 'advanced', label: 'Advanced', icon: Wrench, tone: 'slate' },
      { id: 'about', label: 'About', icon: Info, tone: 'slate' },
    ],
  },
]

/** The last of "Your tabs", after the person's own. It is not in the groups above because that one is put together from the tabs. */
export const EXAMPLE_TABS_PAGE_BLOCK: SettingsPageBlock = {
  id: 'example_tabs', label: 'Example tabs', icon: Shapes, tone: 'cyan',
  description: 'Whole tabs to try, each on made-up files. Nothing is added until you press Try it.',
}

/** Old page ids (and old spellings) → the page their settings are on now. */
const SETTINGS_PAGE_ALIASES_BLOCK: Record<string, SettingsPageId> = {
  theme: 'appearance',
  moon_scene: 'home',
  web_bookmarks: 'home',
  activity: 'ai_activity',
  google_docs_sheets: 'accounts',
  'google-docs-sheets': 'accounts',
  ai_connections: 'accounts',
  vault: 'folder',
  sync: 'folder',
  scheduler: 'advanced',
  cache: 'advanced',
  developer: 'advanced',
  workspace_profiles: 'space_profiles',
}

const ALL_PAGE_IDS_BLOCK = new Set<string>([
  'profile',
  EXAMPLE_TABS_PAGE_BLOCK.id,
  ...SETTINGS_PAGE_GROUPS_BLOCK.flatMap(group => group.pages.map(page => page.id)),
])

export const DEFAULT_SETTINGS_PAGE_BLOCK: SettingsPageId = 'appearance'

/** What `?tab=` asked for, as a page; anything unknown is the default page. */
export function resolveSettingsPageBlock(requested: string | null | undefined): SettingsPageRefBlock {
  if (!requested) return DEFAULT_SETTINGS_PAGE_BLOCK
  if (requested.startsWith('tab:')) return requested as `tab:${string}`
  if (ALL_PAGE_IDS_BLOCK.has(requested)) return requested as SettingsPageId
  return SETTINGS_PAGE_ALIASES_BLOCK[requested] ?? DEFAULT_SETTINGS_PAGE_BLOCK
}

export function findSettingsPageBlock(id: string): SettingsPageBlock | undefined {
  if (id === 'profile') return { id: 'profile', label: 'About you', icon: UserRound, tone: 'violet' }
  if (id === EXAMPLE_TABS_PAGE_BLOCK.id) return EXAMPLE_TABS_PAGE_BLOCK
  for (const group of SETTINGS_PAGE_GROUPS_BLOCK) {
    const page = group.pages.find(candidate => candidate.id === id)
    if (page) return page
  }
  return undefined
}

/** The phone list's tile for each tone: a filled square, as iOS Settings draws them. */
export const SETTINGS_TONE_TILE_CLASS_BLOCK: Record<SettingsToneBlock, string> = {
  blue: 'bg-tone-blue-solid',
  indigo: 'bg-tone-indigo-solid',
  violet: 'bg-tone-violet-solid',
  fuchsia: 'bg-tone-fuchsia-solid',
  rose: 'bg-tone-rose-solid',
  orange: 'bg-tone-orange-solid',
  lime: 'bg-tone-lime-solid',
  teal: 'bg-tone-teal-solid',
  cyan: 'bg-tone-cyan-solid',
  slate: 'bg-tone-slate-solid',
}

// ── Search ──────────────────────────────────────────────────────────────────
// Every setting, by the words on its row, plus the words people used for it before
// (the old page names, "dark mode", "font size"). `label` is the row's own words, so
// a result can find its row on the page and light it.

export interface SettingsSearchEntryBlock {
  page: SettingsPageRefBlock
  label: string
  /** More words that find it; never shown. */
  words?: string
}

export const SETTINGS_SEARCH_ENTRIES_BLOCK: SettingsSearchEntryBlock[] = [
  { page: 'profile', label: 'Name', words: 'profile me you identity' },
  { page: 'profile', label: 'Symbol', words: 'profile avatar initial letter emoji' },
  { page: 'profile', label: 'What AI knows about you', words: 'ai memories remember facts about me' },
  { page: 'appearance', label: 'Light or dark', words: 'overall color colour mode dark mode night auto' },
  { page: 'appearance', label: 'Theme', words: 'chrome theme classic kraft ink moon skin look' },
  { page: 'appearance', label: 'Selection colour', words: 'color selected item accent highlight caret' },
  { page: 'appearance', label: 'Selection style', words: 'selected row tile white flat grey quiet colour color highlight' },
  { page: 'appearance', label: 'Dates and numbers', words: 'region locale format india date number' },
  { page: 'appearance', label: 'Dates in tables and files', words: 'exported files export csv day format dd/mm/yyyy spreadsheet table' },
  { page: 'appearance', label: 'Text size', words: 'font size bigger larger smaller letters read accessibility zoom' },
  { page: 'appearance', label: 'Pinch to magnify', words: 'zoom two fingers trackpad enlarge bigger magnifier gesture' },
  { page: 'writing', label: 'Font', words: 'document font family sans serif mono typewriter typeface' },
  { page: 'writing', label: 'Note text size', words: 'font size bigger smaller px zoom' },
  { page: 'writing', label: 'Note width', words: 'column middle centre center margins wide narrow line length window' },
  { page: 'writing', label: 'Widest text', words: 'note width column px margins line length' },
  { page: 'writing', label: 'Show formatting as you type', words: 'live preview markdown editor syntax hiding raw' },
  { page: 'writing', label: 'Keep my spacing', words: 'show every space line break preserve spaces new lines whitespace soft' },
  { page: 'writing', label: 'Keep the screen on', words: 'awake dim sleep reading display' },
  { page: 'home', label: 'Home opens on', words: 'home page dashboard canvas start' },
  { page: 'home', label: 'Play little animations', words: 'moon scene idle animation rotation sprites astronaut clawd' },
  { page: 'home', label: 'Messages', words: 'moon scene scheduled speech bubble message' },
  { page: 'home', label: 'Web card sites', words: 'web bookmarks websites sites groups login' },
  { page: 'navigation', label: 'Show names under the icons', words: 'side rail navigation labels sidebar' },
  { page: 'navigation', label: 'Home sits at the', words: 'side rail home position glyph top bottom' },
  { page: 'navigation', label: 'What is on it', words: 'main rail side rail order hide reorder pages icons shortcuts' },
  { page: 'navigation', label: 'Put it back as it came', words: 'side rail reset default' },
  { page: 'explorer', label: 'Icons', words: 'explorer icon style outline filled file tree' },
  { page: 'explorer', label: 'Number what is in the open folder', words: 'explorer numbers count items' },
  { page: 'explorer', label: 'Folder colours', words: 'folder color rules explorer' },
  { page: 'projects', label: 'New project', words: 'project folders aliases kind' },
  { page: 'projects', label: 'Found in your sessions', words: 'detected projects sessions mapping working directory' },
  { page: 'ai_activity', label: 'Calendar', words: '3-day sets weeks heatmap day numbers dates rhythm' },
  { page: 'ai_activity', label: 'Colour days by', words: 'work mix kind of work rings color' },
  { page: 'ai_activity', label: 'A full day of focus', words: 'hours focused work pool' },
  { page: 'ai_activity', label: 'Hours you have in a day', words: 'usable hours' },
  { page: 'ai_activity', label: 'Mark the day Claude’s limit resets', words: 'claude code reset day weekly quota plan usage' },
  { page: 'ai_activity', label: 'Sessions', words: 'native session stores claude codex transcripts jsonl sources' },
  { page: 'ai_activity', label: 'Saved in your folder', words: 'vault transcript folders raw sessions prefixes sources' },
  { page: 'ai_activity', label: 'Screen Time history', words: 'vault writes raw activity signals' },
  { page: 'ai_activity', label: 'Daily summaries', words: 'vault writes mirror digests' },
  { page: 'ai_activity', label: 'Files left out of activity', words: 'ignored paths file activity exclude' },
  { page: 'ai_activity', label: 'Count as an agent’s', words: 'agent sessions spawned-by spawned launchers agents' },
  { page: 'rss', label: 'What you follow', words: 'rss atom feeds url subscribe' },
  { page: 'rss', label: 'New group', words: 'rss groups' },
  { page: 'rss', label: 'Quick tags', words: 'global preset rss tags chips' },
  { page: 'rss', label: 'Keep articles for', words: 'article retention rss keep purge days delete old' },
  { page: 'ai', label: 'AI model', words: 'default provider claude codex openai ollama chat writing when you ask test' },
  { page: 'ai', label: 'A different one for some things', words: 'per area override editor new note steward metadata properties' },
  { page: 'ai', label: 'AI for its own work', words: 'background tasks provider model' },
  { page: 'ai', label: 'Session titles and day summaries', words: 'generate digests headlines chain input budget tokens thinking' },
  { page: 'ai', label: 'Week and month summaries', words: 'range summary provider this week digest' },
  { page: 'ai', label: 'Article points and story cards', words: 'feed ai reader rss distil summaries' },
  { page: 'ai', label: 'Run the local model', words: 'start stop turn off on free memory ram server' },
  { page: 'ai', label: 'Give way when the Mac is busy', words: 'local model pause slow priority load resume' },
  { page: 'ai', label: 'Thinks first', words: 'local model thinking reasoning slower background' },
  { page: 'ai', label: 'What it can do', words: 'local model context window tokens tools structured json server engine' },
  { page: 'ai', label: 'Models on this Mac', words: 'local models available loaded size ollama lm studio mlx' },
  { page: 'ai', label: 'See what AI is doing', words: 'ai runs recent requests telemetry log running now purge cache' },
  { page: 'accounts', label: 'Claude Code', words: 'connections cli subscription plan usage limits status line' },
  { page: 'accounts', label: 'Local model', words: 'connections ollama lm studio mlx local server endpoint address' },
  { page: 'accounts', label: 'Add an AI', words: 'connections api key claude anthropic openai azure login provider' },
  { page: 'accounts', label: 'GitHub', words: 'token repos code account' },
  { page: 'accounts', label: 'Use these AI sign-ins on your phone', words: 'desktop login transfer code copy iphone ipad move' },
  { page: 'accounts', label: 'Bring AI sign-ins from your Mac', words: 'desktop login transfer code paste import iphone ipad' },
  { page: 'space_profiles', label: 'Add profile', words: 'thinking space profiles workspace windows spaces work chrome open in new window' },
  { page: 'folder', label: 'Folder', words: 'thinking space folder vault switch select change choose' },
  { page: 'folder', label: 'Hidden folders', words: 'show left out hide search explorer exclude ignore skip index folder code backup venv node_modules slow large' },
  { page: 'folder', label: 'Read the folder again', words: 'sync vault now refresh index' },
  { page: 'folder', label: 'Auto-commit and push', words: 'git github commit push backup snapshot automatic' },
  { page: 'advanced', label: 'Rebuild the search index', words: 'clear cache index reset rebuild indexeddb resync missing results' },
  { page: 'advanced', label: 'Fix drawing glitches', words: 'clear gpu cache render graphics shader blank' },
  { page: 'advanced', label: 'Add missing note IDs', words: 'index uuid faster indexing' },
  { page: 'this_mac', label: 'Keep working with the lid closed', words: 'laptop awake sleep power battery close mac caffeinate' },
  { page: 'this_mac', label: 'Make room before the memory is full', words: 'memory guard ram crash swap large job' },
  { page: 'this_mac', label: 'Local model', words: 'llm mlx ollama link folder start stop' },
  { page: 'this_mac', label: 'Bring stopped sessions back', words: 'claude code restart crash resume limit watcher iterm' },
  { page: 'this_mac', label: 'Renew the apps before they run out', words: 'iphone ipad certificate profile signing expire seven days xcode' },
  { page: 'this_mac', label: 'Telegram, when something fails', words: 'message bot notify alert' },
  { page: 'this_mac', label: 'Check every six hours that all this runs', words: 'health heartbeat status background schedule launchd' },
  { page: 'advanced', label: 'Read the folder again at set times', words: 'vault sync scheduler schedule times' },
  { page: 'advanced', label: 'Repair note properties', words: 'auto-heal yaml fields repair wiki links flags' },
  { page: 'advanced', label: 'Debug console', words: 'logs errors developer' },
  { page: 'advanced', label: 'Show console warnings', words: 'devtools logs debug' },
  { page: 'advanced', label: 'Change the app itself', words: 'developer edit mode source build' },
  { page: 'advanced', label: 'Reset this device', words: 'clear cache sign out start over' },
  { page: 'example_tabs', label: 'Build your own', words: 'personal tab make ai agent tracker dashboard guide starter' },
  { page: 'about', label: 'Version', words: 'versions about build electron' },
  { page: 'about', label: 'Name and icon', words: 'rename app name logo dock home screen' },
]

function foldBlock(text: string): string {
  return text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
}

/** The part of Accounts with the tabs' own keys: one place, so one answer, found by the words of every tab that has any. */
export function tabAccountsSearchEntryBlock(tabs: ReadonlyArray<{ label: string; description?: string; accounts?: unknown }>): SettingsSearchEntryBlock[] {
  const own = tabs.filter(tab => tab.accounts)
  if (own.length === 0) return []
  return [{ page: 'accounts', label: 'Used by your tabs', words: `${own.map(tab => `${tab.label} ${tab.description ?? ''}`).join(' ')} key secret login password sign-in` }]
}

/**
 * The entries that match every word of `query`, best first: a match on the row's own
 * words before one on its other words. `extra` adds entries (each personal tab's page).
 */
export function searchSettingsBlock(query: string, extra: SettingsSearchEntryBlock[] = []): SettingsSearchEntryBlock[] {
  const words = foldBlock(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const scored: Array<{ entry: SettingsSearchEntryBlock; score: number }> = []
  for (const entry of [...SETTINGS_SEARCH_ENTRIES_BLOCK, ...extra]) {
    const label = foldBlock(entry.label)
    const all = `${label} ${foldBlock(entry.words ?? '')}`
    if (!words.every(word => all.includes(word))) continue
    const score = words.filter(word => label.includes(word)).length * 2 + (label.startsWith(words[0]) ? 1 : 0)
    scored.push({ entry, score })
  }
  return scored.sort((a, b) => b.score - a.score).map(item => item.entry)
}

/** After a search opens a page: bring the chosen row into view and light it for a moment. */
export function lightSettingsRowBlock(root: ParentNode, label: string): void {
  const escaped = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(label) : label.replace(/"/g, '\\"')
  const row = root.querySelector<HTMLElement>(`[data-settings-label="${escaped}"]`)
    ?? root.querySelector<HTMLElement>(`[data-settings-heading="${escaped}"]`)
  if (!row) return
  // In a fold (SettingsFoldRowBlock): open it first, or there is nothing to scroll to.
  const fold = row.closest<HTMLElement>('[hidden]')?.previousElementSibling
  if (fold instanceof HTMLElement && fold.dataset.settingsFold !== undefined) {
    fold.click()
    window.requestAnimationFrame(() => lightSettingsRowBlock(root, label))
    return
  }
  row.scrollIntoView({ block: 'center', behavior: 'smooth' })
  const marks = ['ring-2', 'ring-inset', 'ring-ring', 'rounded-control']
  row.classList.add(...marks)
  window.setTimeout(() => row.classList.remove(...marks), 1600)
}
