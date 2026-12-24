import type { ComponentType } from 'react'
import type { BackgroundSyncBlock } from '@/services/lego_blocks/units/backgroundSyncBlock'
import type { ExampleTabBlock } from '@/services/lego_blocks/units/exampleTabBlock'
import type { TabFindReaderBlock } from '@/services/lego_blocks/units/tabFindBlock'
import { checkTabDataFoldersBlock, type TabDataFolderBlock } from '@/services/lego_blocks/units/tabDataFoldersBlock'

// What a personal tab says about itself, and how the app reads those
// statements. A tab is one folder; its `tab.tsx` default-exports the result of
// `definePersonalTab`. The app finds every such file by itself
// (personalTabsBlock.ts): nothing in the app's own code is edited to add a tab.
//
// This file is the pure half (no file discovery), so it can be tested.

/** What a tab's widget is given. */
export interface TabWidgetPropsBlock {
  /** Its card's size on Home, in the canvas's own pixels. */
  width: number
  height: number
  /** Opens the tab, at a place as it keeps it with useTabPlaceBlock; without one, as it was left. */
  openTab: (place?: unknown) => void
}

/** A small live card the tab offers for Home. */
export interface TabWidgetBlock {
  /** Lowercase words joined by dashes. It is written into the person's canvas: never change it. */
  id: string
  /** What it shows: "To water today". */
  name: string
  /** One short line for the window it is added from. */
  says: string
  /** The size it starts with. */
  size: { w: number; h: number }
  /** The smallest it can be made. Default 160 by 120. */
  minSize?: { w: number; h: number }
  /** `() => import('./…WidgetBlock')`: fetched when its card is first seen. */
  load: () => Promise<{ default: ComponentType<TabWidgetPropsBlock> }>
}

export interface PersonalTabManifestBlock {
  /** Lowercase words joined by dashes. Also the tab's address, its data folder and its folder's name. */
  id: string
  /** The name under its icon in the side rail, and in ⌘K. One or two words. The person may change it and the icon in Settings. */
  label: string
  /** A lucide-react icon. Needed unless `iconText` is given. */
  icon?: ComponentType<{ className?: string }>
  /** One to three letters or an emoji, drawn in the rail instead of an icon: `f9`. */
  iconText?: string
  /** One sentence saying what the tab is for. */
  description?: string
  /** `() => import('./SomethingTabOrch')`: the page, fetched when the tab is first opened. */
  load: () => Promise<{ default: ComponentType }>
  /**
   * Lower numbers come first in the list; ties go by label. Default 100. Below 0, the tab sits near
   * the top of the rail, right after New Note, instead of after the app's own pages.
   */
  order?: number
  /**
   * `() => import('./…SettingsOrch')`: the tab's page in Settings, under "Your tabs", for
   * choices made once (which account, how often, a goal). A key or a sign-in goes in `accounts`. Built from SettingsGroupBlock and
   * SettingsRowBlock, keeping its choices with useTabSettingsBlock. Leave it out when the tab has none.
   */
  settings?: () => Promise<{ default: ComponentType }>
  /** The rows of that page, for Settings' search: each `label` as the row has it, and other `words` a person may type. */
  settingsRows?: ReadonlyArray<{ label: string; words?: string }>
  /**
   * `() => import('./…AccountsOrch')`: the keys and sign-ins the tab needs, as rows
   * (ConnectionRowBlock or SettingsRowBlock, no SettingsGroupBlock around them). They show on
   * Settings ▸ Accounts under "Used by your tabs", so every secret in the app is in one place.
   * The rows open their own sheet. Leave it out when the tab signs in to nothing.
   */
  accounts?: () => Promise<{ default: ComponentType }>
  /**
   * `() => import('./somethingSyncOrch')`: a file whose default export is the tab's defineTabSyncOrch.
   * The desktop app then fetches what is due even while the tab is closed, and Settings has a
   * switch for it. Leave it out when the tab fetches nothing.
   */
  sync?: () => Promise<{ default: BackgroundSyncBlock }>
  /**
   * `() => import('./findSomethingOrch')`: a file whose default export answers with the things the
   * tab holds, so ⌘K finds them by their words and opens them in their place. It is fetched at the
   * first letter typed there, so it imports what reads the things and never the tab's page.
   */
  find?: () => Promise<{ default: TabFindReaderBlock }>
  /**
   * Small live cards of the tab for Home, which the person adds with "Add widget…" on the canvas.
   * One shows a glance and opens the tab; it reads what the tab reads, with no timer of its own.
   */
  widgets?: readonly TabWidgetBlock[]
  /**
   * Vault folders the tab keeps files in, besides its own `personal-tabs/<id>`.
   * The kit's file functions (listTabFilesOrch, moveTabFileOrch…) work only
   * inside these. `indexed: false` keeps a folder out of search and the graph,
   * for files that are data, not notes (statements, receipts, PDFs).
   */
  dataFolders?: TabDataFolderBlock[]
  /**
   * Only for a tab in `example-tabs/`: whom it is for and its made-up files, for the gallery in
   * Settings ▸ Your tabs. An example is on the rail only for someone who pressed Try it there.
   */
  example?: ExampleTabBlock
  /**
   * Keep the page loaded while another one is in front, so coming back shows it as it was, at
   * once. It costs memory for as long as the app is open: only for a tab that is slow to open.
   */
  keepMounted?: boolean
  /** Addresses this page had before, such as `/old-name`: links and the saved rail order that use them still work. */
  formerAddresses?: string[]
  /** For a tab whose name and icon were once kept in the app's preferences file: what they were called there. */
  formerNameSettings?: { label: string; iconText: string }
  /** The tab shows the Feed itself, at this address inside it: links to the Feed then open there instead of on the app's page. */
  feedAddress?: string
}

