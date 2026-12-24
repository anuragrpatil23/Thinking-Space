// @vitest-environment jsdom
// The name of a note in its settings: taken once, when it is typed out. At every key, each letter was another file.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

vi.mock('@/components/lego_blocks/units/ui/InlineEditorBlock', () => ({
  preloadInlineEditorBlock: () => {},
  default: ({ value, onChange, onCommit, onBlur, onCancel }: { value: string; onChange: (text: string) => void; onCommit: (text: string) => void; onBlur: (text: string) => void; onCancel: () => void }) => (
    <input
      aria-label="Note name" defaultValue={value} onChange={event => onChange(event.target.value)} onBlur={event => onBlur(event.target.value)}
      onKeyDown={(event) => { if (event.key === 'Enter') onCommit(event.currentTarget.value); if (event.key === 'Escape') onCancel() }}
    />
  ),
}))
const { NoteNameFieldBlock } = await import('@/components/lego_blocks/integrations/NoteSettingsPanelBlock')

const field = () => screen.getByLabelText('Note name') as HTMLInputElement
const type = (text: string) => fireEvent.change(field(), { target: { value: text } })
function open(isTaken = true) {
  const onRename = vi.fn(async (_name: string) => isTaken)
  return { onRename, ...render(<NoteNameFieldBlock name="Old" onRename={onRename} />) }
}
afterEach(cleanup)

it('is taken on Enter, once, though the focus leaves after it', async () => {
  const { onRename } = open()
  for (const text of ['B', 'Be', 'Beans']) type(text)
  expect(onRename).not.toHaveBeenCalled()
  await act(async () => { fireEvent.keyDown(field(), { key: 'Enter' }); fireEvent.blur(field()) })
  expect(onRename.mock.calls).toEqual([['Beans']])
})

it('is taken when the panel closes over it', () => {
  const { onRename, unmount } = open()
  type('Beans')
  unmount()
  expect(onRename.mock.calls).toEqual([['Beans']])
})

it('shows the old name again after a refusal and after Escape', async () => {
  const { onRename, unmount } = open(false)
  type('Taken')
  await act(async () => { fireEvent.blur(field()) })
  expect(field().value).toBe('Old')
  type('Other')
  act(() => { fireEvent.keyDown(field(), { key: 'Escape' }) })
  expect(field().value).toBe('Old')
  unmount()
  expect(onRename).toHaveBeenCalledTimes(1)
})
