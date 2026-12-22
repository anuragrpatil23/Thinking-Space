import { collectPersonalTabsBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'
import { areSampleTabsShownBlock } from '@/services/lego_blocks/units/sampleTabsSettingBlock'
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
//   personal_extension/starter-tabs/<id>/tab.tsx   the sample tabs that ship with the app: what
//                                                  an agent copies from, not part of anyone's
//                                                  app. Shown by the dev server, and in the
//                                                  installed app only when Settings → Developer →
//                                                  "Show sample tabs" is on
//                                                  (sampleTabsSettingBlock.ts).
//
// Only each tab's small `tab.tsx` is loaded here; its page is fetched when the
// tab is opened (docs/contracts/STARTUP-PERFORMANCE.md). When a folder is
// missing its glob matches nothing and there are simply no tabs.

const OWN_TAB_MODULES = import.meta.glob('../../../personal_extension/my-tabs/*/tab.{ts,tsx}', { eager: true })
const PRIVATE_TAB_MODULES = import.meta.glob('../../../personal_extension/thinkingspace-personal/tabs/*/tab.{ts,tsx}', { eager: true })
const PRIVATE_OLDER_TAB_MODULES = import.meta.glob('../../../personal_extension/thinkingspace-personal/*.tab.{ts,tsx}', { eager: true })
const SAMPLE_TAB_MODULES = import.meta.glob('../../../personal_extension/starter-tabs/*/tab.{ts,tsx}', { eager: true })

const collected = collectPersonalTabsBlock({ ...(areSampleTabsShownBlock() ? SAMPLE_TAB_MODULES : {}), ...OWN_TAB_MODULES, ...PRIVATE_TAB_MODULES, ...(IS_STATIC_WEB_BUILD_BLOCK ? {} : PRIVATE_OLDER_TAB_MODULES) })

// Each tab's declared data folders are known from here on: the file functions
// check against them, and the unindexed ones are left out of the vault index.
// This runs when the app shell loads, before the first vault sync.
for (const tab of collected.tabs) {
  registerTabDataFoldersBlock(tab.id, tab.dataFolders)
  for (const from of tab.formerAddresses ?? []) registerMovedAddressBlock(from, personalTabRouteBlock(tab.id))
  if (tab.feedAddress) registerFeedAddressBlock(tab.feedAddress)
}

/** Every usable tab, in list order. */
export const PERSONAL_TABS_BLOCK = collected.tabs

/** `tab.tsx` files that are present but could not be used, with why. */
export const PERSONAL_TAB_PROBLEMS_BLOCK = collected.problems
