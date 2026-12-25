// From what was typed after `thinkspc` to the call it means: shortcuts, flags,
// values read from files, and the envelope capabilityRouterOrch takes.

import * as fs from 'node:fs'
import * as fsPromises from 'node:fs/promises'
import * as path from 'node:path'
import { isDrawingCapabilityBlock } from '../../src/services/lego_blocks/units/drawingCapabilityBlock'
import { listCapabilitiesOrch } from '../../src/services/orchestrators/capabilityRegistryOrch'
import type { CapabilityInvokeRequest } from '../../src/services/orchestrators/capabilityRouterOrch'
import { assertKnownFlag, isOwnFlag } from './checkedFlags'
import { capabilityFlags } from './commandHelp'
import { pathsFromVault } from './vaultPathArgs'
import { isWordCommand, wordCommandArgs } from './wordCommands'

export interface InvokePayload {
  vaultRoot: string
  request: CapabilityInvokeRequest
  apiBaseUrl?: string
}

const NUMBER_FIELDS = new Set(['limit', 'lineNumber', 'buckets'])
const ARRAY_FIELDS = new Set(['tags', 'items', 'artifacts', 'relatedNodes', 'emotions', 'comments', 'derived_from', 'changed_paths', 'concept_subpath', 'insights', 'files_touched', 'linked_notes', 'add', 'remove', 'accept', 'reject', 'written', 'read', 'undertakings'])
const BOOLEAN_FIELDS = new Set(['quick', 'again', 'standalone', 'dryRun', 'dry-run', 'date_header', 'text-stdin', 'overwrite', 'deleteClaudeSession', 'allowNew', 'new', 'force'])
const JSON_FIELDS = new Set(['frontmatter', 'set', 'append_unique'])
/** Arrays of *objects*, unlike ARRAY_FIELDS which coerces every element to a
 *  string. A batch of assignment proposals is structured — target, confidence,
 *  rationale — so it arrives as JSON, normally via `--proposals-file`. */
const JSON_ARRAY_FIELDS = new Set(['proposals'])
const GREEDY_TEXT_FIELDS = new Set([
  'text',
  'note',
  'summary',
  'description',
  'body',
  'content',
  'inputText',
  'headingsText',
  'input_text',
  'headings_text',
  'title',
  'conversation',
  'head',
])

const COMMAND_SHORTCUTS: Record<string, string> = {
  context: 'organizer.context',
  search: 'organizer.nodes.search',
  claim: 'task.claim',
  comment: 'comment.add',
}

function hasFlagArg(args: string[], flag: string): boolean {
  return args.some(arg => arg === `--${flag}` || arg.startsWith(`--${flag}=`))
}

export function resolveCommandShortcut(
  command: string,
  args: string[],
): { command: string; args: string[]; warnings: string[] } {
  const normalized = command.trim()
  if (!normalized) return { command: normalized, args, warnings: [] }

  const directAlias = COMMAND_SHORTCUTS[normalized]
  if (directAlias) {
    return {
      command: directAlias,
      args,
      warnings: [`Shortcut "${normalized}" expanded to "${directAlias}".`],
    }
  }

  // "drawing new jet-engine" is "drawing.new --name jet-engine"; "skill list" is "skill.list". The word may
  // also come after flags ("drawing --to x new jet-engine"): it is the first word that names a command of the group.
  const known = (name: string) => listCapabilitiesOrch().some(capability => capability.name === name)
  const sub = known(normalized) ? (args[0] && known(`${normalized}.${args[0]}`) ? 0 : -1) : args.findIndex(arg => !arg.startsWith('-') && known(`${normalized}.${arg}`))
  if (sub >= 0) return resolveCommandShortcut(`${normalized}.${args[sub]}`, [...args.slice(sub + 1), ...args.slice(0, sub)])
  if (isDrawingCapabilityBlock(normalized) && args[0] && !args[0].startsWith('-')) return { command: normalized, args: ['--name', ...args], warnings: [] }
  const words = wordCommandArgs(normalized, args)
  if (words) return { command: normalized, args: words, warnings: [] }

  const taskStatusShortcut: Record<string, string> = {
    done: 'done',
    wip: 'in_progress',
    blocked: 'blocked',
    ready: 'ready',
  }

  const shortcutStatus = taskStatusShortcut[normalized]
  if (!shortcutStatus) return { command: normalized, args, warnings: [] }

  const nextArgs = [...args]
  if (!hasFlagArg(nextArgs, 'taskStatus')) {
    nextArgs.unshift(shortcutStatus)
    nextArgs.unshift('--taskStatus')
  }
  return {
    command: 'task.update_status',
    args: nextArgs,
    warnings: [`Shortcut "${normalized}" expanded to "task.update_status --taskStatus ${shortcutStatus}".`],
  }
}

