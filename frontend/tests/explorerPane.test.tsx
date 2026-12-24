// @vitest-environment jsdom
// The keyboard on an iPhone or iPad takes the room of the file list while a note is typed in, not while the list itself is.
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useExplorerPaneBlock } from '@/components/lego_blocks/hooks/shared/useExplorerPaneBlock'
import { deriveUILayoutStateBlock } from '@/services/lego_blocks/units/uiLayoutBlock'
import { THINKING_SPACE_GOOGLE_WORKSPACE_TOGGLE_EXPLORER_EVENT_BLOCK } from '@/services/lego_blocks/units/thinkingSpaceGoogleWorkspaceChromeBlock'

// The iPhone's native part, which a browser has not
vi.mock('@/services/lego_blocks/units/inlineWebViewBlock', () => ({
  addInlineWebViewSwipeOpenListenerBlock: async () => ({ remove: async () => undefined }),
  addInlineWebViewSwipeCloseListenerBlock: async () => ({ remove: async () => undefined }),
}))

const IPAD = { viewportWidth: 1180, viewportHeight: 820, isElectron: false, isCapacitorNative: true, platformName: 'ios' as const }
const IPHONE = { ...IPAD, viewportWidth: 393, viewportHeight: 852, isPhoneDevice: true }
const WEB_PHONE = { ...IPHONE, isCapacitorNative: false, platformName: 'web' as const }

function Files({ on, keyboard }: { on: typeof IPAD | typeof WEB_PHONE; keyboard: number }) {
  const { isPane, drawerShown } = useExplorerPaneBlock({ layout: deriveUILayoutStateBlock({ ...on, keyboardInset: keyboard }), documentOpen: true })
  return <>
    {(isPane || drawerShown) && <aside><input aria-label="Search files" /></aside>}
    <section className="ltm-thinking-space-document-stage"><textarea aria-label="Note" /></section>
    <dialog open><input aria-label="New folder" /></dialog>
  </>
}
const list = () => screen.queryByLabelText('Search files')
afterEach(cleanup)

it.each([['iPad', IPAD], ['iPhone', IPHONE]])('on the %s the search in the list stays while it is typed in', (_name, on) => {
  const { rerender } = render(<Files on={on} keyboard={0} />)
  const field = list()
  field?.focus()
  rerender(<Files on={on} keyboard={330} />)
  expect(list()).toBe(field)
  // Done: the field is left a moment before the keyboard is gone
  field?.blur()
  rerender(<Files on={on} keyboard={329} />)
  rerender(<Files on={on} keyboard={0} />)
  expect(list()).toBe(field)
})

it('a note typed in has the room to itself, also when one comes to it from the search', () => {
  const { rerender } = render(<Files on={IPAD} keyboard={0} />)
  screen.getByLabelText('Note').focus()
  rerender(<Files on={IPAD} keyboard={330} />)
  expect(list()).toBeNull()
  rerender(<Files on={IPAD} keyboard={0} />)
  list()?.focus()
  rerender(<Files on={IPAD} keyboard={330} />)
  screen.getByLabelText('Note').focus()
  rerender(<Files on={IPAD} keyboard={331} />)
  expect(list()).toBeNull()
})

it('in a phone’s browser the drawer stays too', () => {
  const { rerender } = render(<Files on={WEB_PHONE} keyboard={0} />)
  act(() => { window.dispatchEvent(new CustomEvent(THINKING_SPACE_GOOGLE_WORKSPACE_TOGGLE_EXPLORER_EVENT_BLOCK)) })
  const field = list()
  expect(field).toBeTruthy()
  field?.focus()
  rerender(<Files on={WEB_PHONE} keyboard={330} />)
  expect(list()).toBe(field)
})

it('a name asked for in a window over the list leaves it, and a note on the iPhone leaves it where it was', () => {
  for (const [on, field] of [[IPAD, 'New folder'], [IPHONE, 'Note']] as const) {
    const { rerender, unmount } = render(<Files on={on} keyboard={0} />)
    const before = list()
    screen.getByLabelText(field).focus()
    rerender(<Files on={on} keyboard={330} />)
    expect(list()).toBe(before)
    unmount()
  }
})
