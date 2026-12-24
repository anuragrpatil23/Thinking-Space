// Keeps a node's type, record kind and task status saying the same thing, and an
// epic's status in step with the tasks under it.

import { isoDayLocalBlock } from '@/services/lego_blocks/units/localDateBlock'
import type { NodeRecord } from '@/services/lego_blocks/integrations/dbBlock'
import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import {
  deriveEpicStatusFromTaskStatuses,
  isTaskLikeNode,
  nodeStatusFromTaskStatus,
  normalizeTaskStatus,
  taskStatusFromNodeStatus,
} from '@/services/lego_blocks/integrations/statusPolicyBlock'
import { listAllYamlNodes, updateYamlNode } from '@/services/orchestrators/yamlHierarchyOrch'
import type { OrganizerCapabilityInputs } from './organizerCapabilitiesOrch'

type CreateInput = OrganizerCapabilityInputs['organizer.node.create']
type NodeUpdates = OrganizerCapabilityInputs['organizer.node.update']['updates']

export function withStatusInStepOnCreate(
  payload: CreateInput,
): CreateInput {
  const extra = payload.extraFields ? { ...payload.extraFields } : {}
  const recordKind = typeof extra.record_kind === 'string' ? extra.record_kind.trim() : undefined
  const rawTaskStatus = typeof extra.task_status === 'string' ? extra.task_status : undefined
  const normalizedTaskStatus = normalizeTaskStatus(rawTaskStatus)
  const taskType = payload.type === 'task' || recordKind === 'task' || !!normalizedTaskStatus
  const nextType = taskType ? 'task' : payload.type

  const normalizedExtra: Record<string, unknown> = {
    ...extra,
    record_kind: nextType,
  }
  if (nextType === 'task') normalizedExtra.task_status = normalizedTaskStatus ?? 'in_progress'
  else delete normalizedExtra.task_status

  return {
    ...payload,
    type: nextType,
    extraFields: normalizedExtra,
  }
}

export function withStatusInStepOnUpdate(
  existing: NodeRecord,
  updates: NodeUpdates,
): NodeUpdates {
  const normalized: NodeUpdates = {
    ...updates,
    extraFields: updates.extraFields ? { ...updates.extraFields } : undefined,
  }

  const extraFields = normalized.extraFields ? { ...normalized.extraFields } : {}
  if (existing.type === 'epic' && normalized.status !== undefined) {
    if (normalized.status === 'completed') {
      const explicitEpicCompletedAt = normalizeEpicCompletedDate(
        typeof extraFields.epic_completed_at === 'string'
          ? extraFields.epic_completed_at
          : undefined,
      )
      if (!explicitEpicCompletedAt && !normalizeEpicCompletedDate(existing.epicCompletedAt)) {
        extraFields.epic_completed_at = currentDateStamp()
      }
    } else {
      extraFields.epic_completed_at = null
    }
  }

  const nextRecordKind = typeof extraFields.record_kind === 'string'
    ? extraFields.record_kind.trim()
    : existing.recordKind
  let nextType = normalized.type ?? existing.type
  const rawTaskStatus = typeof extraFields.task_status === 'string' ? extraFields.task_status : undefined
  const normalizedTaskStatus = normalizeTaskStatus(rawTaskStatus)
  if (nextType === 'task' || nextRecordKind === 'task' || normalizedTaskStatus || isTaskLikeNode(existing)) {
    nextType = 'task'
  }
  normalized.type = nextType

  if (normalizedTaskStatus) {
    extraFields.task_status = normalizedTaskStatus
    normalized.status = nodeStatusFromTaskStatus(normalizedTaskStatus)
  } else if (nextType === 'task' && normalized.status) {
    extraFields.task_status = taskStatusFromNodeStatus(normalized.status)
  } else if (nextType !== 'task') {
    delete extraFields.task_status
  }

  extraFields.record_kind = nextType
  normalized.extraFields = extraFields

  return normalized
}

