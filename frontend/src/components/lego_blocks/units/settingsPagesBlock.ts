import type { ComponentType } from 'react'
import {
  Activity, BookOpen, Code2, Eye, FileText, FolderOpen, FolderTree, Home, Info, PanelLeft, Plug, Rss, Sparkles, RefreshCw,
} from 'lucide-react'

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
  | 'google_docs_sheets'
  | 'ai'
  | 'ai_connections'
  | 'webull'
  | 'si_research'
  | 'vault'
  | 'sync'
  | 'developer'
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

export type SettingsToneBlock = 'blue' | 'violet' | 'pink' | 'orange' | 'green' | 'teal' | 'red' | 'grey'

export interface SettingsPageGroupBlock {
  heading: string
  pages: SettingsPageBlock[]
}

/** The groups of the sidebar, in order. "Your tabs" is put together from the tabs themselves. */
export const SETTINGS_PAGE_GROUPS_BLOCK: SettingsPageGroupBlock[] = [
  {
    heading: 'Look and feel',
    pages: [
      { id: 'appearance', label: 'Appearance', icon: Eye, tone: 'violet', description: 'How the app looks.' },
      { id: 'writing', label: 'Writing and reading', icon: BookOpen, tone: 'pink', description: 'How a document is drawn while you read and write. None of these change the file.' },
      { id: 'home', label: 'Home', icon: Home, tone: 'orange', description: 'What Home opens on, and what is on it.' },
      { id: 'navigation', label: 'Side rail', icon: PanelLeft, tone: 'grey', description: 'The icons down the left edge of the window.' },
      { id: 'explorer', label: 'Explorer', icon: FolderTree, tone: 'green', description: 'The file list of Thinking Space.' },
    ],
  },
  {
    heading: 'Your work',
    pages: [
      { id: 'projects', label: 'Projects', icon: FolderOpen, tone: 'blue', description: 'What you are working on, defined once. A project’s folders are how a session finds it, so the activity views, the organizer and the canvas all read the same list.' },
      { id: 'ai_activity', label: 'Activity', icon: Activity, tone: 'teal', description: 'Where AI sessions come from, how your days are drawn, and which files are left out.' },
      { id: 'rss', label: 'Feeds', icon: Rss, tone: 'red', description: 'RSS and Atom feeds, read in the Feed.' },
      { id: 'google_docs_sheets', label: 'Google Docs and Sheets', icon: FileText, tone: 'blue', description: 'Docs and Sheets open from the in-app Google view with no setup: sign in once inside a document. The client ID is only for Pick from Drive.' },
    ],
  },
  {
    heading: 'AI',
    pages: [
      { id: 'ai', label: 'AI models', icon: Sparkles, tone: 'violet', description: 'Which AI does the work.' },
      { id: 'ai_connections', label: 'AI connections', icon: Plug, tone: 'grey', description: 'How the app reaches each AI, and what ran lately.' },
    ],
  },
  {
    heading: 'This device',
    pages: [
      { id: 'vault', label: 'Thinking Space folder', icon: FolderOpen, tone: 'blue', description: 'The folder this app reads and writes.' },
      { id: 'sync', label: 'Sync and index', icon: RefreshCw, tone: 'green', description: 'When the vault is read again, and the search index the app can always rebuild.' },
      { id: 'developer', label: 'Developer', icon: Code2, tone: 'grey', description: 'For changing Thinking Space itself.' },
      { id: 'about', label: 'About', icon: Info, tone: 'grey', description: 'Which version this is.' },
    ],
  },
]

/** Pages of the owner's own tabs that are not personal tabs yet; they sit under "Your tabs". */
export const SETTINGS_PRIVATE_PAGES_BLOCK: Array<{ id: Extract<SettingsPageId, 'webull' | 'si_research'>; label: string }> = [
  { id: 'webull', label: 'Webull' },
  { id: 'si_research', label: 'si-research' },
]

/** Old page ids (and old spellings) → the page their settings are on now. */
const SETTINGS_PAGE_ALIASES_BLOCK: Record<string, SettingsPageId> = {
  theme: 'appearance',
  moon_scene: 'home',
  web_bookmarks: 'home',
  activity: 'ai_activity',
  'google-docs-sheets': 'google_docs_sheets',
  scheduler: 'sync',
  cache: 'sync',
  workspace_profiles: 'vault',
}

const ALL_PAGE_IDS_BLOCK = new Set<string>([
  'profile',
  ...SETTINGS_PAGE_GROUPS_BLOCK.flatMap(group => group.pages.map(page => page.id)),
  ...SETTINGS_PRIVATE_PAGES_BLOCK.map(page => page.id),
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
  if (id === 'profile') return { id: 'profile', label: 'Profile', icon: Eye, tone: 'violet', description: 'Who you are to the app, kept in your Thinking Space folder (.thinking-space/profile.json), so every device has it.' }
  for (const group of SETTINGS_PAGE_GROUPS_BLOCK) {
    const page = group.pages.find(candidate => candidate.id === id)
    if (page) return page
  }
  return undefined
}
