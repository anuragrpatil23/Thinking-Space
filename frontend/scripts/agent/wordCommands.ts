// The groups of commands that are typed as words and answer in words: `settings`,
// and what the person's own tabs bring. One entry for each, so that
// capabilityRunner.ts need not know them apart.

import { CAPABILITY_REGISTRY } from '../../src/services/lego_blocks/integrations/capabilityRegistryBlock'
import { isSettingsCapabilityBlock, registerSettingsToolsBlock, settingsArgsBlock } from '../../src/services/lego_blocks/units/settingsCapabilityBlock'
import { isTabCapabilityBlock, registerTabCommandHostBlock, registerTabCommandsBlock, tabCommandArgsBlock } from '../../src/services/lego_blocks/units/tabCommandBlock'
import { SETTINGS_COMMAND_EXAMPLES, SETTINGS_COMMAND_FIELDS, createSettingsTools } from './settingsCommand'
import { createTabCommandHost } from './tabCommandHost'
import { TAB_COMMANDS } from './tabCommandsFound'

registerTabCommandsBlock(TAB_COMMANDS, CAPABILITY_REGISTRY.map(({ name }) => name))

export const WORD_COMMAND_EXAMPLES = SETTINGS_COMMAND_EXAMPLES
export const WORD_COMMAND_FIELDS = SETTINGS_COMMAND_FIELDS

export const isWordCommand = (name: string): boolean => isSettingsCapabilityBlock(name) || isTabCapabilityBlock(name)

/** Words without a flag, put under theirs; null when it is none of these commands. */
export function wordCommandArgs(name: string, args: string[]): string[] | null {
  if (isSettingsCapabilityBlock(name)) return settingsArgsBlock(name, args)
  return isTabCapabilityBlock(name) ? tabCommandArgsBlock(name, args) : null
}

/** Gives the command its tools. Nothing for any other command. */
export function registerWordCommandTools(name: string, vaultRoot: string): void {
  if (isSettingsCapabilityBlock(name)) registerSettingsToolsBlock(createSettingsTools(vaultRoot))
  else if (isTabCapabilityBlock(name)) registerTabCommandHostBlock(createTabCommandHost(vaultRoot))
}

/** What a group's name alone prints: its commands. Null when it is no group. */
export function commandGroupHelp(group: string, capabilities: { name: string; description: string }[]): string | null {
  const own = capabilities.filter(({ name }) => name.startsWith(`${group}.`))
  if (own.length === 0) return null
  return [...own.map(({ name, description }) => `thinkspc ${name.replace('.', ' ')}\n  ${description}`), '', 'More on one: add --help.'].join('\n')
}
