// How a note's record is made ready for the index (dbBlock): what its indexes need
// to hold, and the one lowercase text that search reads. No database here.

import type { NodeRecord } from '@/services/lego_blocks/integrations/dbBlock'

/** The row as it is written: empty lists and names out, and what search looks through worked out once. */
export function nodeRecordForStorageBlock(record: Omit<NodeRecord, 'id'>): Omit<NodeRecord, 'id'> {
  // Use structuredClone instead of JSON round-trip for deep copy (faster, handles more types)
  const metadata = record.metadata
    ? structuredClone(record.metadata)
    : undefined

  // Ensure parent has sentinel value '' for indexed root-node queries
  const parent = record.parent || ''

  const tags = (record.tags ?? []).filter(Boolean)
  const projectPresetTags = record.projectPresetTags?.filter(Boolean)
  const metadataText = record.metadataText ?? buildMetadataSearchText(metadata)

  // Pre-compute searchText for fast full-text search without loading all records
  const searchText = buildSearchText(record, tags, projectPresetTags, metadataText)

  // Empty-string uuid/key must not occupy a slot on the unique `&uuid`/`&key`
  // indexes — coerce them to undefined so Dexie excludes them (and so multiple
  // such notes can coexist instead of clobbering one another).
  const uuid = (typeof record.uuid === 'string' && record.uuid.trim()) ? record.uuid : (undefined as unknown as string)
  const key = (typeof record.key === 'string' && record.key.trim()) ? record.key : (undefined as unknown as string)

  return {
    ...record,
    uuid,
    key,
    parent,
    dependsOn: record.dependsOn?.filter(Boolean),
    blockedBy: record.blockedBy?.filter(Boolean),
    acceptanceCriteria: record.acceptanceCriteria?.filter(Boolean),
    artifacts: record.artifacts?.filter(Boolean),
    relatedNodes: record.relatedNodes?.filter(Boolean),
    metadata,
    metadataKeys: (record.metadataKeys ?? extractMetadataKeys(metadata)).filter(Boolean),
    metadataText,
    tags,
    projectPresetTags,
    searchText,
  }
}

function buildSearchText(
  record: Omit<NodeRecord, 'id'>,
  tags: string[],
  projectPresetTags: string[] | undefined,
  metadataText: string,
): string {
  // Build a single lowercase string at upsert time so search never needs to reconstruct it
  const parts: string[] = [
    record.title,
    record.key,
  ]
  if (tags.length > 0) parts.push(tags.join(' '))
  if (projectPresetTags && projectPresetTags.length > 0) parts.push(projectPresetTags.join(' '))
  if (record.bodyExcerpt) parts.push(record.bodyExcerpt)
  if (record.aiSummary) parts.push(record.aiSummary)
  if (record.taskId) parts.push(record.taskId)
  if (record.taskStatus) parts.push(record.taskStatus)
  if (record.owner) parts.push(record.owner)
  if (record.agentName) parts.push(record.agentName)
  if (record.recordKind) parts.push(record.recordKind)
  if (record.description) parts.push(record.description)
  if (metadataText) parts.push(metadataText)
  return parts.join(' ').toLowerCase()
}

function extractMetadataKeys(metadata: Record<string, unknown> | undefined): string[] {
  if (!metadata) return []
  const keys = new Set<string>()
  collectMetadataKeys('', metadata, keys)
  return [...keys]
}

function collectMetadataKeys(prefix: string, value: unknown, out: Set<string>): void {
  if (value === null || value === undefined) return
  if (Array.isArray(value)) {
    for (const item of value) {
      collectMetadataKeys(prefix, item, out)
    }
    return
  }
  if (typeof value !== 'object') return

  const record = value as Record<string, unknown>
  for (const [key, inner] of Object.entries(record)) {
    const path = prefix ? `${prefix}.${key}` : key
    out.add(path)
    collectMetadataKeys(path, inner, out)
  }
}

function buildMetadataSearchText(metadata: Record<string, unknown> | undefined): string {
  if (!metadata) return ''
  const values: string[] = []
  collectMetadataValues(metadata, values)
  return values.join(' ').toLowerCase()
}

function collectMetadataValues(value: unknown, out: string[]): void {
  if (value === null || value === undefined) return

  if (Array.isArray(value)) {
    for (const item of value) {
      collectMetadataValues(item, out)
    }
    return
  }

  if (typeof value === 'object') {
    const record = value as Record<string, unknown>
    for (const [key, inner] of Object.entries(record)) {
      out.push(key)
      collectMetadataValues(inner, out)
    }
    return
  }

  out.push(String(value))
}
