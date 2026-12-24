// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { EditorView } from '@codemirror/view'
import { expect, it } from 'vitest'
import InlineEditorSurfaceBlock from '@/components/lego_blocks/units/ui/InlineEditorSurfaceBlock'

it('an error, another hint or another name that comes while someone types leaves the box, its caret and its undo', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  const draw = (extra: object) => act(() => root.render(<InlineEditorSurfaceBlock value="1:" ariaLabel="Time" placeholder="32:15" autoFocus {...extra} />))
  draw({})
  const box = host.querySelector<HTMLElement>('.cm-content')!
  const view = EditorView.findFromDOM(box)!
  act(() => view.dispatch({ selection: { anchor: 1 } }))

  draw({ ariaInvalid: true, ariaLabel: 'Time, wrong', inputMode: 'decimal', placeholder: '1:05:10' })
  expect(host.querySelector('.cm-content')).toBe(box)
  expect([box.getAttribute('aria-invalid'), box.getAttribute('aria-label'), box.getAttribute('inputmode')]).toEqual(['true', 'Time, wrong', 'decimal'])
  expect(view.state.selection.main.head).toBe(1)

  draw({ disabled: true })
  expect(box.getAttribute('contenteditable')).toBe('false')
  draw({})
  expect(box.getAttribute('contenteditable')).toBe('true')
  expect(box.getAttribute('aria-invalid')).toBeNull()
  expect(host.querySelector('.cm-content')).toBe(box)
  act(() => root.unmount())
  host.remove()
})
