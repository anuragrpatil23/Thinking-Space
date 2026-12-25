// How an answer is printed: as JSON or as text, brief or in full.

import { inspect } from 'node:util'
import { answersInWords, plainAnswer } from './plainAnswer'

export type CliOutputFormat = 'json' | 'text'
export type CliOutputVerbosity = 'brief' | 'full'

function normalizeOutputFormat(value: string | undefined): CliOutputFormat | null {
  const normalized = (value || '').trim().toLowerCase()
  if (normalized === 'json') return 'json'
  if (normalized === 'text') return 'text'
  return null
}

function normalizeOutputVerbosity(value: string | undefined): CliOutputVerbosity | null {
  const normalized = (value || '').trim().toLowerCase()
  if (normalized === 'brief') return 'brief'
  if (normalized === 'full') return 'full'
  if (normalized === '1' || normalized === 'true' || normalized === 'yes') return 'brief'
  if (normalized === '0' || normalized === 'false' || normalized === 'no') return 'full'
  return null
}

export function resolveOutputFormat(
  args: string[],
  options?: { envFormat?: string; isTTY?: boolean },
): { format: CliOutputFormat; verbosity: CliOutputVerbosity; isWhole: boolean; args: string[] } {
  let explicit: CliOutputFormat | null = null
  let explicitVerbosity: CliOutputVerbosity | null = null
  const passthrough = [...args]
  while (passthrough.length > 0) {
    const head = passthrough[0]
    if (head === '--json') {
      explicit = 'json'
      passthrough.shift()
      continue
    }
    if (head === '--text') {
      explicit = 'text'
      passthrough.shift()
      continue
    }
    if (head === '--brief') {
      explicitVerbosity = 'brief'
      passthrough.shift()
      continue
    }
    if (head === '--full') {
      explicitVerbosity = 'full'
      passthrough.shift()
      continue
    }
    break
  }

  const envFormat = normalizeOutputFormat(options?.envFormat ?? process.env.LTM_OUTPUT_FORMAT)
  const envVerbosity = normalizeOutputVerbosity(process.env.LTM_OUTPUT_BRIEF)
  const isTTY = options?.isTTY ?? Boolean(process.stdout.isTTY)
  const format = explicit ?? envFormat ?? (isTTY || answersInWords(passthrough) ? 'text' : 'json')
  const verbosity = explicitVerbosity ?? envVerbosity ?? 'full'
  // Everything is given to who asked for it by name; what a session gets without asking is in leanAnswer.ts
  const isWhole = explicit === 'json' || envFormat === 'json' || explicitVerbosity === 'full'
  return { format, verbosity, isWhole, args: passthrough }
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

export function asString(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed || null
}

function indentText(value: string, spaces = 2): string {
  const prefix = ' '.repeat(spaces)
  return value
    .split('\n')
    .map(line => `${prefix}${line}`)
    .join('\n')
}

function formatUnknown(value: unknown): string {
  return inspect(value, {
    depth: 5,
    colors: Boolean(process.stdout.isTTY),
    compact: false,
    breakLength: 100,
  })
}

function nodeLabel(node: Record<string, unknown>): string {
  const ticket = asString(node.ticket)
  const title = asString(node.title)
  const key = asString(node.key)
  if (ticket && title && !title.startsWith(ticket)) return `${ticket} - ${title}`
  return ticket || title || key || 'Untitled node'
}

function nodeSummary(node: Record<string, unknown>): string {
  const bits: string[] = []
  const type = asString(node.type)
  const status = asString(node.status)
  const taskStatus = asString(node.taskStatus)
  const owner = asString(node.owner)
  if (type) bits.push(type)
  const label = nodeLabel(node)
  bits.push(label)
  if (status) bits.push(`status:${status}`)
  if (taskStatus) bits.push(`task:${taskStatus}`)
  if (owner) bits.push(`owner:${owner}`)
  return bits.join(' | ')
}

function renderNodesSection(nodes: unknown[], heading: string): string[] {
  const lines: string[] = []
  lines.push(`${heading}: ${nodes.length}`)
  const maxRows = 12
  const rows = nodes.slice(0, maxRows)
  rows.forEach((entry, index) => {
    const record = asRecord(entry)
    if (!record) {
      lines.push(`  ${index + 1}. ${String(entry)}`)
      return
    }
    lines.push(`  ${index + 1}. ${nodeSummary(record)}`)
  })
  if (nodes.length > maxRows) {
    lines.push(`  ... ${nodes.length - maxRows} more`)
  }
  return lines
}

function renderListOutput(payload: unknown): string {
  const record = asRecord(payload)
  const capabilities = Array.isArray(record?.capabilities) ? record!.capabilities : []
  const lines: string[] = []

  lines.push(`Capabilities (${capabilities.length})`)
  for (const capability of capabilities) {
    const entry = asRecord(capability)
    if (!entry) continue
    const name = asString(entry.name) || '<unknown>'
    const mode = entry.readOnly === true ? 'read' : 'write'
    const description = (asString(entry.description) || '').replace(/(?<=[a-z)]{2}\.) [A-Z][\s\S]*$/, '')
    lines.push(`- ${name} [${mode}]${description ? `: ${description}` : ''}`)
  }
  lines.push('')
  lines.push('Tip: run thinkspc <capability> --help for usage examples.')
  return lines.join('\n')
}

