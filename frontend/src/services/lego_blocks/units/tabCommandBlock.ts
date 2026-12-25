import { flagWordsBlock } from './commandLineWordsBlock'
import type { FileSettingBlock } from '../integrations/settingFileBlock'

// Commands a personal tab brings to `thinkspc`, from the `command.ts` in its own
// folder (docs/personal-tabs/COMMANDS.md). The app knows none of them by name:
// scripts/bundle-cli.mjs finds the files, and the command line registers what
// they say here. In a page nothing is registered, so there they do not exist.

type Words = Record<string, string>
/** `report` is what a person or a model reads; the command prints it as it is. */
export interface TabCommandResultBlock { report: string }

export interface TabCommandFieldBlock {
  flag: string
  required: boolean
  note?: string
  /** Said when it is needed and not there, in place of "Missing required field". */
  missing?: string
}

export interface TabCommandPartBlock {
  /** `read`, for `thinkspc <group> read`. */
  name: string
  description: string
  /** False for whatever changes something: `--dryRun` then never carries it out. */
  readOnly: boolean
  /** The fields that may be written without their flag, in this order. `-` for `text` reads it from stdin. */
  positions?: readonly string[]
  /** Flags that say yes by being there. */
  switches?: readonly string[]
  fields?: readonly TabCommandFieldBlock[]
  examples?: readonly string[]
}

/** What the app hands a tab's commands. */
export interface TabCommandHostBlock {
  /** The person's folder, whole path. */
  vaultRoot: string
  /** The folder the command was called from, for a path the caller gives. */
  callerFolder: string
  /** The person's projects: every name each goes by, the key first, and its folders on this computer. */
  projects: () => Array<{ key: string; names: string[]; folders: string[] }>
  /** The linked code folder that is a copy of this GitHub repository (`owner/name`); null when none is. */
  codeFolderOf: (repo: string) => Promise<string | null>
  soFar: {
    /** Throws when So Far has no line of this key. */
    mustBeLine: (line: string) => Promise<unknown>
    /** Put a topic, and the time each session was on it, under a line of So Far: the one named, else the one it is under; null for neither. */
    fileTopic: (work: { line?: string; topic: { number: number; title: string }; sessions: Array<{ id: string; since: string; until: string }> }) => Promise<{ title: string } | null>
    /** The section of So Far a topic stands in; null for none. */
    sectionOf: (topic: number) => Promise<{ key: string; title: string } | null>
  }
}

export interface TabCommandBlock {
  /** The word after `thinkspc`. */
  group: string
  commands: readonly TabCommandPartBlock[]
  /** The tools, one for each command, made when one is called. Each is given its words, trimmed, the required ones there. */
  create: (host: TabCommandHostBlock) => Record<string, (given: Words) => Promise<TabCommandResultBlock>>
  /** Rows for `thinkspc settings`, for what the tab keeps in a file of its own on this computer. */
  settings?: (home: string) => FileSettingBlock[]
}

interface Found { command: TabCommandBlock; part: TabCommandPartBlock }
let commands: readonly TabCommandBlock[] = []
let byName = new Map<string, Found>()
let host: TabCommandHostBlock | null = null

/** What the tabs bring, in place of what was there. `taken` are the names the app has: a tab cannot have one of its groups. */
export function registerTabCommandsBlock(next: readonly TabCommandBlock[], taken: readonly string[]): void {
  const groups = new Set(taken.map(name => name.split('.')[0]))
  for (const { group } of next) {
    if (!/^[a-z][a-z0-9-]*$/.test(group)) throw new Error(`"${group}" cannot be a tab's command: small letters, digits and dashes.`)
    if (groups.has(group)) throw new Error(`Two commands are called "${group}". A tab's command.ts needs a name that neither the app nor another tab has.`)
    groups.add(group)
  }
  commands = next
  byName = new Map(next.flatMap(command => command.commands.map(part => [`${command.group}.${part.name}`, { command, part }] as const)))
}
export const registerTabCommandHostBlock = (next: TabCommandHostBlock | null): void => { host = next }

export const tabCommandsBlock = (): readonly TabCommandBlock[] => commands
export const isTabCapabilityBlock = (name: string): boolean => byName.has(name)
export const tabCapabilitiesBlock = (): Array<{ name: string; description: string; readOnly: boolean }> =>
  [...byName].map(([name, { part: { description, readOnly } }]) => ({ name, description, readOnly }))

const helpOf = <T>(pick: (part: TabCommandPartBlock) => T | undefined): Record<string, T> =>
  Object.fromEntries([...byName].flatMap(([name, { part }]) => { const found = pick(part); return found ? [[name, found]] : [] }))
export const tabCommandExamplesBlock = () => helpOf(({ examples }) => examples && [...examples])
/** Also what the tab names only as a word or a switch: the command line refuses a flag that is not here. */
export const tabCommandFieldsBlock = () => helpOf(({ fields = [], positions = [], switches = [] }) => {
  const others = [...positions, ...switches.map(name => name.replace(/^--/, ''))].filter(name => !fields.some(({ flag }) => flag === name))
  return [...fields, ...others.map((flag): TabCommandFieldBlock => ({ flag, required: false }))]
})

/** Words without a flag, put under theirs. */
export function tabCommandArgsBlock(name: string, args: string[]): string[] {
  const { positions = [], switches = [] } = byName.get(name)!.part
  return flagWordsBlock(name, positions, args, 'text', switches)
}

export async function runTabCapabilityBlock(name: string, input: unknown): Promise<TabCommandResultBlock> {
  const { command, part } = byName.get(name)!
  if (!host) throw new Error(`This runs from the command line: thinkspc ${command.group}.`)
  const given = Object.fromEntries(Object.entries((input ?? {}) as Record<string, unknown>).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value]))
  for (const { flag, required, missing } of part.fields ?? []) if (required && !given[flag]) throw new Error(missing ?? `Missing required field: ${flag}`)
  for (const [field, value] of Object.entries(given)) if (value !== undefined && typeof value !== 'string') throw new Error(`${field} should be words.`)
  return command.create(host)[part.name](given as Words)
}
