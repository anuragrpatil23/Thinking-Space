// The capabilities for work on record: a task claimed or moved on, a run, a handoff, a comment.

import { assertNonEmptyString, touchedNodeBlock, type CapabilityAreaBlock, type CapabilityFlagBlock } from '@/services/lego_blocks/units/capabilityAreaBlock'
import { getUserCommentAuthorBlock } from '@/services/lego_blocks/units/userProfileBlock'
import type { NodeType, YAMLCommentEntry } from '@/services/lego_blocks/units/yamlNoteBlock'
import { assertWritableProjectRootBlock } from '@/services/lego_blocks/integrations/capabilityPolicyBlock'
import type { NodeRecord } from '@/services/lego_blocks/integrations/dbBlock'
import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { TASK_STATUSES, isTaskLikeNode, nodeStatusFromTaskStatus, normalizeTaskStatus } from '@/services/lego_blocks/integrations/statusPolicyBlock'
import { createYamlNode, getYamlNode, updateYamlNode } from '@/services/orchestrators/yamlHierarchyOrch'
import { keepEpicStatusInStepOrch } from './organizerStatusOrch'

export interface TaskCapabilityInputs {
  'task.claim': {
    uuid: string
    owner: string
    taskStatus?: string
    note?: string
  }
  'task.update_status': {
    uuid: string
    taskStatus: string
    note?: string
  }
  'run.log': {
    title: string
    projectRoot: string
    parentKey?: string
    parentUuid?: string
    parentType?: NodeType
    runId?: string
    sessionId?: string
    agentName?: string
    model?: string
    startedAt?: string
    endedAt?: string
    result?: string
    sourceRepo?: string
    branch?: string
    commit?: string
    artifacts?: string[]
    relatedNodes?: string[]
    body?: string
  }
  'handoff.create': {
    title: string
    projectRoot: string
    parentKey?: string
    parentUuid?: string
    parentType?: NodeType
    fromAgent?: string
    toAgent?: string
    summary: string
    sourceRepo?: string
    branch?: string
    commit?: string
    artifacts?: string[]
    relatedNodes?: string[]
    body?: string
  }
  'comment.add': {
    uuid: string
    text: string
    addedBy?: string
  }
}

export interface TaskCapabilityOutputs {
  'task.claim': {
    node: NodeRecord
  }
  'task.update_status': {
    node: NodeRecord
  }
  'run.log': {
    node: NodeRecord
  }
  'handoff.create': {
    node: NodeRecord
  }
  'comment.add': {
    node: NodeRecord
  }
}

/** What a run and a handoff both say of where the work is. */
const WHERE_FROM_FLAGS: CapabilityFlagBlock[] = [
  { flag: 'parentUuid', required: false },
  { flag: 'parentType', required: false },
  { flag: 'sourceRepo', required: false },
  { flag: 'branch', required: false },
  { flag: 'commit', required: false },
  { flag: 'artifacts', required: false, note: 'comma-separated' },
  { flag: 'relatedNodes', required: false, note: 'comma-separated' },
  { flag: 'body', required: false, note: 'or use --body-file' },
]