export interface PersonalTabProblemBlock {
  /** The `tab.tsx` that could not be used. */
  path: string
  reason: string
}

const TAB_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,39}$/

/** Declare a tab. Returns its argument; exists so the shape is checked where the tab is written. */
export function definePersonalTabBlock(manifest: PersonalTabManifestBlock): PersonalTabManifestBlock {
  return manifest
}

/** The address a tab is shown at. */
export function personalTabRouteBlock(id: string): string {
  return `/tab/${id}`
}

/** The address of a place in a tab, as the tab keeps it with useTabPlaceBlock. */
export function personalTabPlaceRouteBlock(id: string, place: unknown): string {
  return `${personalTabRouteBlock(id)}?${new URLSearchParams({ place: JSON.stringify(place) })}`
}

/** Whether an address is some personal tab's. */
export function isPersonalTabRouteBlock(pathname: string): boolean {
  return /^\/tab\/[a-z0-9][a-z0-9-]*$/.test(pathname)
}

const isSize = (size: TabWidgetBlock['size'] | undefined) => typeof size?.w === 'number' && typeof size.h === 'number'
const isWidget = (widget: Partial<TabWidgetBlock> | null) => typeof widget?.id === 'string' && TAB_ID_PATTERN.test(widget.id)
  && typeof widget.name === 'string' && typeof widget.says === 'string' && typeof widget.load === 'function'
  && isSize(widget.size) && (widget.minSize === undefined || isSize(widget.minSize))

