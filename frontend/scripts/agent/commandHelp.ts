// What `thinkspc help` and `thinkspc <capability> --help` print. A capability's own
// flags and examples are with the capability, in its area's file.

import type { CapabilityFlagBlock } from '../../src/services/lego_blocks/units/capabilityAreaBlock'
import { tabCommandExamplesBlock, tabCommandFieldsBlock } from '../../src/services/lego_blocks/units/tabCommandBlock'
import { getCapabilityOrch, listCapabilitiesOrch, type CapabilityName } from '../../src/services/orchestrators/capabilityRegistryOrch'
import { DRAWING_COMMAND_EXAMPLES, DRAWING_COMMAND_FIELDS } from './drawingCommandHelp'
import { groupsInWords } from './plainAnswer'
import { WORD_COMMAND_EXAMPLES, WORD_COMMAND_FIELDS } from './wordCommands'

const COMMAND_LINE_FLAGS: Record<string, CapabilityFlagBlock[]> = { ...DRAWING_COMMAND_FIELDS, ...WORD_COMMAND_FIELDS }
const COMMAND_LINE_EXAMPLES: Record<string, string[]> = { ...DRAWING_COMMAND_EXAMPLES, ...WORD_COMMAND_EXAMPLES }

export const capabilityFlags = (capability: string): readonly CapabilityFlagBlock[] | undefined =>
  COMMAND_LINE_FLAGS[capability] ?? getCapabilityOrch(capability as CapabilityName)?.flags ?? tabCommandFieldsBlock()[capability]

const capabilityExamples = (capability: string): readonly string[] | undefined =>
  COMMAND_LINE_EXAMPLES[capability] ?? getCapabilityOrch(capability as CapabilityName)?.examples ?? tabCommandExamplesBlock()[capability]

function formatExamples(capability: string): string {
  const examples = capabilityExamples(capability)
  if (!examples || examples.length === 0) return ''
  return [
    '',
    'Examples:',
    ...examples.map(example => `  ${example}`),
  ].join('\n')
}

export function renderRunnerHelp(): string {
  return [
    'Thinking Space capability runner',
    '',
    'Usage:',
    '  thinkspc [--text|--json] [--brief|--full] <command>',
    '  thinkspc list',
    '  thinkspc invoke < payload.json',
    '  thinkspc <capability> [--flag value ...]',
    '  thinkspc organizer.context --url "<organizer-url>"',
    '  thinkspc help',
    '  thinkspc <capability> --help',
    '',
    'Notes:',
    '  - Output defaults to text in terminals and json in non-interactive mode.',
    `    ${[...groupsInWords(), 'skill get', 'skill file'].join(', ')} and ai_activity.undertakings.list answer in words in both.`,
    '  - Global output flags (--json, --text) must appear before the command; --json may also be the last word.',
    '  - Output verbosity flags (--brief, --full) must appear before the command.',
    '  - --extra-* is for custom metadata only (extraFields).',
    '  - For first-class fields use first-class flags (e.g., --comments, --description).',
    '  - Use comment.add for append-only task notes.',
    '  - You can load long text values from files via --<flag>-file (e.g., --text-file ./note.md).',
    '  - ltm remains a compatibility alias for thinkspc.',
    '  - Passing a thinking-organizer URL directly is treated like organizer.context.',
    '  - Shortcuts: context, search, claim, comment, done, wip, ready, blocked.',
    '  - For long/multi-line text, use --text-stdin and pipe via stdin:',
    '      echo "my long text" | thinkspc comment.add --uuid <id> --addedBy agent --text-stdin',
    '      thinkspc comment.add --uuid <id> --addedBy agent --text-stdin <<\'EOF\'',
    '      Multi-line text with $pecial "chars" here.',
    '      EOF',
    '',
    'Discover capabilities:',
    '  thinkspc list',
  ].join('\n')
}

function formatInputFields(capability: string): string {
  const fields = capabilityFlags(capability)
  if (!fields || fields.length === 0) return '\nFlags: (none)\n'
  const lines = ['', 'Flags:']
  for (const field of fields) {
    const req = field.required ? ' (required)' : ''
    const note = field.note ? ` — ${field.note}` : ''
    lines.push(`  --${field.flag}${req}${note}`)
  }
  return lines.join('\n')
}

export function renderCapabilityHelp(capability: string): string {
  const definition = listCapabilitiesOrch().find(entry => entry.name === capability)
  if (!definition) {
    return `Unknown capability: ${capability}\n\nRun thinkspc list to view available capabilities.`
  }

  return [
    `Capability: ${definition.name}`,
    `Description: ${definition.description}`,
    `Mode: ${definition.readOnly ? 'read-only' : 'write'}`,
    '',
    `Usage: thinkspc ${definition.name} --flag value ...`,
    formatInputFields(definition.name),
    ...((formatExamples(definition.name)).split('\n')),
  ].join('\n').trim()
}
