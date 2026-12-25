import { flagWordsBlock } from './commandLineWordsBlock'

// The `settings.*` capabilities: every setting but the secrets, for an agent
// working for the person on this Mac. Only `thinkspc` has the tools
// (integrations/settingsToolsBlock.ts, registered by
// scripts/agent/capabilityRunner.ts); in a page the port is empty and refuses,
// so nothing that runs in the app can change a setting this way.

type InProfile = { profile?: string }
export interface SettingsCapabilityInputs {
  'settings.list': InProfile & { of?: string }
  'settings.get': InProfile & { name: string }
  /** `value` is words, as typed: `on`, `16`, or JSON for a list. */
  'settings.set': InProfile & { name: string; value: string }
}
export type SettingsCapabilityName = keyof SettingsCapabilityInputs
export interface SettingAnswerBlock {
  name: string
  label: string
  value?: unknown
  /** A change the app has not taken yet. */
  waiting?: unknown
  allowed?: string
  where: string
  shows: string
}
/** `report` is what a person or a model reads; the command prints it as it is. */
export interface SettingsToolResult { report: string; settings: SettingAnswerBlock[] }
export type SettingsCapabilityOutputs = Record<SettingsCapabilityName, SettingsToolResult>

export const SETTINGS_CAPABILITIES_BLOCK: { name: SettingsCapabilityName; description: string; readOnly: boolean }[] = [
  { name: 'settings.list', description: 'Every setting with its value; with a first word, like appearance, also what each may be, where it is kept and when a change shows. Secrets say only whether one is saved.', readOnly: true },
  { name: 'settings.get', description: 'One setting.', readOnly: true },
  { name: 'settings.set', description: 'Change a setting. The value is checked first; a secret is refused.', readOnly: false },
]

const POSITIONS: Record<SettingsCapabilityName, string[]> = { 'settings.list': ['of'], 'settings.get': ['name'], 'settings.set': ['name', 'value'] }

export type SettingsToolsBlock = { [Name in SettingsCapabilityName]: (input: SettingsCapabilityInputs[Name]) => Promise<SettingsToolResult> }

let tools: SettingsToolsBlock | null = null
export function registerSettingsToolsBlock(next: SettingsToolsBlock | null): void { tools = next }

export const isSettingsCapabilityBlock = (name: string): name is SettingsCapabilityName => SETTINGS_CAPABILITIES_BLOCK.some(capability => capability.name === name)

export async function runSettingsCapabilityBlock(name: SettingsCapabilityName, input: unknown): Promise<SettingsToolResult> {
  if (!tools) throw new Error('Settings are changed here by the person, in Settings. An agent uses the command line: thinkspc settings.')
  const given = (input ?? {}) as Record<string, unknown>
  for (const field of name === 'settings.list' ? [] : POSITIONS[name]) if (given[field] === undefined) throw new Error(`Missing required field: ${field}`)
  for (const [field, value] of Object.entries(given)) if (value !== undefined && typeof value !== 'string') throw new Error(`${field} should be words.`)
  return (tools[name] as (input: unknown) => Promise<SettingsToolResult>)(given)
}

export const settingsArgsBlock = (name: SettingsCapabilityName, args: string[]): string[] => flagWordsBlock(name, POSITIONS[name], args)
