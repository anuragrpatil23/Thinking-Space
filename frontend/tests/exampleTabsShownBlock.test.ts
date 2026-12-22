import { beforeEach, describe, expect, it } from 'vitest'
import { setExampleTabShownBlock, shownExampleTabsBlock } from '@/services/lego_blocks/units/exampleTabsShownBlock'

const store = new Map<string, string>()
beforeEach(() => {
  store.clear()
  globalThis.localStorage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value) }, removeItem: (key: string) => { store.delete(key) } } as unknown as Storage
})

describe('which example tabs are on the rail', () => {
  it('is none until one is tried, on every build', () => {
    expect(shownExampleTabsBlock()).toEqual([])
  })
  it('remembers each one by itself', () => {
    setExampleTabShownBlock('a', true)
    setExampleTabShownBlock('b', true)
    setExampleTabShownBlock('a', true)
    expect(shownExampleTabsBlock()).toEqual(['b', 'a'])
    setExampleTabShownBlock('b', false)
    expect(shownExampleTabsBlock()).toEqual(['a'])
  })
  it('reads a broken setting as none', () => {
    setExampleTabShownBlock('a', true)
    for (const key of store.keys()) store.set(key, 'on')
    expect(shownExampleTabsBlock()).toEqual([])
  })
})
