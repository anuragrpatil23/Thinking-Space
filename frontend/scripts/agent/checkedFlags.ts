// A flag the command does not have is refused before anything is done. Until 2026-12-25 it was passed on and
// nobody read it: `--lmit 2` gave twenty, and `--stauts done` said the note was updated.

import { listCapabilitiesOrch } from '../../src/services/orchestrators/capabilityRegistryOrch'
import { NODE_OWN_FIELDS } from '../../src/services/orchestrators/yamlHierarchyOrch'
import { capabilityFlags } from './commandHelp'

/** What every command takes. */
const FOR_ALL = new Set(['actor-kind', 'actor-id', 'dryRun', 'dry-run'])
/** Where `--extra-<name>` writes a field of the person's own. */
const WITH_EXTRAS = new Set(['organizer.node.create', 'organizer.node.update'])

const isCapability = (name: string): boolean => listCapabilitiesOrch().some(capability => capability.name === name)

/** `key` as the parser has it: in the capability's own spelling, with `-file` when it is read from one. */
export function assertKnownFlag(capability: string, key: string, typed: string): void {
  if (!isCapability(capability) || FOR_ALL.has(key)) return
  const own = (capabilityFlags(capability) ?? []).map(({ flag }) => flag)
  if (own.includes(key) || own.includes(key.replace(/-file$/, '')) || (key === 'text-stdin' && own.includes('text'))) return
  if (key.startsWith('extra-') && WITH_EXTRAS.has(capability)) {
    if (!NODE_OWN_FIELDS.has(key.slice('extra-'.length))) return
    throw new Error(`--${typed} is not a field of your own: a node has one of that name. See ${capability} --help, and organizer.node.update for what create does not take. Nothing was done.`)
  }
  const takes = own.length > 0 ? `It takes ${own.map(flag => `--${flag}`).join(', ')}.` : 'It takes none.'
  throw new Error(`${capability} has no --${typed}. ${takes} Nothing was done.`)
}

/** Whether a word is a flag of this command, and so not the value of the one before it. */
export function isOwnFlag(capability: string, word: string): boolean {
  if (!word.startsWith('--') || !isCapability(capability)) return false
  const name = word.slice(2).split('=')[0]
  return FOR_ALL.has(name) || name === 'text-stdin' || (capabilityFlags(capability) ?? []).some(({ flag }) => flag === name.replace(/-file$/, ''))
}

/** `--json` as the last word, where most put it, asks for the answer as JSON too, unless the command has a flag of that name. */
export function outputFlagFirst(typed: string[]): string[] {
  if (typed.length < 2 || typed[typed.length - 1] !== '--json') return typed
  const words = typed.filter(word => !/^--(json|text|brief|full)$/.test(word))
  const isOwn = [words[0], `${words[0]}.${words[1]}`].some(name => capabilityFlags(name)?.some(({ flag }) => flag === 'json'))
  return isOwn ? typed : ['--json', ...typed.slice(0, -1)]
}