function renderListOutputBrief(payload: unknown): string {
  const record = asRecord(payload)
  const capabilities = Array.isArray(record?.capabilities) ? record!.capabilities : []
  const names = capabilities
    .map((capability) => asRecord(capability))
    .filter((entry): entry is Record<string, unknown> => Boolean(entry))
    .map((entry) => asString(entry.name))
    .filter((name): name is string => Boolean(name))
  return `Capabilities (${names.length}): ${names.join(', ')}`
}

function renderInvokeOutput(payload: unknown): string {
  const record = asRecord(payload)
  if (!record) return formatUnknown(payload)

  const capability = asString(record.capability) || '<unknown>'
  const ok = record.ok === true
  const failed = record.ok === false
  if (!ok && !failed) return formatUnknown(payload)

  const said = ok ? plainAnswer(asRecord(record.data) ?? {}) : null
  if (said) return said

  const lines: string[] = []
  lines.push(`${ok ? 'Success' : 'Failure'}: ${capability}`)

  const requestId = asString(record.requestId)
  const auditId = asString(record.auditId)
  if (requestId) lines.push(`Request: ${requestId}`)
  if (auditId) lines.push(`Audit: ${auditId}`)

  const actor = asRecord(record.actor)
  if (actor) {
    const actorKind = asString(actor.kind) || 'unknown'
    const actorId = asString(actor.id) || 'unknown'
    lines.push(`Actor: ${actorKind}/${actorId}`)
  }

  const warnings = Array.isArray(record.warnings) ? record.warnings : []
  if (warnings.length > 0) {
    lines.push('Warnings:')
    warnings.forEach((warning) => lines.push(`- ${String(warning)}`))
  }

  if (!ok) {
    const error = asRecord(record.error)
    if (error) {
      lines.push(`Error: ${asString(error.code) || 'UNKNOWN'} - ${asString(error.message) || 'Unknown error'}`)
    }
    return lines.join('\n')
  }

  const data = asRecord(record.data)
  if (!data) {
    lines.push('Data:')
    lines.push(indentText(formatUnknown(record.data)))
    return lines.join('\n')
  }

  if (Array.isArray(data.nodes)) {
    lines.push(...renderNodesSection(data.nodes, 'Nodes'))
    return lines.join('\n')
  }

  if (data.node) {
    const node = asRecord(data.node)
    if (node) {
      lines.push('Node:')
      lines.push(`  ${nodeSummary(node)}`)
      const filePath = asString(node.filePath)
      if (filePath) lines.push(`  file: ${filePath}`)
      return lines.join('\n')
    }
  }

  const dataPath = asString(data.path)
  if (dataPath) lines.push(`Path: ${dataPath}`)
  if (Array.isArray(data.likely_impacted)) {
    lines.push(`Likely impacted: ${data.likely_impacted.length}`)
    data.likely_impacted.slice(0, 12).forEach((entry) => lines.push(`  - ${String(entry)}`))
  }
  if (Array.isArray(data.missing_candidates)) {
    lines.push(`Missing candidates: ${data.missing_candidates.length}`)
    data.missing_candidates.slice(0, 12).forEach((entry) => lines.push(`  - ${String(entry)}`))
  }
  if (Array.isArray(data.missing_canonical_pages)) {
    lines.push(`Missing canonical pages: ${data.missing_canonical_pages.length}`)
    data.missing_canonical_pages.slice(0, 12).forEach((entry) => lines.push(`  - ${String(entry)}`))
  }
  if (Array.isArray(data.stale_pages)) {
    lines.push(`Stale pages: ${data.stale_pages.length}`)
    data.stale_pages.slice(0, 12).forEach((entry) => lines.push(`  - ${String(entry)}`))
  }

  lines.push('Data:')
  lines.push(indentText(formatUnknown(data)))
  return lines.join('\n')
}