export const TASK_CAPABILITIES: CapabilityAreaBlock<TaskCapabilityInputs, TaskCapabilityOutputs> = {
  'task.claim': {
    description: 'Claim a task node for an owner and set task status.',
    readOnly: false,
    label: 'Claiming task…',
    flags: [
      { flag: 'uuid', required: true },
      { flag: 'owner', required: true },
      { flag: 'taskStatus', required: false, note: 'default in_progress' },
      { flag: 'note', required: false },
    ],
    examples: [
      'thinkspc task.claim --uuid "abc-123" --owner claude-code',
      'thinkspc task.claim --uuid "abc-123" --owner codex-cli --taskStatus in_progress',
    ],
    touched: touchedNodeBlock,
    run: async (input, fs) => {
      assertNonEmptyString(input.uuid, 'uuid')
      assertNonEmptyString(input.owner, 'owner')
      return await moveTaskOn('task.claim', input.uuid, {
        taskStatus: input.taskStatus?.trim() || 'in_progress',
        note: input.note ?? `Claimed by ${input.owner}`,
        owner: input.owner,
      }, fs)
    },
  },
  'task.update_status': {
    description: 'Update status of an existing task node.',
    readOnly: false,
    label: 'Updating task…',
    flags: [
      { flag: 'uuid', required: true },
      { flag: 'taskStatus', required: true, note: TASK_STATUSES.join(', ') },
      { flag: 'note', required: false },
    ],
    examples: [
      'thinkspc task.update_status --uuid "abc-123" --taskStatus done',
      'thinkspc task.update_status --uuid "abc-123" --taskStatus blocked --note "Waiting on API key"',
    ],
    touched: touchedNodeBlock,
    run: async (input, fs) => {
      assertNonEmptyString(input.uuid, 'uuid')
      assertNonEmptyString(input.taskStatus, 'taskStatus')
      return await moveTaskOn('task.update_status', input.uuid, { taskStatus: input.taskStatus.trim(), note: input.note }, fs)
    },
  },
  'run.log': {
    description: 'Create a run log node with traceability metadata.',
    readOnly: false,
    label: 'Logging run…',
    flags: [
      { flag: 'title', required: true },
      { flag: 'projectRoot', required: true },
      { flag: 'agentName', required: false },
      { flag: 'result', required: false, note: 'e.g. success, failure' },
      { flag: 'parentKey', required: false },
      ...WHERE_FROM_FLAGS,
      { flag: 'runId', required: false },
      { flag: 'sessionId', required: false },
      { flag: 'model', required: false },
      { flag: 'startedAt', required: false, note: 'ISO; now when left out' },
      { flag: 'endedAt', required: false, note: 'ISO' },
    ],
    examples: [
      'thinkspc run.log --title "Session log" --projectRoot coding-projects/thinking-space --agentName claude-code --result success',
    ],
    touched: touchedNodeBlock,
    run: async (input, fs) => {
      assertNonEmptyString(input.title, 'title')
      assertNonEmptyString(input.projectRoot, 'projectRoot')
      assertWritableProjectRootBlock(input.projectRoot, 'run.log')

      const node = await createYamlNode({
        type: 'run',
        title: input.title,
        parentKey: input.parentKey,
        parentUuid: input.parentUuid,
        parentType: input.parentType,
        body: input.body,
        tags: ['ops/run'],
        projectRoot: input.projectRoot,
        extraFields: {
          record_kind: 'run',
          schema_version: '2',
          run_id: input.runId || createRunId(),
          session_id: input.sessionId,
          agent_name: input.agentName,
          model: input.model,
          started_at: input.startedAt || new Date().toISOString(),
          ended_at: input.endedAt,
          result: input.result,
          source_repo: input.sourceRepo,
          branch: input.branch,
          commit: input.commit,
          artifacts: input.artifacts,
          related_nodes: input.relatedNodes,
        },
        fs,
      })
      return { node }
    },
  },
  'handoff.create': {
    description: 'Create a handoff node with source and artifact references.',
    readOnly: false,
    label: 'Creating handoff…',
    flags: [
      { flag: 'title', required: true },
      { flag: 'projectRoot', required: true },
      { flag: 'summary', required: true },
      { flag: 'fromAgent', required: false },
      { flag: 'toAgent', required: false },
      { flag: 'parentKey', required: false },
      ...WHERE_FROM_FLAGS,
    ],
    examples: [
      'thinkspc handoff.create --title "Auth handoff" --projectRoot coding-projects/thinking-space --summary "Completed login flow" --fromAgent claude-code --toAgent human --parentKey handoffs-agent-operations',
    ],
    touched: touchedNodeBlock,
    run: async (input, fs) => {
      assertNonEmptyString(input.title, 'title')
      assertNonEmptyString(input.projectRoot, 'projectRoot')
      assertNonEmptyString(input.summary, 'summary')
      assertWritableProjectRootBlock(input.projectRoot, 'handoff.create')

      const body = input.body || buildHandoffBody({
        summary: input.summary,
        fromAgent: input.fromAgent,
        toAgent: input.toAgent,
      })

      const node = await createYamlNode({
        type: 'handoff',
        title: input.title,
        parentKey: input.parentKey,
        parentUuid: input.parentUuid,
        parentType: input.parentType,
        body,
        description: input.summary.trim(),
        tags: ['ops/handoff'],
        projectRoot: input.projectRoot,
        extraFields: {
          record_kind: 'handoff',
          schema_version: '2',
          source_repo: input.sourceRepo,
          branch: input.branch,
          commit: input.commit,
          artifacts: input.artifacts,
          related_nodes: input.relatedNodes,
          state_history: [
            {
              at: new Date().toISOString(),
              from: '',
              to: 'created',
              note: input.summary || 'Handoff created',
            },
          ],
        },
        fs,
      })
      return { node }
    },
  },
  'comment.add': {
    description: 'Append a comment entry to an existing organizer node.',
    readOnly: false,
    label: 'Adding comment…',
    flags: [
      { flag: 'uuid', required: true },
      { flag: 'text', required: true, note: 'or use --text-stdin to pipe from stdin' },
      { flag: 'addedBy', required: false },
    ],
    examples: [
      'thinkspc comment.add --uuid "abc-123" --text "Implemented parser hardening" --addedBy claude-code',
      'echo "Long comment" | thinkspc comment.add --uuid "abc-123" --addedBy claude-code --text-stdin',
    ],
    touched: touchedNodeBlock,
    run: async (input, fs) => {
      assertNonEmptyString(input.uuid, 'uuid')
      assertNonEmptyString(input.text, 'text')

      const source = await getYamlNode(input.uuid)
      if (!source) throw new Error(`Node not found: ${input.uuid}`)
      assertWritableProjectRootBlock(source.projectRoot, 'comment.add')

      const comments: YAMLCommentEntry[] = [
        ...(source.comments ?? []),
        {
          text: input.text.trim(),
          added_at: new Date().toISOString(),
          added_by: input.addedBy?.trim() || getUserCommentAuthorBlock(),
        },
      ]

      const node = await updateYamlNode(input.uuid, { comments }, fs)
      return { node }
    },
  },
}

