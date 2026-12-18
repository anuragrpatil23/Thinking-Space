import { isHiddenInStaticWebBuildBlock, isSettingsTabHiddenInStaticWebBuildBlock } from './staticWebBuildBlock'

// What a build leaves out of the rail, the routes, ⌘K and Settings. Two lists decide:
//  - the static web build's (staticWebBuildBlock: what cannot work in a browser page);
//  - the owner's own pages: Webull (F9), Reading (with AI Textbooks) and si-research are
//    one person's, so a build without the owner's private folder (anyone who clones the
//    repository and builds it) does not show them. Found on disk, as privatePersonalBlock
//    finds the folder's views; never a plain import (tests/privateFolderSeam.test.ts).

const OWNER_FOLDER_BLOCK = import.meta.glob('../../../personal_extension/thinkingspace-personal/index.ts')

/** Whether this build carries the owner's private folder. */
export const HAS_OWNER_FOLDER_BLOCK = Object.keys(OWNER_FOLDER_BLOCK).length > 0

/** Routes only the owner's build shows. */
export const OWNER_ONLY_ROUTES_BLOCK: ReadonlySet<string> = new Set(['/webull', '/reading', '/textbooks', '/si-research'])

const OWNER_ONLY_SETTINGS_TABS_BLOCK: ReadonlySet<string> = new Set(['webull', 'si_research'])

/** Whether `route` is left out of this build. `hasOwnerFolder` is passed in so this can be tested. */
export function isRouteHiddenBlock(route: string, hasOwnerFolder: boolean = HAS_OWNER_FOLDER_BLOCK): boolean {
  return isHiddenInStaticWebBuildBlock(route) || (!hasOwnerFolder && OWNER_ONLY_ROUTES_BLOCK.has(route))
}

/** Whether a Settings tab is left out of this build. */
export function isSettingsTabHiddenBlock(tabId: string, hasOwnerFolder: boolean = HAS_OWNER_FOLDER_BLOCK): boolean {
  return isSettingsTabHiddenInStaticWebBuildBlock(tabId) || (!hasOwnerFolder && OWNER_ONLY_SETTINGS_TABS_BLOCK.has(tabId))
}