/** Every epic above a node that was changed, moved or removed. */
export async function keepEpicStatusInStepOrch(params: {
  changedNodes: NodeRecord[]
  changedParentKeys?: Array<string | null | undefined>
  skipEpicKeys?: string[]
  fs?: VaultFS
}): Promise<void> {
  const allNodes = await listAllYamlNodes()
  if (allNodes.length === 0) return

  const nodesByKey = new Map(allNodes.map(node => [node.key, node]))
  const childrenByParent = new Map<string, NodeRecord[]>()
  for (const node of allNodes) {
    if (!node.parent) continue
    const siblings = childrenByParent.get(node.parent) ?? []
    siblings.push(node)
    childrenByParent.set(node.parent, siblings)
  }

  const candidateEpicKeys = new Set<string>()

  const visitAncestors = (startParentKey: string | null | undefined) => {
    let cursor = startParentKey ?? undefined
    const seen = new Set<string>()
    while (cursor && !seen.has(cursor)) {
      seen.add(cursor)
      const node = nodesByKey.get(cursor)
      if (!node) break
      if (node.type === 'epic') candidateEpicKeys.add(node.key)
      cursor = node.parent
    }
  }

  for (const node of params.changedNodes) {
    if (node.type === 'epic' && node.key) candidateEpicKeys.add(node.key)
    visitAncestors(node.parent)
  }
  for (const parentKey of params.changedParentKeys ?? []) {
    visitAncestors(parentKey)
  }

  if (candidateEpicKeys.size === 0) return

  const skipEpicKeys = new Set(
    (params.skipEpicKeys ?? [])
      .map(key => key.trim())
      .filter(Boolean),
  )

  for (const epicKey of candidateEpicKeys) {
    if (skipEpicKeys.has(epicKey)) continue
    const epic = nodesByKey.get(epicKey)
    if (!epic?.uuid || epic.type !== 'epic') continue // without a uuid it is not the app's to write
    const taskStatuses = collectDescendantTaskStatuses(epic.key, childrenByParent)
    const derivedStatus = deriveEpicStatusFromTaskStatuses(taskStatuses)
    if (!derivedStatus) continue

    const normalizedEpicCompletedAt = normalizeEpicCompletedDate(epic.epicCompletedAt)
    const shouldUpdateStatus = derivedStatus !== epic.status
    const shouldSetCompletionDate = (
      derivedStatus === 'completed' &&
      epic.status !== 'completed' &&
      !normalizedEpicCompletedAt
    )
    if (!shouldUpdateStatus && !shouldSetCompletionDate) continue

    const updated = await updateYamlNode(epic.uuid, {
      status: shouldUpdateStatus ? derivedStatus : undefined,
      extraFields: shouldSetCompletionDate
        ? { epic_completed_at: currentDateStamp() }
        : undefined,
    }, params.fs)
    nodesByKey.set(updated.key, updated)
  }
}

function collectDescendantTaskStatuses(
  rootKey: string,
  childrenByParent: Map<string, NodeRecord[]>,
): Array<string | undefined> {
  const collected: Array<string | undefined> = []
  const seen = new Set<string>()
  const stack = [...(childrenByParent.get(rootKey) ?? [])]

  while (stack.length > 0) {
    const current = stack.pop()!
    if (seen.has(current.key)) continue
    seen.add(current.key)

    if (isTaskLikeNode(current)) {
      collected.push(current.taskStatus ?? 'in_progress')
    }

    const children = childrenByParent.get(current.key)
    if (!children || children.length === 0) continue
    for (const child of children) stack.push(child)
  }

  return collected
}

function currentDateStamp(): string {
  return isoDayLocalBlock(new Date())
}

function normalizeEpicCompletedDate(value: string | undefined): string | undefined {
  if (!value) return undefined
  const trimmed = value.trim()
  if (!trimmed) return undefined
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed
  const parsed = new Date(trimmed)
  if (Number.isNaN(parsed.getTime())) return undefined
  return parsed.toISOString().slice(0, 10)
}