/** Capabilities where non-identity fields are wrapped in an `updates` sub-object. */
const WRAPPED_CAPABILITIES: Record<string, string> = {
  'organizer.node.update': 'updates',
}

/** Identity fields that stay at the top level even for wrapped capabilities. */
const IDENTITY_FIELDS = new Set(['uuid', 'key'])

const EXTRA_FIELD_ALIASES: Record<string, Record<string, string>> = {
  'organizer.node.create': {
    'extra-type': 'type',
    'extra-title': 'title',
    'extra-parentKey': 'parentKey',
    'extra-parentUuid': 'parentUuid',
    'extra-parentType': 'parentType',
    'extra-tags': 'tags',
    'extra-body': 'body',
    'extra-description': 'description',
    'extra-comments': 'comments',
    'extra-projectRoot': 'projectRoot',
  },
  'organizer.node.update': {
    'extra-type': 'type',
    'extra-title': 'title',
    'extra-tags': 'tags',
    'extra-status': 'status',
    'extra-priority': 'priority',
    'extra-description': 'description',
    'extra-comments': 'comments',
  },
}

interface ParsedCLIArgsResult {
  input: Record<string, unknown>
  warnings: string[]
}

function parseScalarOrCollectionValue(key: string, value: string): unknown {
  return coerceStringInputValue(key, value, 'flag')
}

