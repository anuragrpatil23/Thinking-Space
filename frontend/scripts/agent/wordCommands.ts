// The groups of commands that are typed as words and answer in words: `settings`
// and `sessions`. One entry for each, so that capabilityRunner.ts need not know
// them apart.

import { isSessionsCapabilityBlock, registerSessionsToolsBlock, sessionsArgsBlock, type SessionsToolResult } from '../../src/services/lego_blocks/units/sessionsCapabilityBlock'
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

/** Prints a group's commands when its name stands alone or before a word it does not know: nothing was done, so it ends with 1. False when it is no group. */
export function printGroupHelp(group: string, capabilities: { name: string; description: string }[]): boolean {
  const own = capabilities.filter(({ name }) => name.startsWith(`${group}.`))
  if (own.length === 0) return false
  process.stdout.write([...own.map(({ name, description }) => `thinkspc ${name.replace('.', ' ')}\n  ${description}`), '', 'More on one: add --help.', ''].join('\n'))
  process.exitCode = 1
  return true
}

/** Prints what `sessions` answers: its own words and nothing around them, what went wrong to stderr. False when it is no such answer, or was asked for as JSON. */
export function printLines(answer: unknown, format: 'json' | 'text'): boolean {
  const { lines, exitCode } = ((answer as { data?: unknown } | null)?.data ?? {}) as Partial<SessionsToolResult>
  if (!Array.isArray(lines) || typeof exitCode !== 'number') return false
  process.exitCode = exitCode
  if (format === 'json') return false
  for (const { text, isError } of lines) (isError ? process.stderr : process.stdout).write(`${text}\n`)
  return true
}
