import { collectPersonalTabsBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'

// Finds the personal tabs present in this checkout. Two folders are looked in:
//
//   personal_extension/my-tabs/<id>/tab.tsx        the person's own tabs. The folder is their
//                                                  own git repository, ignored by this one,
//                                                  so app updates never touch it.
//   personal_extension/starter-tabs/<id>/tab.tsx   the examples that ship with the app, shown
//                                                  only by the dev server: they are what an
//                                                  agent copies from, not part of anyone's app.
//
// Only each tab's small `tab.tsx` is loaded here; its page is fetched when the
// tab is opened (docs/contracts/STARTUP-PERFORMANCE.md). When a folder is
// missing its glob matches nothing and there are simply no tabs.

const OWN_TAB_MODULES = import.meta.glob('../../../personal_extension/my-tabs/*/tab.{ts,tsx}', { eager: true })
const STARTER_TAB_MODULES = import.meta.env.DEV
  ? import.meta.glob('../../../personal_extension/starter-tabs/*/tab.{ts,tsx}', { eager: true })
  : {}

const collected = collectPersonalTabsBlock({ ...STARTER_TAB_MODULES, ...OWN_TAB_MODULES })

/** Every usable tab, in list order. */
export const PERSONAL_TABS_BLOCK = collected.tabs

/** `tab.tsx` files that are present but could not be used, with why. Shown on the Tools landing. */
export const PERSONAL_TAB_PROBLEMS_BLOCK = collected.problems
