// @vitest-environment jsdom
import { useRef } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { useScrollbarActivityBlock } from '@/components/lego_blocks/hooks/shared/useScrollbarActivityBlock'

function Shell({ shown }: { shown: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useScrollbarActivityBlock(ref, shown)
  return shown ? <div ref={ref} data-testid="shell"><div data-testid="list" /></div> : <p>Choose a folder</p>
}

afterEach(cleanup)

// On a first run the setup screen is there before the shell: its scrollbars never showed until a reload.
it('scrollbars show while something scrolls, also in a shell that came after the setup screen', () => {
  const { rerender } = render(<Shell shown={false} />)
  rerender(<Shell shown />)
  fireEvent.scroll(screen.getByTestId('list'))
  expect(screen.getByTestId('shell').classList.contains('ltm-scrollbar-scrolling')).toBe(true)
})
