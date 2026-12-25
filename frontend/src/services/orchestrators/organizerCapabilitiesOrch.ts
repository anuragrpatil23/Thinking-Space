// The `organizer.*` capabilities: the hierarchy of nodes, read and changed.

import { assertNonEmptyString, touchedNodeBlock, type CapabilityAreaBlock } from '@/services/lego_blocks/units/capabilityAreaBlock'
import { ALLOWED_RECORD_KINDS, NODE_PRIORITIES, NODE_STATUSES, NODE_TYPES, type NodePriority, type NodeStatus, type NodeType, type YAMLCommentEntry, type YAMLFrontmatter } from '@/services/lego_blocks/units/yamlNoteBlock'
import { assertWritableProjectRootBlock } from '@/services/lego_blocks/integrations/capabilityPolicyBlock'
import type { NodeRecord } from '@/services/lego_blocks/integrations/dbBlock'
import {
  createYamlNode,
  deleteYamlNode,
  getYamlNode,
  getYamlNodeByKey,
  listAllYamlNodes,
  listYamlChildren,
  listYamlRootNodes,
  moveYamlNode,
  readYamlFrontmatterByPath,
  renameYamlNode,
  searchYamlNodes,
  updateYamlNode,
} from '@/services/orchestrators/yamlHierarchyOrch'
import { keepEpicStatusInStepOrch, withStatusInStepOnCreate, withStatusInStepOnUpdate } from './organizerStatusOrch'

export interface OrganizerCapabilityInputs {
  'organizer.nodes.list_roots': {
    typeFilter?: NodeType
  }
  'organizer.nodes.list_children': {
    parentKey: string
  }
  'organizer.nodes.list_all': Record<string, never>
  'organizer.nodes.search': {
    query: string
    limit?: number
    projectRoot?: string
  }
  'organizer.node.get': {
    uuid: string
  }
  'organizer.node.get_by_key': {
    key: string
  }
  'organizer.node.read_frontmatter': {
    filePath: string
  }
  'organizer.node.create': {
    type: NodeType
    title: string
    parentKey?: string
    parentUuid?: string
    parentType?: NodeType
    tags?: string[]
    body?: string
    description?: string
    comments?: Array<string | YAMLCommentEntry>
    projectRoot?: string
    extraFields?: Record<string, unknown>
  }
  'organizer.node.rename': {
    uuid: string
    newTitle: string
  }
  'organizer.node.update': {
    uuid: string
    updates: {
      type?: NodeType
      title?: string
      tags?: string[]
      projectPresetTags?: string[]
      status?: NodeStatus
      priority?: NodePriority
      description?: string
      comments?: Array<string | YAMLCommentEntry>
      extraFields?: Record<string, unknown>
    }
  }
  'organizer.node.move': {
    uuid: string
    newParentKey: string | null
  }
  'organizer.node.delete': {
    uuid: string
  }
}

export interface OrganizerCapabilityOutputs {
  'organizer.nodes.list_roots': {
    nodes: NodeRecord[]
  }
  'organizer.nodes.list_children': {
    nodes: NodeRecord[]
  }
  'organizer.nodes.list_all': {
    nodes: NodeRecord[]
  }
  'organizer.nodes.search': {
    nodes: NodeRecord[]
    /** How many there are, of which `nodes` are the first. */
    found: number
  }
  'organizer.node.get': {
    node: NodeRecord | null
  }
  'organizer.node.get_by_key': {
    node: NodeRecord | null
  }
  'organizer.node.read_frontmatter': {
    frontmatter: YAMLFrontmatter | null
  }
  'organizer.node.create': {
    node: NodeRecord
  }
  'organizer.node.rename': {
    node: NodeRecord
  }
  'organizer.node.update': {
    node: NodeRecord
  }
  'organizer.node.move': {
    node: NodeRecord
    preview?: {
      nodeUuid: string
      fromParentKey: string | null
      toParentKey: string | null
      touchedPaths: string[]
    }
  }
  'organizer.node.delete': {
    deleted: true
    /** What became of the file, which is not deleted. */
    note?: string
    preview?: {
      nodeUuid: string
      filePath?: string
      parentKey: string | null
      childCount: number
      touchedPaths: string[]
    }
  }
}

