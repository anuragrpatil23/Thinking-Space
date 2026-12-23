import type { TabCommandBlock } from '../../src/services/lego_blocks/units/tabCommandBlock'

/** Each tab's `command.ts`. Empty here on purpose: the tabs are in repositories most checkouts do not have, so scripts/bundle-cli.mjs writes this list as it bundles. */
export const TAB_COMMANDS: readonly TabCommandBlock[] = []
