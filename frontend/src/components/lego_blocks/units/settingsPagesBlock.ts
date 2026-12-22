import type { ComponentType } from 'react'
import {
  AppWindow, BookOpen, HardDrive, Eye, Info, KeyRound, PanelLeft, Sparkles, UserRound, Wrench,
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
  | 'advanced'
  | 'about'

export type SettingsPageRefBlock = SettingsPageId | `tab:${string}`

export interface SettingsPageBlock {
  id: SettingsPageId
  label: string
  /** The page's line under its title. */
  description: string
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
      { id: 'appearance', label: 'Appearance', icon: Eye, tone: 'violet', description: 'How the app looks.' },
      { id: 'writing', label: 'Writing and reading', icon: BookOpen, tone: 'fuchsia', description: 'How a document is drawn while you read and write. None of these change the file.' },
      { id: 'home', label: 'Home', icon: APP_ICONS.home, tone: 'orange', description: 'What Home opens on, and what is on it.' },
      { id: 'navigation', label: 'Side rail', icon: PanelLeft, tone: 'slate', description: 'The icons down the left edge of the window.' },
      { id: 'explorer', label: 'Explorer', icon: APP_ICONS.explorer, tone: 'lime', description: 'The file list of Thinking Space.' },
    ],
  },
  {
    heading: 'Your work',
    pages: [
      { id: 'projects', label: 'Projects', icon: APP_ICONS.projects, tone: 'blue', description: 'What you are working on, defined once. A project’s folders are how a session finds it, so the activity views, the organizer and the canvas all read the same list.' },
      { id: 'ai_activity', label: 'Activity', icon: APP_ICONS.activity, tone: 'teal', description: 'Where AI sessions come from, how your days are drawn, and which files are left out.' },
      { id: 'rss', label: 'Feeds', icon: APP_ICONS.feed, tone: 'rose', description: 'RSS and Atom feeds, read in the Feed.' },
      { id: 'ai', label: 'AI', icon: Sparkles, tone: 'violet', description: 'Which AI does the work.' },
      { id: 'accounts', label: 'Accounts', icon: KeyRound, tone: 'blue', description: 'Who the app is signed in to.' },
    ],
  },
  {
    heading: 'This device',
    pages: [
      { id: 'space_profiles', label: 'Thinking Space profiles', icon: AppWindow, tone: 'fuchsia', description: 'Each profile has its own folder, window, search and sign-ins.' },
      { id: 'folder', label: 'Folder and sync', icon: HardDrive, tone: 'indigo', description: 'The folder this app reads and writes.' },
      { id: 'advanced', label: 'Advanced', icon: Wrench, tone: 'slate', description: 'Repairs, and changing Thinking Space itself.' },
      { id: 'about', label: 'About', icon: Info, tone: 'slate', description: 'Which version this is.' },
    ],
  },
]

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
  if (id === 'profile') return { id: 'profile', label: 'About you', icon: UserRound, tone: 'violet', description: 'Who you are to the app, kept in your Thinking Space folder (.thinking-space/profile.json), so every device has it.' }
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
  { page: 'profile', label: 'Profile symbol', words: 'avatar initial letter' },
  { page: 'profile', label: 'AI memories', words: 'remember facts about me' },
  { page: 'appearance', label: 'Theme', words: 'chrome theme classic kraft ink moon skin look' },
  { page: 'appearance', label: 'Light or dark', words: 'overall color colour mode dark mode night auto' },
  { page: 'appearance', label: 'Colour', words: 'selection colour color selected item accent highlight caret' },
  { page: 'appearance', label: 'Write dates and numbers', words: 'region locale format india date number' },
  { page: 'writing', label: 'Font', words: 'document font family sans serif mono typewriter typeface' },
  { page: 'writing', label: 'Text size', words: 'font size bigger smaller px zoom' },
  { page: 'writing', label: 'Live preview', words: 'markdown editor syntax hiding raw' },
  { page: 'writing', label: 'Show every space', words: 'preserve spaces view mode whitespace' },
  { page: 'writing', label: 'Show every line break', words: 'preserve new lines soft line breaks' },
  { page: 'writing', label: 'Keep the screen on', words: 'awake dim sleep reading display' },
  { page: 'home', label: 'Opens on', words: 'home page dashboard canvas start' },
  { page: 'home', label: 'Daily insight and memorization tiles', words: 'home dashboard highlights insights memorized' },
  { page: 'home', label: 'Idle animation rotation', words: 'moon scene sprites astronaut clawd animation' },
  { page: 'home', label: 'Scheduled messages', words: 'moon scene speech bubble message' },
  { page: 'home', label: 'Web card sites', words: 'web bookmarks websites sites groups login' },
  { page: 'navigation', label: 'Show names under the icons', words: 'side rail navigation labels sidebar' },
  { page: 'navigation', label: 'Home glyph', words: 'side rail icon home' },
  { page: 'navigation', label: 'Home position', words: 'side rail top bottom' },
  { page: 'navigation', label: 'Main rail', words: 'side rail order hide reorder pages icons shortcuts' },
  { page: 'explorer', label: 'Icon style', words: 'explorer outline filled file tree' },
  { page: 'explorer', label: "Number the open folder's items", words: 'explorer numbers count' },
  { page: 'explorer', label: 'Folder colours', words: 'folder color rules explorer' },
  { page: 'projects', label: 'Projects', words: 'project folders aliases kind' },
  { page: 'projects', label: 'Detected projects', words: 'found sessions mapping working directory' },
  { page: 'ai_activity', label: 'Native session stores', words: 'claude codex transcripts jsonl sources' },
  { page: 'ai_activity', label: 'Vault transcript folders', words: 'raw sessions prefixes sources' },
  { page: 'ai_activity', label: 'Agent sessions', words: 'spawned-by spawned launchers agents' },
  { page: 'ai_activity', label: 'Group by 3-day sets instead of weeks', words: 'set mode rhythm experimental' },
  { page: 'ai_activity', label: 'Show day numbers in the heatmap', words: 'calendar view heatmap' },
  { page: 'ai_activity', label: 'Color days by kind of work', words: 'work mix rings hours focused usable' },
  { page: 'ai_activity', label: 'Generate titles and summaries with AI', words: 'ai titles day summaries digests headlines' },
  { page: 'ai_activity', label: 'Range summary provider', words: 'this week summary claude cli local' },
  { page: 'ai_activity', label: 'Claude Code reset day', words: 'weekly quota reset plan usage' },
  { page: 'ai_activity', label: 'Files left out of activity', words: 'ignored paths file activity exclude' },
  { page: 'rss', label: 'Feeds', words: 'rss atom feed url subscribe' },
  { page: 'rss', label: 'Feed groups', words: 'rss groups' },
  { page: 'rss', label: 'Global preset tags', words: 'rss tags chips' },
  { page: 'rss', label: 'Article retention', words: 'rss keep purge days delete old' },
  { page: 'ai', label: 'Default', words: 'ai model provider claude codex ollama chat writing' },
  { page: 'ai', label: 'Background tasks provider', words: 'ai background model thinking' },
  { page: 'accounts', label: 'Connections', words: 'ai ollama local server endpoint api key login' },
  { page: 'accounts', label: 'GitHub', words: 'token repos code account' },
  { page: 'accounts', label: 'Google Drive', words: 'google drive pick connect account oauth client docs sheets picker sign-in' },
  { page: 'accounts', label: 'Recent requests', words: 'ai log telemetry tokens' },
  { page: 'accounts', label: 'Desktop login transfer code', words: 'ai login iphone ipad move' },
  { page: 'accounts', label: 'Check again', words: 'ai providers refresh signed in' },
  { page: 'folder', label: 'Switch Thinking Space', words: 'vault folder select change choose' },
  { page: 'space_profiles', label: 'Profiles', words: 'workspace profiles windows spaces work chrome add profile open in new window' },
  { page: 'advanced', label: 'Vault Sync', words: 'scheduler schedule sync times rebuild' },
  { page: 'advanced', label: 'Add Thinking Space UUIDs', words: 'index uuid faster indexing' },
  { page: 'advanced', label: 'Clear cache', words: 'index cache reset rebuild indexeddb resync' },
  { page: 'advanced', label: 'Clear GPU cache', words: 'render glitches shader' },
  { page: 'advanced', label: 'Auto-heal YAML fields during sync', words: 'yaml repair wiki links flags' },
  { page: 'advanced', label: 'Show console warnings', words: 'devtools logs debug' },
  { page: 'advanced', label: 'Show sample tabs', words: 'starter tabs examples personal tabs' },
  { page: 'about', label: 'Versions', words: 'version about build' },
]

function foldBlock(text: string): string {
  return text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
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
  row.scrollIntoView({ block: 'center', behavior: 'smooth' })
  const marks = ['ring-2', 'ring-inset', 'ring-ring', 'rounded-control']
  row.classList.add(...marks)
  window.setTimeout(() => row.classList.remove(...marks), 1600)
}
