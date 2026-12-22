// THE ICON STORE: one icon for each thing the app names, so a place, a kind of thing or a common
// action looks the same wherever it is drawn (the rail, ⌘K, Settings, a tab). Change an icon here
// and everywhere follows.
//
//   import { APP_ICONS } from '@/components/kit'      (a personal tab)
//   <IconButtonBlock icon={APP_ICONS.delete} label="Delete" … />
//
// It is not a fence. Anyone may import any lucide icon, or draw their own, for a meaning that is not
// here. When a new meaning is likely to be shared (a second screen will name the same thing), add it
// here in one line, with its note in APP_ICON_NOTES. tests/appIcons.test.ts fails when a place in the
// store is drawn on the rail, ⌘K or Settings with another icon, or when two meanings share one icon
// without a note saying why.
//
// Plain data only: a meaning → a component. The notes and the addresses are separate exports that
// only the test and the docs read, so the app's bundle carries the icons and nothing else.
import type { ComponentType } from 'react'
import {
  Activity,
  ArrowUpRight,
  ChevronLeft,
  CircleAlert,
  CircleCheck,
  Compass,
  Copy,
  ExternalLink,
  File,
  FileText,
  Folder,
  FolderOpen,
  FolderTree,
  Highlighter,
  House,
  LibraryBig,
  Link2,
  ListChecks,
  Loader2,
  Maximize2,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Rss,
  Search,
  Settings,
  Share2,
  SlidersHorizontal,
  Sparkles,
  SquareTerminal,
  Trash2,
  TriangleAlert,
  Waypoints,
  X,
} from 'lucide-react'
import ExcalidrawIconBlock from '@/components/lego_blocks/units/ExcalidrawIconBlock'
import { NewNoteNavIcon, OrganizerNavIcon, ToolsNavIcon } from '@/components/lego_blocks/units/appShellNavIconsBlock'

/** What the store holds: anything drawn from a `className`, as lucide icons are. */
export type AppIconBlock = ComponentType<{ className?: string }>

export const APP_ICONS = {
  // ── Places ──
  home: House,
  explorer: Compass,
  newNote: NewNoteNavIcon,
  organizer: OrganizerNavIcon,
  reading: LibraryBig,
  graph: Waypoints,
  tools: ToolsNavIcon,
  settings: Settings,
  search: Search,
  projects: FolderTree,
  feed: Rss,
  activity: Activity,

  // ── Kinds of thing ──
  note: FileText,
  link: Link2,
  file: File,
  folder: Folder,
  folderOpen: FolderOpen,
  drawing: ExcalidrawIconBlock,
  highlight: Highlighter,
  task: ListChecks,
  session: SquareTerminal,
  ai: Sparkles,

  // ── Actions ──
  add: Plus,
  close: X,
  delete: Trash2,
  copy: Copy,
  edit: Pencil,
  share: Share2,
  more: MoreHorizontal,
  expand: Maximize2,
  openHere: ArrowUpRight,
  openOutside: ExternalLink,
  refresh: RefreshCw,
  back: ChevronLeft,
  options: SlidersHorizontal,

  // ── States ──
  loading: Loader2,
  done: CircleCheck,
  warning: TriangleAlert,
  error: CircleAlert,
} as const satisfies Record<string, AppIconBlock>

export type AppIconMeaningBlock = keyof typeof APP_ICONS

/** When to use each one, in a line. Read by the test and the docs, not the app. */
export const APP_ICON_NOTES: Record<AppIconMeaningBlock, string> = {
  home: 'Home, in a list of places. The rail draws Home as the app\'s own picture (AppBrandGlyph), which is not a one-colour icon.',
  explorer: 'Thinking Space, the file list (/thinking-space), and its Settings page.',
  newNote: 'Start a new note (/new-thought).',
  organizer: 'The Thinking Organizer (/thinking-organizer).',
  reading: 'Reading: highlights and what is being read (/reading).',
  graph: 'The graph of the vault (/vault-graph).',
  tools: 'The Tools page (/tools).',
  settings: 'Opens Settings. For options of the view in front of you, `options`.',
  search: 'Search, and the ⌘K jump-to box.',
  projects: 'Projects, and a program in the organizer.',
  feed: 'Feeds (RSS and Atom) and the Feed.',
  activity: 'What AI sessions did, day by day.',
  note: 'A note (a markdown file).',
  link: 'A saved web address (a .url file).',
  file: 'Any other file; a colour says which kind (PDF red, EPUB amber).',
  folder: 'A folder, closed.',
  folderOpen: 'A folder, open; and "choose a folder".',
  drawing: 'A drawing (an Excalidraw file).',
  highlight: 'A highlight in something read.',
  task: 'A task.',
  session: 'An AI agent\'s terminal session.',
  ai: 'Something AI does or suggests.',
  add: 'Add one more, or make a new one, here.',
  close: 'Close, or take off this view (it deletes nothing).',
  delete: 'Delete for good (ask first).',
  copy: 'Copy to the clipboard, or make a copy.',
  edit: 'Edit, rename.',
  share: 'Share with someone or another app.',
  more: 'More actions, in a menu.',
  expand: 'Make it fill the window.',
  openHere: 'Open it as its own page in the app.',
  openOutside: 'Open it outside the app (the browser, another app).',
  refresh: 'Fetch or read it again; reload; try again.',
  back: 'Back to where you came from (HIG: a chevron).',
  options: 'Options for the view in front of you. To open Settings, `settings`.',
  loading: 'Working (spins).',
  done: 'Done, it worked.',
  warning: 'Look at this; something may be wrong.',
  error: 'It failed.',
}

/**
 * The addresses each place answers to: its route (the rail, ⌘K, the phone drawer) and its Settings page
 * id. The test checks every entry found at one of these is drawn with that place's icon.
 */
export const APP_ICON_PLACES: Partial<Record<AppIconMeaningBlock, { route?: string; settingsPage?: string }>> = {
  home: { route: '/', settingsPage: 'home' },
  explorer: { route: '/thinking-space', settingsPage: 'explorer' },
  newNote: { route: '/new-thought' },
  organizer: { route: '/thinking-organizer' },
  reading: { route: '/reading' },
  graph: { route: '/vault-graph' },
  tools: { route: '/tools' },
  settings: { route: '/settings' },
  projects: { settingsPage: 'projects' },
  feed: { settingsPage: 'rss' },
  activity: { settingsPage: 'ai_activity' },
}
