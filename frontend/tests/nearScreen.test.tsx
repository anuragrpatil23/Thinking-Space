// @vitest-environment jsdom
import { StrictMode } from 'react'
import { act, render } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useNearScreenBlock } from '@/components/lego_blocks/hooks/units/useNearScreenBlock'

it('sees a thing come near, also in development, where React ends each effect once and begins again', () => {
  const open = new Set<(entries: { isIntersecting: boolean }[]) => void>()
  vi.stubGlobal('IntersectionObserver', class {
    constructor(private seen: (entries: { isIntersecting: boolean }[]) => void) {}
    observe() { open.add(this.seen) }
    disconnect() { open.delete(this.seen) }
  })
  function Thing() { const { isNear, watch } = useNearScreenBlock(); return <p ref={watch}>{isNear ? 'near' : 'far'}</p> }
  const { container, unmount } = render(<StrictMode><Thing /></StrictMode>)
  expect(open.size).toBe(1)
  act(() => { for (const seen of [...open]) seen([{ isIntersecting: true }]) })
  expect(container.textContent).toBe('near')
  expect(open.size).toBe(0)
  unmount()
  vi.unstubAllGlobals()
})