function checkManifest(value: unknown, folder: string): PersonalTabManifestBlock | string {
  if (!value || typeof value !== 'object') return 'tab.tsx must default-export definePersonalTab({ … }).'
  const manifest = value as Partial<PersonalTabManifestBlock>
  if (typeof manifest.id !== 'string' || !TAB_ID_PATTERN.test(manifest.id)) return 'The id must be lowercase letters, digits and dashes.'
  if (manifest.id !== folder) return `The id "${manifest.id}" must be the same as its folder's name, "${folder}".`
  if (typeof manifest.label !== 'string' || !manifest.label.trim()) return 'The tab needs a label.'
  if (manifest.iconText !== undefined && (typeof manifest.iconText !== 'string' || !/^\S{1,3}$/u.test(manifest.iconText))) return 'iconText, when given, is one to three letters or an emoji.'
  if (!manifest.iconText && typeof manifest.icon !== 'function' && (typeof manifest.icon !== 'object' || !manifest.icon)) return 'The tab needs an icon from lucide-react, or iconText.'
  if (typeof manifest.load !== 'function') return "The tab needs load: () => import('./…TabOrch')."
  if (manifest.settingsRows !== undefined && !(Array.isArray(manifest.settingsRows) && manifest.settings && manifest.settingsRows.every(row => typeof row?.label === 'string'))) return 'settingsRows, when given, is [{ label, words }] for the rows of the settings page.'
  if (manifest.settings !== undefined && typeof manifest.settings !== 'function') return "settings, when given, is () => import('./…SettingsOrch')."
  if (manifest.accounts !== undefined && typeof manifest.accounts !== 'function') return "accounts, when given, is () => import('./…AccountsOrch')."
  if (manifest.sync !== undefined && typeof manifest.sync !== 'function') return "sync, when given, is () => import('./…SyncOrch'), a file that default-exports defineTabSyncOrch({ … })."
  if (manifest.find !== undefined && typeof manifest.find !== 'function') return "find, when given, is () => import('./find…Orch'), a file whose default export answers with { items }."
  if (manifest.widgets !== undefined && !(Array.isArray(manifest.widgets) && manifest.widgets.every(isWidget) && new Set(manifest.widgets.map(widget => widget.id)).size === manifest.widgets.length)) return "widgets, when given, is [{ id, name, says, size: { w, h }, load: () => import('./…WidgetBlock') }], each with an id of its own."
  if (manifest.formerAddresses !== undefined && (!Array.isArray(manifest.formerAddresses) || manifest.formerAddresses.some(a => typeof a !== 'string' || !/^\/[a-z0-9/-]+$/.test(a)))) return 'formerAddresses, when given, is a list of addresses such as "/old-name".'
  if (manifest.feedAddress !== undefined && (typeof manifest.feedAddress !== 'string' || manifest.feedAddress.split('?')[0] !== personalTabRouteBlock(manifest.id))) return `feedAddress, when given, is an address inside the tab, starting "${personalTabRouteBlock(manifest.id)}".`
  if (manifest.example !== undefined && (typeof manifest.example?.who !== 'string' || !Array.isArray(manifest.example.uses) || manifest.example.uses.length === 0 || manifest.example.uses.some((use: unknown) => typeof (use as { what?: unknown })?.what !== 'string' || typeof (use as { how?: unknown })?.how !== 'string') || typeof manifest.example.files !== 'function' || !/^Example-tabs\/[^/]+$/.test(manifest.example.folder ?? ''))) return 'example, when given, is { who, uses: [{ what, how }, …], folder: "Example-tabs/…", files: () => import(\'./exampleFilesBlock\') }.'
  const folders = checkTabDataFoldersBlock(manifest.dataFolders)
  if (folders) return folders
  return manifest as PersonalTabManifestBlock
}

/**
 * Turn the modules found on disk into the list of tabs. A file that is not a
 * usable tab is reported and left out; it never stops the others, or the app.
 * `modules` maps each `…/<id>/tab.tsx` (or `…/<id>.tab.tsx`) path to what it exports.
 */
export function collectPersonalTabsBlock(modules: Record<string, unknown>): {
  tabs: PersonalTabManifestBlock[]
  problems: PersonalTabProblemBlock[]
} {
  const tabs: PersonalTabManifestBlock[] = []
  const problems: PersonalTabProblemBlock[] = []
  const seen = new Set<string>()
  for (const path of Object.keys(modules).sort()) {
    const [parent = '', file = ''] = path.split('/').slice(-2)
    const folder = /^(.+)\.tab\.tsx?$/.exec(file)?.[1] ?? parent
    const exported = (modules[path] as { default?: unknown } | null)?.default
    const checked = checkManifest(exported, folder)
    if (typeof checked === 'string') {
      problems.push({ path, reason: checked })
    } else if (seen.has(checked.id)) {
      problems.push({ path, reason: `Another tab already uses the id "${checked.id}".` })
    } else {
      seen.add(checked.id)
      tabs.push(checked)
    }
  }
  tabs.sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.label.localeCompare(b.label))
  return { tabs, problems }
}
