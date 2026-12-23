// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAmbientSyncActivityBlock } from '@/components/lego_blocks/hooks/useAmbientSyncActivityBlock'
import { startActivity } from '@/services/lego_blocks/units/backgroundActivityBlock'

// The app shell asks for this, and draws the whole rail again each time it changes.

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

const drawn = { shell: 0, button: 0 }
function Reader({ name, isWanted }: { name: keyof typeof drawn; isWanted?: boolean }) {
  drawn[name] += 1
  const { running, completedCount } = useAmbientSyncActivityBlock(isWanted)
  return <p data-testid={name}>{`${running} ${completedCount}`}</p>
}

it('draws nothing again during a sync where it is not shown, and still counts where it is', () => {
  render(<><Reader name="shell" isWanted={false} /><Reader name="button" /></>)
  drawn.shell = drawn.button = 0
  act(() => { startActivity({ kind: 'ai', label: 'Something else' }).end() })
  expect(drawn).toEqual({ shell: 0, button: 0 })
  let sync!: ReturnType<typeof startActivity>
  act(() => { sync = startActivity({ kind: 'sync', channel: 'ambient', label: 'Sync', total: 10 }) })
  for (let done = 1; done <= 5; done += 1) act(() => { sync.update({ completed: done }); vi.advanceTimersByTime(250) })
  expect(screen.getByTestId('button').textContent).toBe('true 5')
  expect(drawn.shell).toBe(0)
  act(() => { sync.end() })
  expect(screen.getByTestId('button').textContent).toBe('false null')
})
