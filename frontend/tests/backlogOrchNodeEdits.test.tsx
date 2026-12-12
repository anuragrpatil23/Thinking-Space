// @vitest-environment jsdom
// An edit made in the detail panel must reach the node's row in the list. The
// real organizer and list run here; only the panel and the writes are stand-ins.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { NodeRecord } from '@/services/lego_blocks/integrations/dbBlock'

interface PanelProps {
  node: NodeRecord
  onRename: (title: string) => Promise<void>
  onUpdatePriority: (priority: string) => Promise<void>
}

const { panel, invoke } = vi.hoisted(() => ({
  panel: { props: null as unknown },
  invoke: vi.fn(),
}))

vi.mock('@/components/lego_blocks/integrations/NodeDetailPanelBlock', () => ({
  default: (props: unknown) => { panel.props = props; return null },
}))
vi.mock('@/components/orchestrators/CanvasSurfaceOrch', () => ({ default: () => null }))
vi.mock('@/components/lego_blocks/units/ui/InlineEditorBlock', async () => ({
  default: (await import('react')).forwardRef(() => null),
  preloadInlineEditorBlock: () => undefined,
}))
vi.mock('@/components/lego_blocks/integrations/CascadingFolderPickerBlock', () => ({
  default: () => null,
  addRecent: () => undefined,
}))
vi.mock('@/components/orchestrators/MarkdownViewerOrch', () => ({
  useMarkdownViewer: () => ({ openFile: () => undefined }),
}))
vi.mock('@/services/orchestrators/capabilityRouterOrch', () => ({ invokeCapabilityOrThrow: invoke }))
vi.mock('@/services/orchestrators/executionProgressOrch', () => ({
  listInProgressExecutionTasksOrch: async () => [],
}))
vi.mock('@/services/orchestrators/vaultSyncOrch', () => ({ smartSync: async () => undefined }))
vi.mock('@/services/orchestrators/backlogProjectOrch', () => ({
  THINKING_ORGANIZER_DIR: 'thinking-organizer',
  getVaultFsOrch: () => ({}),
  hierarchyToExcalidrawMdOrch: () => '',
}))
vi.mock('@/services/lego_blocks/integrations/organizerUiStateBlock', async importOriginal => ({
  ...await importOriginal<object>(),
  readOrganizerUiStateBlock: async () => null,
  writeOrganizerUiStateBlock: async (_root: string, state: unknown) => state,
}))
vi.mock('@/services/lego_blocks/integrations/organizerProjectDiscoveryBlock', () => ({
  discoverOrganizerProjectsBlock: async () => [],
}))

import BacklogOrch from '@/components/orchestrators/BacklogOrch'

const makeNode = (uuid: string, type: string, title: string): NodeRecord => ({
  uuid, key: uuid, type, title, status: 'active', priority: 'low',
  filePath: `${uuid}.md`, projectRoot: 'work/garden',
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
} as unknown as NodeRecord)

const program = makeNode('prog', 'program', 'Garden plan')
const epic = makeNode('epic', 'epic', 'Plant the beds')

/** What the next write does; each test sets it. */
let write: (input: Record<string, unknown>) => { node: NodeRecord }

const panelProps = () => panel.props as PanelProps
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })

/** The list row showing this title. */
const rowOf = (title: string) => {
  const row = screen.getByText(title).closest<HTMLElement>('[draggable]')
  if (!row) throw new Error(`"${title}" is not in a list row`)
  return row
}

async function openEpicInPanel() {
  render(<MemoryRouter initialEntries={['/?projectRoot=work/garden']}><BacklogOrch view="list" /></MemoryRouter>)
  await settle()
  fireEvent.click(screen.getByText('Garden plan')) // a program's row expands on click
  await settle()
  fireEvent.click(screen.getByText('Plant the beds'))
  await settle()
  expect(panelProps().node.uuid).toBe('epic')
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear() // the list keeps its open rows here
  panel.props = null
  invoke.mockImplementation(async ({ capability, input }: { capability: string; input: Record<string, unknown> }) => {
    switch (capability) {
      case 'organizer.nodes.list_roots': return { nodes: [program] }
      case 'organizer.nodes.list_children': return { nodes: input.parentKey === 'prog' ? [epic] : [] }
      case 'organizer.nodes.list_all': return { nodes: [] }
      case 'organizer.node.read_frontmatter': return { frontmatter: null }
      case 'organizer.node.update':
      case 'organizer.node.rename': return write(input)
      default: throw new Error(`unexpected capability ${capability}`)
    }
  })
})
afterEach(cleanup)

describe('BacklogOrch: changing the priority in the panel', () => {
  it('updates the dot in the list row', async () => {
    write = () => ({ node: { ...epic, priority: 'critical' } })
    await openEpicInPanel()
    expect(rowOf('Plant the beds').querySelector('[title="low"]')).not.toBeNull()
    await act(() => panelProps().onUpdatePriority('critical'))
    expect(rowOf('Plant the beds').querySelector('[title="critical"]')).not.toBeNull()
    expect(panelProps().node.priority).toBe('critical')
  })

  it('tells its caller about a failure, and the next edit clears the message', async () => {
    write = () => { throw new Error('disk full') }
    await openEpicInPanel()
    await act(async () => {
      await expect(panelProps().onUpdatePriority('critical')).rejects.toThrow('disk full')
    })
    expect(screen.queryByText('disk full')).not.toBeNull()
    write = () => ({ node: { ...epic, priority: 'critical' } })
    await act(() => panelProps().onUpdatePriority('critical'))
    expect(screen.queryByText('disk full')).toBeNull()
  })
})

describe('BacklogOrch: renaming in the panel', () => {
  it('updates the title in the list row', async () => {
    write = input => ({ node: { ...epic, title: String(input.newTitle) } })
    await openEpicInPanel()
    await act(() => panelProps().onRename('Plant the orchard'))
    expect(rowOf('Plant the orchard')).toBeTruthy()
    expect(screen.queryByText('Plant the beds')).toBeNull()
    expect(panelProps().node.title).toBe('Plant the orchard')
    expect(screen.queryByText('Renamed to: Plant the orchard')).not.toBeNull()
  })

  it('tells its caller about a failure and keeps the old title', async () => {
    write = () => { throw new Error('title taken') }
    await openEpicInPanel()
    await act(async () => {
      await expect(panelProps().onRename('Plant the orchard')).rejects.toThrow('title taken')
    })
    expect(screen.queryByText('title taken')).not.toBeNull()
    expect(rowOf('Plant the beds')).toBeTruthy()
  })
})
