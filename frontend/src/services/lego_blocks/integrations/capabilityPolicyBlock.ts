import type { NodeType } from '@/services/lego_blocks/units/yamlNoteBlock'
import type { CapabilityActor, CapabilityEntryBlock } from '@/services/lego_blocks/units/capabilityAreaBlock'

const MAX_INPUT_BYTES = 64_000

const STORAGE_KEY = 'ltm-capability-policy'

export interface CapabilityPolicy {
  allowedWritableProjectRoots?: string[]
  allowedProjectRoots?: string[]
  allowedNodeTypes?: NodeType[]
  allowedRecordKinds?: string[]
  allowAgentWrites: boolean
  allowAgentDestructive: boolean
  maxInputBytes: number
}

export function validateCapabilityPolicy(params: {
  capability: string
  /** The capability's own word for what it does, so that no second list can disagree with it. */
  does: Pick<CapabilityEntryBlock<never, unknown>, 'readOnly' | 'destructive'>
  input: unknown
  actor: CapabilityActor
}): void {
  const policy = getCapabilityPolicy()
  const inputSize = encodeUtf8Size(JSON.stringify(params.input ?? {}))
  if (inputSize > policy.maxInputBytes) {
    throw new Error(`Capability input exceeds max payload size (${policy.maxInputBytes} bytes).`)
  }

  if (params.actor.kind === 'agent') {
    if (!policy.allowAgentWrites && !params.does.readOnly) {
      throw new Error(`Agent writes are blocked by policy for capability: ${params.capability}`)
    }

    if (!policy.allowAgentDestructive && params.does.destructive) {
      throw new Error(`Agent destructive action is blocked by policy for capability: ${params.capability}`)
    }
  }

  const input = params.input as Record<string, unknown>
  const type = input.type
  if (type && typeof type === 'string' && policy.allowedNodeTypes && policy.allowedNodeTypes.length > 0) {
    if (!policy.allowedNodeTypes.includes(type as NodeType)) {
      throw new Error(`Node type "${type}" is blocked by policy.`)
    }
  }

  const projectRoot = input.projectRoot
  if (
    projectRoot &&
    typeof projectRoot === 'string' &&
    policy.allowedProjectRoots &&
    policy.allowedProjectRoots.length > 0
  ) {
    if (!isAmongRoots(projectRoot, policy.allowedProjectRoots)) {
      throw new Error(`Project root "${projectRoot}" is blocked by policy.`)
    }
  }

  if (
    projectRoot &&
    typeof projectRoot === 'string' &&
    !params.does.readOnly &&
    policy.allowedWritableProjectRoots &&
    policy.allowedWritableProjectRoots.length > 0
  ) {
    if (!isAmongRoots(projectRoot, policy.allowedWritableProjectRoots)) {
      throw new Error(`Writable project root "${projectRoot}" is blocked by policy.`)
    }
  }

  const recordKind = extractRecordKind(input)
  if (
    recordKind &&
    policy.allowedRecordKinds &&
    policy.allowedRecordKinds.length > 0 &&
    !policy.allowedRecordKinds.includes(recordKind)
  ) {
    throw new Error(`record_kind "${recordKind}" is blocked by policy.`)
  }
}

/** For a capability whose input names a node, so its project is known only once the node is read. */
export function assertWritableProjectRootBlock(projectRoot: string | undefined, capability: string): void {
  if (!projectRoot) return
  const allowed = getCapabilityPolicy().allowedWritableProjectRoots
  if (!allowed || allowed.length === 0 || isAmongRoots(projectRoot, allowed)) return
  throw new Error(`Writable project root "${projectRoot}" is blocked for ${capability}.`)
}

export function getCapabilityPolicy(): CapabilityPolicy {
  const fallback: CapabilityPolicy = {
    allowAgentWrites: true,
    allowAgentDestructive: true,
    maxInputBytes: MAX_INPUT_BYTES,
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<CapabilityPolicy>
    return {
      allowAgentWrites: parsed.allowAgentWrites ?? fallback.allowAgentWrites,
      allowAgentDestructive: parsed.allowAgentDestructive ?? fallback.allowAgentDestructive,
      maxInputBytes: parsed.maxInputBytes ?? fallback.maxInputBytes,
      allowedWritableProjectRoots: Array.isArray(parsed.allowedWritableProjectRoots)
        ? parsed.allowedWritableProjectRoots.filter(v => typeof v === 'string')
        : undefined,
      allowedProjectRoots: Array.isArray(parsed.allowedProjectRoots)
        ? parsed.allowedProjectRoots.filter(v => typeof v === 'string')
        : undefined,
      allowedNodeTypes: Array.isArray(parsed.allowedNodeTypes)
        ? parsed.allowedNodeTypes.filter(v => typeof v === 'string') as NodeType[]
        : undefined,
      allowedRecordKinds: Array.isArray(parsed.allowedRecordKinds)
        ? parsed.allowedRecordKinds.filter(v => typeof v === 'string')
        : undefined,
    }
  } catch {
    return fallback
  }
}

function encodeUtf8Size(value: string): number {
  return new TextEncoder().encode(value).length
}

function isAmongRoots(projectRoot: string, roots: string[]): boolean {
  const normalized = normalizePath(projectRoot)
  return roots.some(root => normalizePath(root) === normalized)
}

function normalizePath(value: string): string {
  return value.replace(/\\/g, '/').replace(/\/+$/g, '')
}

function extractRecordKind(input: Record<string, unknown>): string | null {
  if (typeof input.record_kind === 'string' && input.record_kind.trim()) {
    return input.record_kind.trim()
  }

  const extraFields = input.extraFields
  if (extraFields && typeof extraFields === 'object') {
    const record = extraFields as Record<string, unknown>
    if (typeof record.record_kind === 'string' && record.record_kind.trim()) {
      return record.record_kind.trim()
    }
  }

  const updates = input.updates
  if (updates && typeof updates === 'object') {
    const record = updates as Record<string, unknown>
    if (typeof record.record_kind === 'string' && record.record_kind.trim()) {
      return record.record_kind.trim()
    }
    const updateExtra = record.extraFields
    if (updateExtra && typeof updateExtra === 'object') {
      const extra = updateExtra as Record<string, unknown>
      if (typeof extra.record_kind === 'string' && extra.record_kind.trim()) {
        return extra.record_kind.trim()
      }
    }
  }

  return null
}
