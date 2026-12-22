import { collectPersonalTabsBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'
import { shownExampleTabsBlock } from '@/services/lego_blocks/units/exampleTabsShownBlock'
import { personalTabRouteBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'
import { IS_STATIC_WEB_BUILD_BLOCK } from '@/services/lego_blocks/units/staticWebBuildBlock'
import { registerFeedAddressBlock } from '@/services/lego_blocks/units/feedAddressBlock'
import { registerMovedAddressBlock } from '@/services/lego_blocks/units/movedAddressesBlock'
import { registerTabDataFoldersBlock } from '@/services/lego_blocks/units/tabDataFoldersBlock'

// Finds the personal tabs present in this checkout. Four places are looked in:
//
//   personal_extension/my-tabs/<id>/tab.tsx        the person's own tabs. The folder is their
//                                                  own git repository, ignored by this one,
//                                                  so app updates never touch it.
//   personal_extension/thinkingspace-personal/tabs/<id>/tab.tsx
//                                                  the owner's own tabs, kept in the private
//                                                  repository they already have, so they need
//                                                  no second one. Ignored by this one too.
//   personal_extension/thinkingspace-personal/<id>.tab.tsx
//                                                  the owner's tabs that are older than the kit:
//                                                  their code is the rest of that folder, so
//                                                  tabs:check does not hold them to the kit.
//                                                  A new tab is never one of these. The static
//                                                  web build leaves them out.
//   personal_extension/example-tabs/<id>/tab.tsx   the example tabs that ship with the app: whole
//                                                  tabs that show what one can be. One is
//                                                  on the rail only once the person pressed Try
//                                                  it in Settings ▸ Your tabs ▸ Example tabs
//                                                  (exampleTabsShownBlock.ts).
//
// Not looked in: personal_extension/reference-tabs/, small tabs an agent copies from. They are
// compiled and checked with the app and never listed in it (docs/personal-tabs/STARTERS.md).
//
// Only each tab's small `tab.tsx` is loaded here; its page is fetched when the
// tab is opened (docs/contracts/STARTUP-PERFORMANCE.md). When a folder is
// missing its glob matches nothing and there are simply no tabs.

const OWN_TAB_MODULES = import.meta.glob('../../../personal_extension/my-tabs/*/tab.{ts,tsx}', { eager: true })
const PRIVATE_TAB_MODULES = import.meta.glob('../../../personal_extension/thinkingspace-personal/tabs/*/tab.{ts,tsx}', { eager: true })
const PRIVATE_OLDER_TAB_MODULES = import.meta.glob('../../../personal_extension/thinkingspace-personal/*.tab.{ts,tsx}', { eager: true })
const EXAMPLE_TAB_MODULES = import.meta.glob('../../../personal_extension/example-tabs/*/tab.{ts,tsx}', { eager: true })

const examples = collectPersonalTabsBlock(EXAMPLE_TAB_MODULES)
const tried = new Set(shownExampleTabsBlock())
const triedModules = Object.fromEntries(Object.entries(EXAMPLE_TAB_MODULES).filter(([path]) => tried.has(path.split('/').slice(-2)[0])))

const collected = collectPersonalTabsBlock({ ...triedModules, ...OWN_TAB_MODULES, ...PRIVATE_TAB_MODULES, ...(IS_STATIC_WEB_BUILD_BLOCK ? {} : PRIVATE_OLDER_TAB_MODULES) })

// Each tab's declared data folders are known from here on: the file functions
// check against them, and the unindexed ones are left out of the vault index.
// This runs when the app shell loads, before the first vault sync.
for (const tab of collected.tabs) {
  registerTabDataFoldersBlock(tab.id, tab.dataFolders)
  for (const from of tab.formerAddresses ?? []) registerMovedAddressBlock(from, personalTabRouteBlock(tab.id))
  if (tab.feedAddress) registerFeedAddressBlock(tab.feedAddress)
}

/** The examples the app ships with, tried or not: for the gallery in Settings. */
export const EXAMPLE_TABS_BLOCK = examples.tabs.filter(tab => tab.example)

/** Every usable tab, in list order. */
export const PERSONAL_TABS_BLOCK = collected.tabs

/** `tab.tsx` files that are present but could not be used, with why. */
export const PERSONAL_TAB_PROBLEMS_BLOCK = collected.problems
