// What each meaning in the icon store (appIconsBlock.ts) is for, and where a place is listed. Read by
// tests/appIcons.test.ts and the docs, never by a screen, so none of it reaches the app's bundle.
import type * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'

export type AppIconMeaningBlock = Exclude<keyof typeof APP_ICONS, 'AppIconBlock'>

/** When to use each one, in a line. Read by the test and the docs, not the app. */
export const APP_ICON_NOTES: Record<AppIconMeaningBlock, string> = {
  home: 'Home, in a list of places. The rail draws Home as the app\'s own picture (AppBrandGlyph), which is not a one-colour icon.',
  explorer: 'Thinking Space, the file list (/thinking-space), and its Settings page.',
  newNote: 'Start a new note (/new-thought).',
  organizer: 'The Thinking Organizer (/thinking-organizer).',
  reading: 'Reading: highlights and what is being read (/reading).',
  graph: 'The graph of the vault (/vault-graph).',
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
  picture: 'A picture file (a PNG, a photo).',
  pdf: 'A PDF.',
  book: 'A book to read (an EPUB).',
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
  settings: { route: '/settings' },
  projects: { settingsPage: 'projects' },
  feed: { settingsPage: 'rss' },
  activity: { settingsPage: 'ai_activity' },
}
