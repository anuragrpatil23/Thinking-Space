// The groups of commands that are typed as words and answer in words: `settings`
// and `sessions`. One entry for each, so that capabilityRunner.ts need not know
// them apart.

import { isSessionsCapabilityBlock, registerSessionsToolsBlock, sessionsArgsBlock } from '../../src/services/lego_blocks/units/sessionsCapabilityBlock'
import { isSettingsCapabilityBlock, registerSettingsToolsBlock, settingsArgsBlock } from '../../src/services/lego_blocks/units/settingsCapabilityBlock'
import { SESSIONS_COMMAND_EXAMPLES, SESSIONS_COMMAND_FIELDS, createSessionsTools } from './sessionsCommand'
import { SETTINGS_COMMAND_EXAMPLES, SETTINGS_COMMAND_FIELDS, createSettingsTools } from './settingsCommand'

export const WORD_COMMAND_EXAMPLES = { ...SETTINGS_COMMAND_EXAMPLES, ...SESSIONS_COMMAND_EXAMPLES }
export const WORD_COMMAND_FIELDS = { ...SETTINGS_COMMAND_FIELDS, ...SESSIONS_COMMAND_FIELDS }

export const isWordCommand = (name: string): boolean => isSettingsCapabilityBlock(name) || isSessionsCapabilityBlock(name)

/** Words without a flag, put under theirs; null when it is none of these commands. */
export function wordCommandArgs(name: string, args: string[]): string[] | null {
  if (isSettingsCapabilityBlock(name)) return settingsArgsBlock(name, args)
  return isSessionsCapabilityBlock(name) ? sessionsArgsBlock(name, args) : null
}

/** Gives the command its tools. Nothing for any other command. */
export function registerWordCommandTools(name: string, vaultRoot: string): void {
  if (isSettingsCapabilityBlock(name)) registerSettingsToolsBlock(createSettingsTools(vaultRoot))
  else if (isSessionsCapabilityBlock(name)) registerSessionsToolsBlock(createSessionsTools(vaultRoot))
}

/** What a group's name alone prints: its commands. Null when it is no group. */
export function commandGroupHelp(group: string, capabilities: { name: string; description: string }[]): string | null {
  const own = capabilities.filter(({ name }) => name.startsWith(`${group}.`))
  if (own.length === 0) return null
  return [...own.map(({ name, description }) => `thinkspc ${name.replace('.', ' ')}\n  ${description}`), '', 'More on one: add --help.'].join('\n')
}
