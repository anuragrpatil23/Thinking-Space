// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ComponentProps } from 'react'
import VaultExplorerBlock from '@/components/lego_blocks/integrations/VaultExplorerBlock'

// What a person does to the rows of the file list: rename, drag, hold, the menus, one session's files.
vi.mock('@/components/lego_blocks/units/ui/InlineEditorBlock', () => ({
  preloadInlineEditorBlock: () => undefined,
  default: ({ value, onChange, onCommit, onCancel, onBlur, ariaLabel }: Record<string, never> & { value: string; onChange: (v: string) => void; onCommit: () => void; onCancel: () => void; onBlur: () => void; ariaLabel: string }) => (
    <input aria-label={ariaLabel} value={value} onChange={event => onChange(event.target.value)} onBlur={onBlur}
      onKeyDown={event => { if (event.key === 'Enter') onCommit(); if (event.key === 'Escape') onCancel() }} />
  ),
}))

type Props = ComponentProps<typeof VaultExplorerBlock>
let vault: Record<string, { folders: string[]; files: string[] }>
const loadEntries = vi.fn(async (path: string) => vault[path] ?? { folders: [], files: [] })
beforeEach(() => {
  window.localStorage.clear()
  loadEntries.mockClear()
  vault = { '': { folders: ['a', 'b'], files: ['top.md'] }, a: { folders: ['in'], files: ['x.md', 'y.md'] }, 'a/in': { folders: [], files: ['deep.md'] }, b: { folders: [], files: [] } }
})
afterEach(() => { cleanup(); vi.useRealTimers() })

const row = (path: string) => document.querySelector<HTMLElement>(`[role="treeitem"][data-path="${path}"]`)
const seen = async (path: string) => { await waitFor(() => expect(row(path)).not.toBeNull()); return row(path)! }
const paths = () => [...document.querySelectorAll('[role="treeitem"]')].map(el => el.getAttribute('data-path'))
const show = async (props: Partial<Props> = {}) => {
  const onOpenFile = vi.fn()
  render(<VaultExplorerBlock loadEntries={loadEntries} onOpenFile={onOpenFile} {...props} />)
  await seen('a')
  return { onOpenFile }
}
const pick = (words: string) => fireEvent.click(screen.getByText(words))
const settle = () => act(async () => { await new Promise(done => setTimeout(done, 40)) })

it('renames from the menu: Enter gives the new name once, and the row and selection follow', async () => {
  const onRenamePath = vi.fn(async (_path: string, _kind: string, name: string) => { vault[''].files = [name]; return name })
  await show({ onRenamePath })
  fireEvent.contextMenu(await seen('top.md'), { clientX: 5, clientY: 5 })
  pick('Rename')
  const field = screen.getByLabelText('Rename file') as HTMLInputElement
  expect(field.value).toBe('top.md')
  await settle()
  fireEvent.change(field, { target: { value: 'new.md' } })
  fireEvent.keyDown(field, { key: 'Enter' })
  fireEvent.blur(field)
  expect((await seen('new.md')).getAttribute('aria-selected')).toBe('true')
  expect(onRenamePath.mock.calls).toEqual([['top.md', 'file', 'new.md']])
  expect(screen.queryByLabelText('Rename file')).toBeNull()
})

it('Escape and an unchanged name rename nothing; a folder says it is one', async () => {
  const onRenamePath = vi.fn()
  await show({ onRenamePath })
  for (const leave of [(el: HTMLElement) => fireEvent.keyDown(el, { key: 'Escape' }), (el: HTMLElement) => fireEvent.blur(el)]) {
    fireEvent.contextMenu(await seen('a'))
    pick('Rename')
    await settle()
    leave(screen.getByLabelText('Rename folder'))
    await seen('a')
  }
  expect(onRenamePath).not.toHaveBeenCalled()
})

const dragged = () => {
  const data: Record<string, string> = {}
  return { data, setData: (type: string, value: string) => { data[type] = value }, getData: (type: string) => data[type] ?? '', get types() { return Object.keys(data) }, dropEffect: '', effectAllowed: '' }
}

