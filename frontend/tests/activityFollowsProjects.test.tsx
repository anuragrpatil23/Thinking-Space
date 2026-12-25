// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'

const files = vi.hoisted(() => new Map<string, string>())
const sessions = vi.hoisted(() => [{
  path: 'native/claude/x/a.jsonl', source: 'claude-code', project: 'beds', cwd: '/code/beds', topic: 't', userMsgCount: 1, hadClear: false, mtime: 0,
  startedIso: new Date().toISOString(), endedIso: new Date().toISOString(),
}])
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => {
  const fs = {
    exists: async (path: string) => files.has(path),
    read: async (path: string) => {
      const text = files.get(path)
      if (text === undefined) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
      return text
    },
    write: async (path: string, text: string) => { files.set(path, text) },
    mkdir: async () => {},
    stat: async () => ({ mtime: 1, size: 1, isDirectory: false }),
    list: async () => ({ files: [], folders: [] }),
  }
  return { getVaultFS: () => fs }
})
vi.mock('@/services/lego_blocks/integrations/aiActivityCacheBlock', () => ({
  getCachedSnapshot: () => ({ sessions }), loadAiActivity: async () => ({ sessions }), subscribeAiActivitySnapshotBlock: () => () => {},
}))
const { useAiActivityBlock } = await import('@/components/lego_blocks/hooks/shared/useAiActivityBlock')
const { PROJECTS_CHANGE_EVENT_BLOCK } = await import('@/services/lego_blocks/integrations/projectsStorageBlock')
const { setCachedProjectRegistryBlock } = await import('@/services/lego_blocks/units/projectRegistryBlock')

const write = (roots: string[]) => files.set('.thinking-space/projects.json', JSON.stringify({ version: 3, projects: [{ uuid: 'u', key: 'garden', name: 'Garden', roots }] }))
const show = () => renderHook(() => useAiActivityBlock('7d', 'me').projects.map(project => project.name), { wrapper: MemoryRouter }).result

it('sessions go to the project their folder is given to, without a refresh', async () => {
  write(['/code/garden'])
  const names = show()
  await act(async () => { await new Promise(done => setTimeout(done, 20)) })
  expect(names.current).toEqual(['beds'])
  write(['/code/garden', '/code/beds'])
  act(() => { window.dispatchEvent(new CustomEvent(PROJECTS_CHANGE_EVENT_BLOCK)) })
  await waitFor(() => expect(names.current).toEqual(['garden']))
})

it('is right when the sessions are there before the projects are read', async () => {
  setCachedProjectRegistryBlock([])
  const names = show()
  expect(names.current).toEqual(['beds'])
  await waitFor(() => expect(names.current).toEqual(['garden']))
})
