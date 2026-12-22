// `thinkspc settings ...` on this computer: where its files are, and what
// `--help` says. Kept apart from capabilityRunner.ts, which is long enough.

import * as os from 'node:os'
import * as path from 'node:path'
import { createSettingsToolsBlock } from '../../src/services/lego_blocks/integrations/settingsToolsBlock'
import { linkedFoldersFileBlock } from '../../src/services/lego_blocks/integrations/drawingCodeReposBlock'
import type { SettingsToolsBlock } from '../../src/services/lego_blocks/units/settingsCapabilityBlock'

/** THINKSPC_HOME stands in for the home folder, and the app's data folder in it, so a test touches no real setting. */
export function createSettingsTools(vaultRoot: string): SettingsToolsBlock {
  const other = process.env.THINKSPC_HOME
  return createSettingsToolsBlock({
    home: other ?? os.homedir(),
    userData: other ? path.join(other, 'Library', 'Application Support', 'thinking-space') : path.dirname(linkedFoldersFileBlock()),
    vaultRoot,
  })
}

export const SETTINGS_COMMAND_EXAMPLES: Record<string, string[]> = {
  'settings.list': ['thinkspc settings list', 'thinkspc settings list appearance', 'thinkspc settings list projects'],
  'settings.get': ['thinkspc settings get appearance.theme'],
  'settings.set': [
    'thinkspc settings set appearance.theme kraft',
    'thinkspc settings set feed.tags \'["to read","work"]\'',
    'thinkspc settings set home.sites --value-file sites.json',
    'thinkspc settings set writing.textSize 18 --profile Work',
  ],
}

type Field = { flag: string; required: boolean; note?: string }
const PROFILE: Field = { flag: 'profile', required: false, note: 'a workspace profile, by name or id; the first one when left out' }
const NAME: Field = { flag: 'name', required: true, note: 'as `settings list` writes it; the flag itself can be left out' }
export const SETTINGS_COMMAND_FIELDS: Record<string, Field[]> = {
  'settings.list': [{ flag: 'of', required: false, note: 'only names that start with this; the flag itself can be left out' }, PROFILE],
  'settings.get': [NAME, PROFILE],
  'settings.set': [NAME, { flag: 'value', required: true, note: 'on or off, a number, words, or JSON for a list; the flag itself can be left out, and --value-file reads it from a file' }, PROFILE],
}
