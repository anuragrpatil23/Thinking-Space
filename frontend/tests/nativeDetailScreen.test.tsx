// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// An article opened over the Feed's list on the iPhone is a step of the phone's
// navigation, so Back closes it. Without the step, Back left F9's Feed for F9's
// menu, and on /feed an open article could not be left at all.

const env = vi.hoisted(() => ({ surface: 'capacitor-ios', mode: 'phone', native: true, calls: [] as string[] }))
vi.mock('@/components/lego_blocks/hooks/shared/useUILayoutBlock', () => ({ useUILayoutBlock: () => ({ layout: { surface: env.surface, mode: env.mode } }) }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({ isCapacitorNative: () => env.native }))
vi.mock('@/services/lego_blocks/units/topChromeNativeBridgeBlock', async () => {
  const { invokeNativeBackHandlerBlock } = await import('@/components/lego_blocks/hooks/shared/useNativeBackHandlerBlock')
  return {
    setNativeNavigationStackBlock: async (stack: string[]) => { env.calls.push(`stack ${stack.join(',')}`) },
    pushNativeWithForwardBlock: async (path: string, onForward: () => void) => { env.calls.push(`push ${path}`); onForward() },
    // Swift answers a pop with a "back" render, which runs the top handler
    popNativeNavigationBlock: async () => { env.calls.push('pop'); invokeNativeBackHandlerBlock() },
  }
})
const { useNativeDetailScreenBlock } = await import('@/components/lego_blocks/hooks/shared/useNativeDetailScreenBlock')
const { invokeNativeBackHandlerBlock } = await import('@/components/lego_blocks/hooks/shared/useNativeBackHandlerBlock')

function useArticle(seed = true) {
  const [article, setArticle] = useState<string | null>(null)
  const screen = useNativeDetailScreenBlock({ route: '/feed', shown: article !== null, onBack: () => setArticle(null), seed })
  return { article, setArticle, screen }
}
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve() })

beforeEach(() => {
  Object.assign(env, { surface: 'capacitor-ios', mode: 'phone', native: true, calls: [] })
})

describe('a screen opened over a page on the iPhone', () => {
  it('is pushed once, and Back closes it', async () => {
    const { result } = renderHook(() => useArticle())
    act(() => result.current.screen.open(() => result.current.setArticle('a')))
    await settle()
    expect(result.current.article).toBe('a')
    // The next article replaces this one; it is not another step
    act(() => result.current.screen.open(() => result.current.setArticle('b')))
    await settle()
    expect(result.current.article).toBe('b')
    expect(env.calls).toEqual(['stack /feed', 'push /feed'])
    act(() => { expect(invokeNativeBackHandlerBlock()).toBe(true) })
    expect(result.current.article).toBeNull()
  })

  it('closes from inside by going back the native way, so the stack agrees', async () => {
    const { result } = renderHook(() => useArticle())
    act(() => result.current.screen.open(() => result.current.setArticle('a')))
    await settle()
    act(() => result.current.screen.close())
    await settle()
    expect(env.calls[env.calls.length - 1]).toBe('pop')
    expect(result.current.article).toBeNull()
  })

  it('does not start the stack again on a page that is a pushed step itself', async () => {
    const { result } = renderHook(() => useArticle(false))
    act(() => result.current.screen.open(() => result.current.setArticle('a')))
    await settle()
    expect(env.calls).toEqual(['push /feed'])
  })

  it('elsewhere opens and closes in place', async () => {
    env.mode = 'desktop'
    env.surface = 'electron'
    env.native = false
    const { result } = renderHook(() => useArticle())
    act(() => result.current.screen.open(() => result.current.setArticle('a')))
    expect(result.current.article).toBe('a')
    act(() => result.current.screen.close())
    expect(result.current.article).toBeNull()
    expect(env.calls).toEqual([])
  })
})