export const ORGANIZER_CAPABILITIES: CapabilityAreaBlock<OrganizerCapabilityInputs, OrganizerCapabilityOutputs> = {
  'organizer.nodes.list_roots': {
    description: 'List root nodes in the organizer hierarchy, optionally filtered by type.',
    readOnly: true,
    label: 'Loading organizer roots…',
    flags: [{ flag: 'typeFilter', required: false, note: 'e.g. program, epic, task' }],
    examples: [
      'thinkspc organizer.nodes.list_roots',
      'thinkspc organizer.nodes.list_roots --typeFilter program',
    ],
    run: async input => {
      const nodes = await listYamlRootNodes(input.typeFilter)
      return { nodes }
    },
  },
  'organizer.nodes.list_children': {
    description: 'List children for a parent node key.',
    readOnly: true,
    label: 'Loading children…',
    flags: [{ flag: 'parentKey', required: true }],
    examples: [
      'thinkspc organizer.nodes.list_children --parentKey task-backlog',
    ],
    run: async input => {
      assertNonEmptyString(input.parentKey, 'parentKey')
      const nodes = await listYamlChildren(input.parentKey)
      return { nodes }
    },
  },
  'organizer.nodes.list_all': {
    description: 'List all organizer nodes from cache.',
    readOnly: true,
    label: 'Loading organizer…',
    flags: [],
    examples: [
      'thinkspc organizer.nodes.list_all',
    ],
    run: async () => {
      const nodes = await listAllYamlNodes()
      return { nodes }
    },
  },
  'organizer.nodes.search': {
    description: 'Search organizer nodes by lexical query.',
    readOnly: true,
    label: 'Searching organizer…',
    flags: [
      { flag: 'query', required: true },
      { flag: 'limit', required: false, note: 'default 20; `found` in the answer is how many there are' },
      { flag: 'projectRoot', required: false, note: 'only nodes of this project' },
    ],
    examples: [
      'thinkspc organizer.nodes.search --query "status active" --limit 10',
      'thinkspc organizer.nodes.search --query "taskStatus ready"',
    ],
    run: async input => {
      assertNonEmptyString(input.query, 'query')
      const { limit = 20 } = input
      if (!Number.isInteger(limit) || limit < 1) throw new Error('limit must be a whole number, 1 or more')
      const all = await searchYamlNodes(input.query, Infinity)
      const own = input.projectRoot ? all.filter(node => sameFolder(node.projectRoot, input.projectRoot)) : all
      return { nodes: own.slice(0, limit), found: own.length }
    },
  },
  'organizer.node.get': {
    description: 'Get an organizer node by uuid.',
    readOnly: true,
    flags: [{ flag: 'uuid', required: true }],
    examples: [
      'thinkspc organizer.node.get --uuid "abc-123"',
    ],
    run: async input => {
      assertNonEmptyString(input.uuid, 'uuid')
      const node = await getYamlNode(input.uuid)
      return { node: node ?? null }
    },
  },
  'organizer.node.get_by_key': {
    description: 'Get an organizer node by key.',
    readOnly: true,
    flags: [{ flag: 'key', required: true }],
    examples: [
      'thinkspc organizer.node.get_by_key --key "task-backlog"',
    ],
    run: async input => {
      assertNonEmptyString(input.key, 'key')
      const node = await getYamlNodeByKey(input.key)
      return { node: node ?? null }
    },
  },
  'organizer.node.read_frontmatter': {
    description: 'Read YAML frontmatter by file path.',
    readOnly: true,
    flags: [{ flag: 'filePath', required: true }],
    examples: [
      'thinkspc organizer.node.read_frontmatter --filePath "coding-projects/thinking-space/some-note.md"',
    ],
    run: async (input, fs) => {
      assertNonEmptyString(input.filePath, 'filePath')
      const frontmatter = await readYamlFrontmatterByPath(input.filePath, fs)
      return { frontmatter }
    },
  },
  'organizer.node.create': {
    description: 'Create a hierarchy node and persist it to YAML + cache.',
    readOnly: false,
    label: 'Creating node…',
    flags: [
      { flag: 'type', required: true, note: 'e.g. task, epic, idea' },
      { flag: 'title', required: true },
      { flag: 'parentKey', required: false },
      { flag: 'parentUuid', required: false },
      { flag: 'parentType', required: false },
      { flag: 'projectRoot', required: false },
      { flag: 'description', required: false },
      { flag: 'body', required: false, note: 'or use --body-file' },
      { flag: 'comments', required: false, note: 'comma-separated or JSON array' },
      { flag: 'tags', required: false, note: 'comma-separated' },
      { flag: 'extra-record_kind', required: false, note: 'e.g. task, run, handoff' },
    ],
    examples: [
      'thinkspc organizer.node.create --type task --title "My task" --parentKey task-backlog --projectRoot coding-projects/thinking-space --description "Short description" --extra-record_kind task',
    ],
    touched: touchedNodeBlock,
    run: async (input, fs) => {
      assertNonEmptyString(input.title, 'title')
      assertValidNodeType(input.type)
      assertValidRecordKind(input.extraFields?.record_kind)
      assertWritableProjectRootBlock(input.projectRoot, 'organizer.node.create')
      const normalizedCreatePayload = withStatusInStepOnCreate(input)
      const node = await createYamlNode({ ...normalizedCreatePayload, fs })
      await keepEpicStatusInStepOrch({
        changedNodes: [node],
        changedParentKeys: [input.parentKey],
        fs,
      })
      return { node }
    },
  },
  'organizer.node.rename': {
    description: 'Rename a node title.',
    readOnly: false,
    label: 'Renaming node…',
    flags: [
      { flag: 'uuid', required: true },
      { flag: 'newTitle', required: true },
    ],
    examples: [
      'thinkspc organizer.node.rename --uuid "abc-123" --newTitle "Better title"',
    ],
    touched: touchedNodeBlock,
    run: async (input, fs) => {
      assertNonEmptyString(input.uuid, 'uuid')
      assertNonEmptyString(input.newTitle, 'newTitle')
      const node = await renameYamlNode(input.uuid, input.newTitle, fs)
      return { node }
    },
  },
  'organizer.node.update': {
    description: 'Update node metadata fields.',
    readOnly: false,
    label: 'Updating node…',
    flags: [
      { flag: 'uuid', required: true },
      { flag: 'title', required: false },
      { flag: 'type', required: false },
      { flag: 'status', required: false, note: NODE_STATUSES.join(', ') },
      { flag: 'priority', required: false, note: NODE_PRIORITIES.join(', ') },
      { flag: 'description', required: false },
      { flag: 'comments', required: false, note: 'takes the place of all there are; to add one, comment.add' },
      { flag: 'tags', required: false, note: 'comma-separated; takes the place of all there are' },
      { flag: 'projectPresetTags', required: false, note: 'comma-separated' },
    ],
    examples: [
      'thinkspc organizer.node.update --uuid "abc-123" --status active --priority high',
      'thinkspc organizer.node.update --uuid "abc-123" --description "Updated description"',
    ],
    touched: touchedNodeBlock,
    run: async (input, fs) => {
      assertNonEmptyString(input.uuid, 'uuid')
      if (input.updates.type !== undefined) assertValidNodeType(input.updates.type)
      assertOneOf('status', input.updates.status, NODE_STATUSES)
      assertOneOf('priority', input.updates.priority, NODE_PRIORITIES)
      assertValidRecordKind(input.updates.extraFields?.record_kind)
      const existing = await getYamlNode(input.uuid)
      if (!existing) throw new Error(`Node not found: ${input.uuid}`)
      const normalizedUpdates = withStatusInStepOnUpdate(existing, input.updates)
      const manualEpicStatusOverrideKey = (
        existing.type === 'epic' && normalizedUpdates.status !== undefined
      )
        ? existing.key
        : undefined
      const node = await updateYamlNode(input.uuid, normalizedUpdates, fs)
      await keepEpicStatusInStepOrch({
        changedNodes: [node],
        changedParentKeys: [existing.parent, node.parent],
        skipEpicKeys: manualEpicStatusOverrideKey ? [manualEpicStatusOverrideKey] : undefined,
        fs,
      })
      return { node }
    },
  },
  'organizer.node.move': {
    description: 'Move a node to a new parent key.',
    readOnly: false,
    label: 'Moving node…',
    flags: [
      { flag: 'uuid', required: true },
      { flag: 'newParentKey', required: true },
    ],
    examples: [
      'thinkspc organizer.node.move --uuid "abc-123" --newParentKey "epic-auth"',
    ],
    touched: touchedNodeBlock,
    run: async (input, fs) => {
      assertNonEmptyString(input.uuid, 'uuid')
      const existing = await getYamlNode(input.uuid)
      const node = await moveYamlNode(input.uuid, input.newParentKey, fs)
      await keepEpicStatusInStepOrch({
        changedNodes: [node],
        changedParentKeys: [existing?.parent, node.parent, input.newParentKey],
        fs,
      })
      return { node }
    },
    preview: async input => {
      assertNonEmptyString(input.uuid, 'uuid')
      const source = await getYamlNode(input.uuid)
      if (!source) throw new Error(`Node not found: ${input.uuid}`)

      const fromParentKey = source.parent ?? null
      let toParentKey: string | null = input.newParentKey
      let toParentUuid = source.parentUuid
      let toParentType = source.parentType
      if (input.newParentKey) {
        const parent = await getYamlNodeByKey(input.newParentKey)
        if (!parent) throw new Error(`Parent not found: ${input.newParentKey}`)
        toParentKey = parent.key
        toParentUuid = parent.uuid
        toParentType = parent.type
      } else {
        toParentKey = null
        toParentUuid = undefined
        toParentType = undefined
      }

      const previewNode = {
        ...source,
        parent: toParentKey ?? undefined,
        parentUuid: toParentUuid,
        parentType: toParentType,
        updatedAt: new Date().toISOString(),
      }

      return {
        node: previewNode,
        preview: {
          nodeUuid: source.uuid,
          fromParentKey,
          toParentKey,
          touchedPaths: [source.filePath],
        },
      }
    },
  },
  'organizer.node.delete': {
    description: 'Take a node out of the index until the vault is next read. Its note stays where it is: nothing here deletes a file.',
    readOnly: false,
    destructive: true,
    label: 'Deleting node…',
    flags: [{ flag: 'uuid', required: true }],
    examples: [
      'thinkspc organizer.node.delete --uuid "abc-123"',
      'thinkspc organizer.node.delete --uuid "abc-123" --dryRun',
    ],
    touched: ({ preview }) => preview?.touchedPaths ?? [],
    run: async (input, fs) => {
      assertNonEmptyString(input.uuid, 'uuid')
      const existing = await getYamlNode(input.uuid)
      const childCount = existing ? (await listYamlChildren(existing.key)).length : 0
      await deleteYamlNode(input.uuid, fs)
      await keepEpicStatusInStepOrch({
        changedNodes: [],
        changedParentKeys: [existing?.parent],
        fs,
      })
      return {
        deleted: true,
        note: existing ? `Only out of the index: ${existing.filePath} stays, and the node is back when the vault is read next.` : 'There was no such node.',
        preview: existing
          ? {
            nodeUuid: existing.uuid,
            filePath: existing.filePath,
            parentKey: existing.parent ?? null,
            childCount,
            touchedPaths: [existing.filePath],
          }
          : undefined,
      }
    },
    preview: async input => {
      assertNonEmptyString(input.uuid, 'uuid')
      const target = await getYamlNode(input.uuid)
      if (!target) {
        return {
          deleted: true,
          preview: {
            nodeUuid: input.uuid,
            parentKey: null,
            childCount: 0,
            touchedPaths: [],
          },
        }
      }

      const childCount = (await listYamlChildren(target.key)).length
      return {
        deleted: true,
        preview: {
          nodeUuid: target.uuid,
          filePath: target.filePath,
          parentKey: target.parent ?? null,
          childCount,
          touchedPaths: [target.filePath],
        },
      }
    },
  },
}

const sameFolder = (a = '', b = ''): boolean => a.replace(/^\/+|\/+$/g, '') === b.replace(/^\/+|\/+$/g, '')

/** A word the app does not know was written into the note, and read back as another one. */
function assertOneOf(field: string, value: string | undefined, known: readonly string[]): void {
  if (value !== undefined && !known.includes(value)) throw new Error(`Invalid ${field}: ${value}. It is one of ${known.join(', ')}.`)
}

function assertValidRecordKind(recordKind: unknown): void {
  if (recordKind === undefined || recordKind === null || recordKind === '') return
  if (typeof recordKind !== 'string') {
    throw new Error(`record_kind must be a string, received ${typeof recordKind}`)
  }
  if (!ALLOWED_RECORD_KINDS.includes(recordKind as (typeof ALLOWED_RECORD_KINDS)[number])) {
    throw new Error(`Invalid record_kind: ${recordKind}`)
  }
}

function assertValidNodeType(type: unknown): asserts type is NodeType {
  if (typeof type !== 'string') {
    throw new Error(`type must be a string, received ${typeof type}`)
  }
  const normalized = type.trim() as NodeType
  if (!NODE_TYPES.includes(normalized)) {
    throw new Error(`Invalid type: ${type}`)
  }
}