it('a file dragged on a folder moves there; the selection and the lists follow', async () => {
  const onMovePath = vi.fn(async () => { vault.a.files = ['y.md']; vault.b.files = ['x.md']; return 'b/x.md' })
  await show({ onMovePath })
  fireEvent.click(await seen('a'))
  fireEvent.click(await seen('a/x.md'))
  fireEvent.click(await seen('b'))
  const dataTransfer = dragged()
  fireEvent.dragStart(await seen('a/x.md'), { dataTransfer })
  expect(dataTransfer.data['application/x-ltm-path']).toBe('ltm-path:a/x.md')
  fireEvent.dragOver(row('b')!, { dataTransfer })
  expect(dataTransfer.dropEffect).toBe('move')
  expect(row('b')!.className).toContain('ring-tone-blue-vivid')
  fireEvent.drop(row('b')!, { dataTransfer })
  await seen('b/x.md')
  expect(onMovePath).toHaveBeenCalledWith('a/x.md', 'file', 'b')
  expect(row('a/x.md')).toBeNull()
  expect(row('b/x.md')!.getAttribute('aria-selected')).toBe('true')
  expect(row('b')!.className).not.toContain('ring-tone-blue-vivid')
})

it('without somewhere to move to, rows take no drop', async () => {
  await show()
  const dataTransfer = dragged()
  dataTransfer.setData('application/x-ltm-path', 'ltm-path:top.md')
  fireEvent.dragOver(row('b')!, { dataTransfer })
  expect(dataTransfer.dropEffect).toBe('')
  expect(row('top.md')!.getAttribute('draggable')).toBe('false')
})

it('a new note from a folder opens the way to it and waits for its name', async () => {
  const onCreateFile = vi.fn(async () => { vault['a/in'].files = ['Untitled.md', 'deep.md']; return 'a/in/Untitled.md' })
  await show({ onCreateFile, onRenamePath: vi.fn() })
  fireEvent.click(await seen('a'))
  fireEvent.contextMenu(await seen('a/in'))
  pick('New note')
  expect(((await screen.findByLabelText('Rename file')) as HTMLInputElement).value).toBe('Untitled.md')
  expect(onCreateFile).toHaveBeenCalledWith('a/in')
  expect(loadEntries.mock.calls.map(([path]) => path)).toEqual(expect.arrayContaining(['', 'a', 'a/in']))
})

it('a finger held still opens the menu and presses nothing; one that moves does not', async () => {
  const { onOpenFile } = await show()
  const target = await seen('top.md')
  vi.useFakeTimers()
  const finger = (x: number) => ({ pointerType: 'touch', clientX: x, clientY: 0 })
  const press = (type: string, x: number) => { const event = new MouseEvent(type, { bubbles: true, clientX: x }); Object.defineProperty(event, 'pointerType', { value: finger(x).pointerType }); fireEvent(target, event) }
  press('pointerdown', 0); press('pointermove', 30)
  act(() => { vi.advanceTimersByTime(600) })
  expect(screen.queryByText('Copy path')).toBeNull()
  press('pointerdown', 0); press('pointermove', 4)
  act(() => { vi.advanceTimersByTime(600) })
  expect(screen.queryByText('Copy path')).not.toBeNull()
  fireEvent.click(target)
  expect(onOpenFile).not.toHaveBeenCalled()
  fireEvent.click(target)
  expect(onOpenFile).toHaveBeenCalledWith('top.md')
})

it('the files of one AI session can be shown alone', async () => {
  const one = { sessionKey: 's1', topic: 'Tides', project: 'p', files: new Map([['a/x.md', 'created']]), folders: new Set(['a']) }
  const sessionTelemetry = { all: one, sessions: [one] } as unknown as Props['sessionTelemetry']
  await show({ sessionTelemetry })
  fireEvent.click(document.querySelector<HTMLElement>('button[title*="show only the files touched"]')!)
  await seen('a/x.md')
  expect(paths()).toEqual(['a', 'a/x.md'])
  expect(row('a/x.md')!.querySelector('[title="Created by AI session: Tides"]')).not.toBeNull()
})

it('a click selects and opens; with ⌘ it opens a new tab; what is open is kept for next time', async () => {
  const onOpenInNewTab = vi.fn()
  const { onOpenFile } = await show({ onOpenInNewTab, persistenceKey: 'here' })
  fireEvent.click(await seen('a'))
  fireEvent.click(await seen('a/x.md'))
  expect(onOpenFile).toHaveBeenCalledWith('a/x.md')
  fireEvent.click(await seen('a/y.md'), { metaKey: true })
  expect(onOpenInNewTab).toHaveBeenCalledWith('a/y.md')
  expect(onOpenFile).toHaveBeenCalledTimes(1)
  cleanup()
  await show({ persistenceKey: 'here' })
  expect((await seen('a/y.md')).getAttribute('aria-selected')).toBe('true')
})
