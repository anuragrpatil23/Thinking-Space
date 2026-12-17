import { BookOpen, Folder, FolderTree, Handshake, Layers, Lightbulb, ListChecks, MessageSquare, Play } from 'lucide-react'
import type { ComponentType, DragEvent } from 'react'
import { cn } from '@/lib/utils'
import type { NodeRecord } from '@/services/lego_blocks/integrations/dbBlock'
import { normalizeTagBlock, normalizeTagListBlock } from '@/services/lego_blocks/units/tagBlock'
import { normalizeVaultRelPathBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'
import type { NodePriority, NodeStatus, NodeType, YAMLCommentEntry } from '@/services/lego_blocks/units/yamlNoteBlock'

export function iconForNodeType(type: NodeType): ComponentType<{ className?: string }> {
  if (type === 'program') return FolderTree
  if (type === 'epic') return Layers
  if (type === 'idea_bucket') return BookOpen
  if (type === 'idea') return Lightbulb
  if (type === 'thought_bucket') return Folder
  if (type === 'thought') return MessageSquare
  if (type === 'task') return ListChecks
  if (type === 'run') return Play
  if (type === 'handoff') return Handshake
  return Lightbulb
}

export function iconColorForNodeType(type: NodeType): string {
  if (type === 'program') return 'text-link'
  if (type === 'epic') return 'text-tone-violet'
  if (type === 'idea_bucket') return 'text-tone-indigo'
  if (type === 'idea') return 'text-warning'
  if (type === 'thought_bucket') return 'text-success'
  if (type === 'thought') return 'text-tone-cyan'
  if (type === 'task') return 'text-destructive'
  if (type === 'run') return 'text-tone-blue'
  if (type === 'handoff') return 'text-tone-fuchsia'
  return 'text-muted-foreground'
}

export const TASK_STATUS_COLORS = {
  ready: 'bg-tone-indigo-vivid/15 text-tone-indigo',
  in_progress: 'bg-success-vivid/15 text-success-strong',
  blocked: 'bg-warning-vivid/15 text-warning-strong',
  done: 'bg-tone-blue-vivid/15 text-tone-blue',
  cancelled: 'bg-muted-foreground/15 text-muted-foreground',
} as const

export const TASK_STATUS_OPTIONS = ['ready', 'in_progress', 'blocked', 'done', 'cancelled'] as const

export type TaskStatusOption = (typeof TASK_STATUS_OPTIONS)[number]

const PRIORITY_COLORS: Record<NonNullable<NodePriority>, string> = {
  low: 'bg-muted-foreground/70',
  medium: 'bg-tone-blue-vivid',
  high: 'bg-warning-vivid',
  critical: 'bg-destructive-vivid',
}

export function taskStatusLabel(taskStatus: TaskStatusOption): string {
  return taskStatus.replace(/_/g, ' ')
}

export const EPIC_BORDER_PALETTE = [
  'border-l-tone-blue-vivid',
  'border-l-tone-violet-vivid',
  'border-l-success-vivid',
  'border-l-warning-vivid',
  'border-l-tone-rose-vivid',
  'border-l-tone-cyan-vivid',
  'border-l-tone-fuchsia-vivid',
  'border-l-tone-lime-vivid',
]

export const EPIC_ICON_COLOR_BY_BORDER: Record<string, string> = {
  'border-l-tone-blue-vivid': 'text-tone-blue',
  'border-l-tone-violet-vivid': 'text-tone-violet',
  'border-l-success-vivid': 'text-success',
  'border-l-warning-vivid': 'text-warning',
  'border-l-tone-rose-vivid': 'text-tone-rose',
  'border-l-tone-cyan-vivid': 'text-tone-cyan',
  'border-l-tone-fuchsia-vivid': 'text-tone-fuchsia',
  'border-l-tone-lime-vivid': 'text-tone-lime',
  'border-l-info-vivid': 'text-link',
  'border-l-destructive-vivid': 'text-destructive',
  'border-l-tone-teal-vivid': 'text-tone-teal',
  'border-l-tone-indigo-vivid': 'text-tone-indigo',
  'border-l-tone-orange-vivid': 'text-tone-orange',
}

export const NEW_ROW_HIGHLIGHT_MS = 2200

export const ROOT_INPUT_KEY = '__root__'

export type DropEdge = 'before' | 'after'

export interface ChildStateBlock {
  loading: boolean
  loaded: boolean
  nodes: NodeRecord[]
  error: string | null
}

export function formatRowOrdinal(index: number): string {
  if (!Number.isFinite(index) || index < 0) return '0'
  return String(index + 1)
}

/** A stored date as the `YYYY-MM-DD` a date input takes; '' when there is none. */
export function toDateInputValue(value: string | undefined): string {
  if (!value) return ''
  const trimmed = value.trim()
  if (!trimmed) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed
  const parsed = new Date(trimmed)
  if (Number.isNaN(parsed.getTime())) return ''
  return parsed.toISOString().slice(0, 10)
}

export function selectedPresetTagsForNode(
  node: NodeRecord,
  projectPresetTagsByRoot: Record<string, string[]>,
): string[] {
  const projectRoot = normalizeVaultRelPathBlock(node.projectRoot ?? '')
  if (!projectRoot) return []
  const presetTags = projectPresetTagsByRoot[projectRoot] ?? []
  if (presetTags.length === 0) return []
  const presetLookup = new Set(presetTags.map(tag => normalizeTagBlock(tag).toLowerCase()).filter(Boolean))
  const assignedProjectPresetTags = normalizeTagListBlock(node.projectPresetTags ?? [])
  if (assignedProjectPresetTags.length > 0) {
    return assignedProjectPresetTags.filter(tag => presetLookup.has(normalizeTagBlock(tag).toLowerCase()))
  }
  // Backward-compat fallback for older notes where project selections were merged into `tags`.
  return (node.tags ?? []).filter(tag => presetLookup.has(normalizeTagBlock(tag).toLowerCase()))
}

export function compactTagList(tags: string[], limit = Infinity): { visible: string[]; hiddenCount: number } {
  if (tags.length <= limit) return { visible: tags, hiddenCount: 0 }
  return {
    visible: tags.slice(0, limit),
    hiddenCount: tags.length - limit,
  }
}

export function TaskStatusBadge({ taskStatus }: { taskStatus: TaskStatusOption }) {
  return (
    <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-micro font-medium', TASK_STATUS_COLORS[taskStatus])}>
      {taskStatus}
    </span>
  )
}

export function PriorityDot({ priority }: { priority?: NodePriority }) {
  if (!priority) return null
  return (
    <span className={cn('inline-block h-2 w-2 shrink-0 rounded-full', PRIORITY_COLORS[priority])} title={priority} />
  )
}

export function nodeTypeLabel(type: NodeType): string {
  const labels: Record<NodeType, string> = {
    program: 'Program',
    epic: 'Epic',
    idea_bucket: 'Idea Bucket',
    idea: 'Idea',
    thought_bucket: 'Thought Bucket',
    thought: 'Thought',
    task: 'Task',
    run: 'Run',
    handoff: 'Handoff',
  }
  return labels[type] ?? 'Node'
}

export function allowedCreateTypes(parent: Pick<NodeRecord, 'type'> | null): NodeType[] {
  if (!parent) return ['program']
  const all: NodeType[] = ['epic', 'idea_bucket', 'idea', 'thought_bucket', 'thought', 'task', 'run', 'handoff']
  const preferred: NodeType =
    parent.type === 'program' ? 'epic'
      : parent.type === 'epic' ? 'epic'
        : parent.type === 'idea_bucket' ? 'idea'
          : parent.type === 'idea' ? 'thought_bucket'
            : parent.type === 'thought_bucket' ? 'thought'
              : 'thought'
  return [preferred, ...all.filter(type => type !== preferred)]
}

export function hasNodeDragType(event: DragEvent): boolean {
  const types = Array.from(event.dataTransfer.types)
  return types.includes('application/x-ltm-node-id') || types.includes('text/ltm-node-id')
}

export function readDroppedNodeId(event: DragEvent): string | null {
  const explicit = event.dataTransfer.getData('application/x-ltm-node-id').trim()
  if (explicit) return explicit
  const textFallback = event.dataTransfer.getData('text/ltm-node-id').trim()
  if (textFallback) return textFallback
  const plain = event.dataTransfer.getData('text/plain').trim()
  if (plain.startsWith('ltm-node:')) return plain.slice('ltm-node:'.length).trim() || null
  return null
}

export function nodeDisplayTitle(node: NodeRecord): string {
  const title = node.title?.trim() ?? ''
  const ticket = node.ticket?.trim() ?? ''
  if (!ticket) return title
  if (!title) return ticket
  if (title.startsWith(ticket)) return title
  return `${ticket} - ${title}`
}

export function nodeTitleWithoutTicket(node: NodeRecord): string {
  const title = node.title?.trim() ?? ''
  const ticket = node.ticket?.trim() ?? ''
  if (!ticket) return title
  if (!title) return ''
  if (title === ticket) return ''
  if (title.startsWith(`${ticket} - `)) return title.slice(ticket.length + 3).trim()
  if (title.startsWith(`${ticket} `)) return title.slice(ticket.length + 1).trim()
  return title
}

export function isTaskNode(node: NodeRecord): boolean {
  return node.type === 'task' || node.recordKind === 'task' || !!node.taskStatus
}

function normalizeTaskStatus(value: string | undefined): keyof typeof TASK_STATUS_COLORS | null {
  if (!value) return null
  const canonical = value.trim().toLowerCase().replace(/\s+/g, '_')
  if (!canonical) return null
  if (canonical === 'inprogress' || canonical === 'doing' || canonical === 'underway') return 'in_progress'
  if (canonical === 'open' || canonical === 'todo' || canonical === 'to_do' || canonical === 'pending' || canonical === 'backlog') return 'ready'
  if (canonical === 'stuck' || canonical === 'waiting' || canonical === 'on_hold' || canonical === 'paused') return 'blocked'
  if (canonical === 'complete' || canonical === 'completed' || canonical === 'closed' || canonical === 'resolved' || canonical === 'shipped') return 'done'
  if (canonical === 'archived' || canonical === 'canceled' || canonical === 'dropped') return 'cancelled'
  if (canonical in TASK_STATUS_COLORS) return canonical as keyof typeof TASK_STATUS_COLORS
  return null
}

function taskStatusFromNodeStatus(status: NodeStatus): TaskStatusOption {
  if (status === 'completed') return 'done'
  if (status === 'archived' || status === 'cancelled') return 'cancelled'
  if (status === 'taken') return 'in_progress'
  if (status === 'planned') return 'ready'
  if (status === 'watchlist') return 'blocked'
  if (status === 'incomplete') return 'ready'
  if (status === 'paused') return 'blocked'
  return 'in_progress'
}

export function getTaskStatusBadge(node: NodeRecord): TaskStatusOption {
  return normalizeTaskStatus(node.taskStatus) ?? taskStatusFromNodeStatus(node.status)
}

export function notesSignature(description: string, comments: YAMLCommentEntry[]): string {
  return JSON.stringify({
    description: description.trim(),
    comments,
  })
}

function displaySortOrder(node: Pick<NodeRecord, 'sortOrder'>): number {
  return typeof node.sortOrder === 'number' && Number.isFinite(node.sortOrder)
    ? node.sortOrder
    : Number.POSITIVE_INFINITY
}

function compareNodeDisplayOrder(a: NodeRecord, b: NodeRecord): number {
  const byOrder = displaySortOrder(a) - displaySortOrder(b)
  if (byOrder !== 0) return byOrder
  const byTitle = (a.title ?? '').localeCompare(b.title ?? '')
  if (byTitle !== 0) return byTitle
  return (a.key ?? '').localeCompare(b.key ?? '')
}

export function sortNodesForDisplay(nodes: NodeRecord[]): NodeRecord[] {
  return [...nodes].sort(compareNodeDisplayOrder)
}

export function reorderNodesWithEdge(
  nodes: NodeRecord[],
  sourceId: string,
  targetId: string,
  edge: DropEdge,
): NodeRecord[] | null {
  const sourceNode = nodes.find(node => node.uuid === sourceId)
  if (!sourceNode) return null
  const withoutSource = nodes.filter(node => node.uuid !== sourceId)
  const targetIndex = withoutSource.findIndex(node => node.uuid === targetId)
  if (targetIndex < 0) return null

  const insertAt = edge === 'after' ? targetIndex + 1 : targetIndex
  withoutSource.splice(insertAt, 0, sourceNode)
  return withoutSource
}