function renderInvokeOutputBrief(payload: unknown): string {
  const record = asRecord(payload)
  if (!record) return formatUnknown(payload)

  const capability = asString(record.capability) || '<unknown>'
  const ok = record.ok === true
  const failed = record.ok === false
  if (!ok && !failed) return formatUnknown(payload)

  if (!ok) {
    const error = asRecord(record.error)
    if (error) {
      return `Failure: ${capability}\nError: ${asString(error.code) || 'UNKNOWN'} - ${asString(error.message) || 'Unknown error'}`
    }
    return `Failure: ${capability}`
  }

  const lines: string[] = [`Success: ${capability}`]
  const data = asRecord(record.data)
  if (!data) return lines.join('\n')
  const said = plainAnswer(data)
  if (said) return said

  if (Array.isArray(data.nodes)) {
    const nodes = data.nodes.slice(0, 5)
    lines.push(`Nodes: ${data.nodes.length}`)
    nodes.forEach((entry, index) => {
      const rec = asRecord(entry)
      lines.push(`  ${index + 1}. ${rec ? nodeSummary(rec) : String(entry)}`)
    })
    if (data.nodes.length > nodes.length) {
      lines.push(`  ... ${data.nodes.length - nodes.length} more`)
    }
    return lines.join('\n')
  }

  if (data.node) {
    const node = asRecord(data.node)
    if (node) {
      lines.push(`Node: ${nodeSummary(node)}`)
      return lines.join('\n')
    }
  }

  const dataPath = asString(data.path)
  if (dataPath) lines.push(`Path: ${dataPath}`)
  // Whatever has no words of its own here: said, and not left at "Success"
  else lines.push(JSON.stringify(data))

  return lines.join('\n')
}

export function writeText(text: string): void {
  process.stdout.write(`${text}\n`)
}

export function writeOutput(
  payload: unknown,
  format: CliOutputFormat,
  context: 'list' | 'invoke',
  verbosity: CliOutputVerbosity,
): void {
  if (format === 'json') {
    writeJson(payload)
    return
  }
  if (context === 'list') {
    writeText(verbosity === 'brief' ? renderListOutputBrief(payload) : renderListOutput(payload))
    return
  }
  writeText(verbosity === 'brief' ? renderInvokeOutputBrief(payload) : renderInvokeOutput(payload))
}

export function writeJson(payload: unknown): void {
  process.stdout.write(`${JSON.stringify(payload)}\n`)
}