function coerceStringInputValue(key: string, value: string, source: 'flag' | 'file'): unknown {
  const trimmed = value.trim()

  if (NUMBER_FIELDS.has(key)) {
    const parsed = Number(trimmed)
    if (!Number.isFinite(parsed)) {
      throw new Error(`Invalid number for ${source === 'file' ? `${key}-file` : `--${key}`}: ${value}`)
    }
    return parsed
  }

  if (BOOLEAN_FIELDS.has(key)) {
    const normalized = trimmed.toLowerCase()
    if (['true', '1', 'yes', 'on'].includes(normalized)) return true
    if (['false', '0', 'no', 'off'].includes(normalized)) return false
    if (source === 'flag') {
      throw new Error(`Invalid boolean for --${key}: ${value}. Use true or false.`)
    }
    throw new Error(`Invalid boolean in ${key}-file: ${value}. Use true or false.`)
  }

  if (JSON_FIELDS.has(key)) {
    try {
      const parsed = JSON.parse(value)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('expected a JSON object')
      }
      return parsed
    } catch (error) {
      const prefix = source === 'file' ? `${key}-file` : `--${key}`
      throw new Error(`Invalid JSON for ${prefix}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  if (JSON_ARRAY_FIELDS.has(key)) {
    try {
      const parsed = JSON.parse(value)
      if (!Array.isArray(parsed)) throw new Error('expected a JSON array')
      return parsed
    } catch (error) {
      const prefix = source === 'file' ? `${key}-file` : `--${key}`
      throw new Error(`Invalid JSON for ${prefix}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  if (ARRAY_FIELDS.has(key)) {
    const raw = value.replace(/\r\n/g, '\n').trim()
    if (!raw) return []
    if (raw.startsWith('[')) {
      try {
        const parsed = JSON.parse(raw)
        if (!Array.isArray(parsed)) throw new Error('expected a JSON array')
        return parsed.map(item => String(item).trim()).filter(Boolean)
      } catch (error) {
        const prefix = source === 'file' ? `${key}-file` : `--${key}`
        throw new Error(`Invalid array value for ${prefix}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    const parts = raw.includes('\n')
      ? raw.split('\n')
      : raw.split(',')
    return parts.map(part => part.trim()).filter(Boolean)
  }

  return value
}

function getAliasedKey(capability: string, key: string): { key: string; warning?: string } {
  const aliases = EXTRA_FIELD_ALIASES[capability]
  const canonicalByFieldAlias = resolveCapabilityFieldAlias(capability, key)
  const resolvedInputKey = canonicalByFieldAlias ?? key
  if (!aliases) return { key: resolvedInputKey }
  const canonical = aliases[resolvedInputKey]
  if (!canonical) return { key: resolvedInputKey }

  if (canonical === 'comments') {
    return {
      key: canonical,
      warning: `Flag --${key} is deprecated for ${capability}. Use --comments. For append-only notes, use comment.add with --text.`,
    }
  }

  return {
    key: canonical,
    warning: `Flag --${key} is deprecated for ${capability}. Use --${canonical} instead.`,
  }
}

function resolveCapabilityFieldAlias(capability: string, key: string): string | null {
  const fields = capabilityFlags(capability)
  if (!fields || fields.length === 0) return null

  for (const field of fields) {
    const aliases = expandFieldAliases(field.flag)
    if (aliases.has(key)) return field.flag
  }
  return null
}

function expandFieldAliases(field: string): Set<string> {
  const aliases = new Set<string>([field])
  const snake = field
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/-/g, '_')
    .toLowerCase()
  const kebab = snake.replace(/_/g, '-')
  const camel = snake.replace(/_([a-z0-9])/g, (_, char: string) => char.toUpperCase())
  aliases.add(snake)
  aliases.add(kebab)
  aliases.add(camel)
  return aliases
}

export function parseCLIArgs(capability: string, args: string[]): ParsedCLIArgsResult {
  const result: Record<string, unknown> = {}
  const warnings: string[] = []
  let i = 0
  while (i < args.length) {
    const arg = args[i]!
    if (!arg.startsWith('--')) {
      if (capability === 'comment.add' && typeof result.text !== 'string') {
        const parts: string[] = []
        let cursor = i
        while (cursor < args.length && !args[cursor]!.startsWith('--')) {
          parts.push(args[cursor]!)
          cursor += 1
        }
        const text = parts.join(' ').trim()
        if (!text) {
          throw new Error(`Unexpected positional argument: ${arg}`)
        }
        result.text = text
        warnings.push('Detected positional text for comment.add. Prefer --text "..." (or --text-stdin for multi-line text).')
        i = cursor
        continue
      }
      throw new Error(`Unexpected positional argument: ${arg}`)
    }

    const inlineEqualsIndex = arg.indexOf('=')
    const hasInlineValue = inlineEqualsIndex > 2
    const rawKey = hasInlineValue ? arg.slice(2, inlineEqualsIndex) : arg.slice(2)
    const key = normalizeFileBackedFlagKey(capability, rawKey)
    const inlineValue = hasInlineValue ? arg.slice(inlineEqualsIndex + 1) : null

    // Boolean flags: if next arg is missing or starts with --, treat as true
    if (!hasInlineValue && BOOLEAN_FIELDS.has(key) && (i + 1 >= args.length || args[i + 1]!.startsWith('--'))) {
      const named = resolveCapabilityFieldAlias(capability, key) ?? key
      assertKnownFlag(capability, named, rawKey)
      result[named] = true
      i++
      continue
    }
    const { key: resolvedKey, warning } = getAliasedKey(capability, key)
    if (warning) warnings.push(warning)
    assertKnownFlag(capability, resolvedKey, rawKey)
    // `--title --description "..."` made a note called "--description"; one that is meant so is written --title=--description
    if (!hasInlineValue && (i + 1 >= args.length || isOwnFlag(capability, args[i + 1]!))) {
      throw new Error(`Missing value for --${key}`)
    }

    let value = inlineValue ?? args[i + 1]!
    i += hasInlineValue ? 1 : 2

    if (!hasInlineValue && GREEDY_TEXT_FIELDS.has(resolvedKey)) {
      while (i < args.length && !args[i]!.startsWith('--')) {
        value = `${value} ${args[i]!}`
        i += 1
      }
    }

    if (resolvedKey.startsWith('extra-')) {
      const extraKey = resolvedKey.slice(6)
      const extraFields = (result.extraFields as Record<string, unknown>) ?? {}
      extraFields[extraKey] = value
      result.extraFields = extraFields
      continue
    }
    const before = result[resolvedKey]
    const given = parseScalarOrCollectionValue(resolvedKey, value)
    if (before !== undefined && !Array.isArray(before)) throw new Error(`--${resolvedKey} is given twice.`)
    result[resolvedKey] = Array.isArray(before) && Array.isArray(given) ? [...before, ...given] : given
  }
  return { input: result, warnings }
}

function normalizeFileBackedFlagKey(capability: string, key: string): string {
  const fileSuffix = key.endsWith('-file')
    ? '-file'
    : key.endsWith('_file')
      ? '_file'
      : null
  if (!fileSuffix) return key

  const baseKey = key.slice(0, -fileSuffix.length)
  const canonicalBase = resolveCapabilityFieldAlias(capability, baseKey) ?? baseKey
  return `${canonicalBase}-file`
}

export async function materializeFileBackedInputs(input: Record<string, unknown>): Promise<void> {
  const baseDir = process.env.THINKSPC_CALLER_CWD
    ? path.resolve(process.env.THINKSPC_CALLER_CWD)
    : process.cwd()
  // `--text -` is --text-stdin; without this a lone dash was posted as the text.
  if (input.text === '-') {
    delete input.text
    input['text-stdin'] = true
  }
  const entries = Object.entries(input)
  for (const [key, rawValue] of entries) {
    if (!key.endsWith('-file')) continue

    const targetKey = key.slice(0, -5)
    const filePath = typeof rawValue === 'string' ? rawValue.trim() : ''
    if (!filePath) {
      throw new Error(`Missing file path for --${key}.`)
    }
    if (input[targetKey] !== undefined) {
      throw new Error(`Cannot combine --${targetKey} with --${key}.`)
    }

    const resolvedFilePath = path.resolve(baseDir, filePath)
    const fileText = await fsPromises.readFile(resolvedFilePath, 'utf-8')
    const normalizedText = fileText.trimEnd()
    if (!normalizedText) {
      throw new Error(`File for --${key} is empty: ${resolvedFilePath}`)
    }
    input[targetKey] = coerceStringInputValue(targetKey, normalizedText, 'file')
    delete input[key]
  }
}

function readVaultRootFromConfig(): string | null {
  // Falls back to ~/.thinking-space/config.json (written by the Electron app
  // on every launch via provisionCliBlock). This lets the packaged thinkspc
  // shim work from any directory without a repo-root .env.
  try {
    const home = process.env.HOME || process.env.USERPROFILE
    if (!home) return null
    const configPath = path.join(home, '.thinking-space', 'config.json')
    const raw = fs.readFileSync(configPath, 'utf-8')
    const parsed = JSON.parse(raw) as { vaultRoot?: unknown }
    if (typeof parsed.vaultRoot === 'string' && parsed.vaultRoot.trim().length > 0) {
      return parsed.vaultRoot.trim()
    }
    return null
  } catch {
    return null
  }
}

export function buildCLIInvokePayload(
  capability: string,
  cliArgs: string[],
): { payload: InvokePayload; warnings: string[] } {
  const vaultRoot =
    process.env.THINKSPC_VAULT_ROOT
    || process.env.LTM_VAULT_ROOT
    || readVaultRootFromConfig()
  if (!vaultRoot) {
    throw new Error(
      'THINKSPC_VAULT_ROOT/LTM_VAULT_ROOT is not set and no vaultRoot in ~/.thinking-space/config.json. ' +
      'Launch the Thinking Space app once (it provisions the config) or set the env var, ' +
      'or use the repo ./thinkspc wrapper which loads .env.',
    )
  }

  const parsed = parseCLIArgs(capability, cliArgs)
  const { input: inputArgs, warnings } = parsed

  // Extract actor overrides
  const actorKind = (inputArgs['actor-kind'] as string) ?? 'agent'
  const actorId = (inputArgs['actor-id'] as string) ?? 'claude-code'
  delete inputArgs['actor-kind']
  delete inputArgs['actor-id']

  // Extract dryRun (accept both --dryRun and --dry-run)
  const dryRun = inputArgs.dryRun === true || inputArgs['dry-run'] === true
  delete inputArgs.dryRun
  delete inputArgs['dry-run']

  if (capability === 'comment.add' && typeof inputArgs.addedBy !== 'string') {
    inputArgs.addedBy = actorId
  }

  if (!isWordCommand(capability) && !/^(drawing|skill)\./.test(capability)) pathsFromVault(vaultRoot, inputArgs)

  // Handle wrapped capabilities (e.g., organizer.node.update wraps non-uuid fields in `updates`)
  const wrapKey = WRAPPED_CAPABILITIES[capability]
  let input: Record<string, unknown>
  if (wrapKey) {
    const identity: Record<string, unknown> = {}
    const wrapped: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(inputArgs)) {
      if (IDENTITY_FIELDS.has(k)) {
        identity[k] = v
      } else {
        wrapped[k] = v
      }
    }
    input = { ...identity, [wrapKey]: wrapped }
  } else {
    input = inputArgs
  }

  return {
    payload: {
      vaultRoot,
      request: {
        capability: capability as CapabilityInvokeRequest['capability'],
        input,
        actor: { kind: actorKind as 'agent' | 'human' | 'system', id: actorId },
        dryRun,
      },
    },
    warnings,
  }
}
