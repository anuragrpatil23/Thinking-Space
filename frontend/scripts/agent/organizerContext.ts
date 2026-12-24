// `thinkspc organizer.context`: a link to the organizer turned into the commands an agent would use.

import { asString } from './answerText'
import { parseCLIArgs } from './commandLineArgs'

interface OrganizerContext {
  sourceUrl: string | null
  projectRoot: string | null
  tab: string | null
  query: string
  limit: number
}

function shellQuote(value: string): string {
  return `"${value.replace(/([\\`"$])/g, '\\$1')}"`
}

function parseHttpUrl(input: string): URL {
  try {
    return new URL(input)
  } catch {
    if (/^localhost(?::\d+)?\//.test(input)) {
      return new URL(`http://${input}`)
    }
    throw new Error(`Invalid URL: ${input}`)
  }
}

export function looksLikeHttpUrl(input: string): boolean {
  return /^https?:\/\//i.test(input) || /^localhost(?::\d+)?\//i.test(input)
}

function hashQueryParams(hashValue: string): URLSearchParams {
  const withoutHash = hashValue.startsWith('#') ? hashValue.slice(1) : hashValue
  const queryIndex = withoutHash.indexOf('?')
  if (queryIndex < 0) return new URLSearchParams()
  return new URLSearchParams(withoutHash.slice(queryIndex + 1))
}

export function parseOrganizerContextUrl(urlValue: string): { sourceUrl: string; projectRoot: string | null; tab: string | null } {
  const parsed = parseHttpUrl(urlValue)
  const queryParams = parsed.searchParams
  const hashParams = hashQueryParams(parsed.hash)

  const projectRoot = hashParams.get('projectRoot')
    ?? queryParams.get('projectRoot')
  const tab = hashParams.get('tab')
    ?? queryParams.get('tab')

  return {
    sourceUrl: parsed.toString(),
    projectRoot: projectRoot?.trim() || null,
    tab: tab?.trim() || null,
  }
}

export function buildOrganizerContextFromArgs(args: string[]): OrganizerContext {
  const { input } = parseCLIArgs('organizer.context', args)
  const urlValue = asString(input.url)
  const parsedFromUrl = urlValue ? parseOrganizerContextUrl(urlValue) : null

  const projectRoot = asString(input.projectRoot)
    ?? parsedFromUrl?.projectRoot
    ?? null
  const tab = asString(input.tab)
    ?? parsedFromUrl?.tab
    ?? 'backlog'
  const query = asString(input.query) ?? 'status active'
  const parsedLimit = typeof input.limit === 'number' && Number.isFinite(input.limit)
    ? Math.max(1, Math.trunc(input.limit))
    : 10

  return {
    sourceUrl: parsedFromUrl?.sourceUrl ?? null,
    projectRoot,
    tab,
    query,
    limit: parsedLimit,
  }
}

export function renderOrganizerContextHelp(): string {
  return [
    'Organizer agent context helper',
    '',
    'Usage:',
    '  thinkspc organizer.context --url "http://localhost:5173/thinking-space/thinking-organizer?tab=backlog&projectRoot=operations%2Fsfw"',
    '  thinkspc organizer.context --projectRoot operations/sfw --tab backlog',
    '  thinkspc organizer.context --projectRoot operations/sfw --query "taskStatus ready" --limit 20',
    '',
    'Purpose:',
    '  Converts human organizer links into agent-native capability command suggestions.',
  ].join('\n')
}

export function renderOrganizerContextOutput(context: OrganizerContext): string {
  const lines: string[] = []
  lines.push('Organizer agent context')
  if (context.sourceUrl) lines.push(`Source URL: ${context.sourceUrl}`)
  lines.push(`Project root: ${context.projectRoot || '(not provided)'}`)
  lines.push(`Tab: ${context.tab || '(not provided)'}`)
  lines.push(`Default query: ${context.query}`)
  lines.push(`Default limit: ${context.limit}`)
  lines.push('')
  lines.push('Recommended agent commands:')

  const projectRootArg = context.projectRoot
    ? ` --projectRoot ${shellQuote(context.projectRoot)}`
    : ''
  const queryArg = ` --query ${shellQuote(context.query)} --limit ${context.limit}`

  lines.push(`  thinkspc organizer.nodes.search${queryArg}${projectRootArg}`)
  lines.push(`  thinkspc organizer.nodes.search --query "taskStatus ready" --limit ${context.limit}${projectRootArg}`)
  lines.push('  thinkspc task.claim --uuid "<task-uuid>" --owner codex-cli')
  lines.push('  thinkspc comment.add --uuid "<task-uuid>" --text "Progress update" --addedBy codex-cli')
  lines.push('  thinkspc task.update_status --uuid "<task-uuid>" --taskStatus done')

  return lines.join('\n')
}
