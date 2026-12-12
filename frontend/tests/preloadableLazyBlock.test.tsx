// @vitest-environment jsdom
import { Suspense } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { act, render } from '@testing-library/react'
import { preloadableLazyBlock } from '@/components/lego_blocks/units/preloadableLazyBlock'

const Hello = () => <p>hello</p>
const settle = () => act(async () => { await Promise.resolve() })

function show(Component: ReturnType<typeof preloadableLazyBlock<typeof Hello>>) {
  const fallback = vi.fn(() => <i>wait</i>)
  const Fallback = () => fallback()
  const view = render(<Suspense fallback={<Fallback />}><Component /></Suspense>)
  return { view, fallback }
}

describe('preloadableLazyBlock', () => {
  it('never renders the fallback once preloaded', async () => {
    const load = vi.fn(async () => ({ default: Hello }))
    const Lazy = preloadableLazyBlock(load)
    Lazy.preload()
    await settle()
    const { view, fallback } = show(Lazy)
    expect(view.container.innerHTML).toBe('<p>hello</p>')
    expect(fallback).not.toHaveBeenCalled()
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('suspends like lazy when nothing was preloaded', async () => {
    const { view, fallback } = show(preloadableLazyBlock(async () => ({ default: Hello })))
    expect(fallback).toHaveBeenCalled()
    await settle()
    expect(view.container.innerHTML).toBe('<p>hello</p>')
  })

  it('tries again after a failed preload', async () => {
    const load = vi.fn<() => Promise<{ default: typeof Hello }>>(async () => ({ default: Hello }))
    load.mockRejectedValueOnce(new Error('offline'))
    const Lazy = preloadableLazyBlock(load)
    Lazy.preload()
    await settle()
    const { view } = show(Lazy)
    await settle()
    expect(view.container.innerHTML).toBe('<p>hello</p>')
  })
})