/** Gives a task its next status, with a line in its history, and an owner when someone claims it. */
async function moveTaskOn(
  capability: 'task.claim' | 'task.update_status',
  uuid: string,
  next: { taskStatus: string; note?: string; owner?: string },
  fs?: VaultFS,
): Promise<{ node: NodeRecord }> {
  const source = await getYamlNode(uuid)
  if (!source) throw new Error(`Node not found: ${uuid}`)
  if (!isTaskLikeNode(source)) throw new Error('Node is not a task record (type=task or record_kind=task or task_status required).')
  assertWritableProjectRootBlock(source.projectRoot, capability)

  const status = normalizeTaskStatus(next.taskStatus) ?? 'in_progress'
  if (!TASK_STATUSES.includes(status)) throw new Error(`Invalid taskStatus: ${next.taskStatus}. It is one of ${TASK_STATUSES.join(', ')}.`)
  const node = await updateYamlNode(uuid, {
    status: nodeStatusFromTaskStatus(status),
    extraFields: {
      record_kind: 'task',
      task_status: status,
      ...(next.owner !== undefined ? { owner: next.owner.trim() } : {}),
      state_history: [
        ...(Array.isArray(source.stateHistory) ? source.stateHistory : []),
        {
          at: new Date().toISOString(),
          by: next.owner ?? (source.owner || 'unknown'),
          from: source.taskStatus ?? '',
          to: status,
          note: next.note,
        },
      ],
      schema_version: '2',
    },
  }, fs)
  await keepEpicStatusInStepOrch({
    changedNodes: [node],
    changedParentKeys: [source.parent, node.parent],
    fs,
  })
  return { node }
}

function createRunId(): string {
  const rand = Math.random().toString(36).slice(2, 8)
  return `run-${Date.now().toString(36)}-${rand}`
}

function buildHandoffBody(params: {
  summary?: string
  fromAgent?: string
  toAgent?: string
}): string {
  const lines: string[] = ['## Handoff']
  if (params.summary) {
    lines.push('')
    lines.push(params.summary)
  }
  if (params.fromAgent || params.toAgent) {
    lines.push('')
    lines.push('## Routing')
    lines.push('')
    if (params.fromAgent) lines.push(`- From: ${params.fromAgent}`)
    if (params.toAgent) lines.push(`- To: ${params.toAgent}`)
  }
  return lines.join('\n')
}
