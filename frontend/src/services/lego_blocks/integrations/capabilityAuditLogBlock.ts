import { addLinesBlock, changeFileBlock } from '@/services/lego_blocks/integrations/changeFileBlock'
import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'

export interface CapabilityAuditEntry {
  auditId: string
  timestamp: string
  requestId: string
  capability: string
  actorKind: 'human' | 'agent' | 'system'
  actorId?: string
  dryRun: boolean
  ok: boolean
  inputHash: string
  touchedPaths: string[]
  warnings: string[]
  errorCode?: string
  errorMessage?: string
}

const AUDIT_FILE = '.thinking-space/audit/capability-audit.log'

export async function writeCapabilityAuditEntry(
  entry: CapabilityAuditEntry,
  fs?: VaultFS,
): Promise<void> {
  if (!fs) return

  // Several agents at once: each line goes after those that are there by then
  await changeFileBlock(AUDIT_FILE, now => addLinesBlock(now, [JSON.stringify(entry)]), fs)
}

export function createCapabilityInputHash(value: unknown): string {
  const stable = stableStringify(value)
  return hashString(stable)
}

function stableStringify(value: unknown): string {
  if (value === null || value === undefined) return 'null'
  if (typeof value !== 'object') return JSON.stringify(value)

  if (Array.isArray(value)) {
    return `[${value.map(item => stableStringify(item)).join(',')}]`
  }

  const record = value as Record<string, unknown>
  const keys = Object.keys(record).sort()
  return `{${keys.map(key => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(',')}}`
}

function hashString(value: string): string {
  let hash = 5381
  for (let i = 0; i < value.length; i += 1) {
    hash = ((hash << 5) + hash) ^ value.charCodeAt(i)
  }
  return `h${(hash >>> 0).toString(16)}`
}
