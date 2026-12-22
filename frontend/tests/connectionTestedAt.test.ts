import { beforeEach, describe, expect, it } from 'vitest'
import {
  forgetConnectionTestedBlock,
  noteConnectionTestedBlock,
  readConnectionTestedAtBlock,
  testedAgoBlock,
} from '@/services/lego_blocks/units/connectionTestedAtBlock'

function installLocalStorageMock(): void {
  const store = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value) },
      removeItem: (key: string) => { store.delete(key) },
      clear: () => { store.clear() },
      key: (index: number) => [...store.keys()][index] ?? null,
      get length() { return store.size },
    },
  })
}

describe('when a connection last answered', () => {
  beforeEach(() => installLocalStorageMock())

  it('is kept per connection and forgotten on remove', () => {
    expect(readConnectionTestedAtBlock('openai')).toBeNull()
    noteConnectionTestedBlock('openai', 1_000)
    noteConnectionTestedBlock('github', 2_000)
    expect(readConnectionTestedAtBlock('openai')).toBe(1_000)
    forgetConnectionTestedBlock('openai')
    expect(readConnectionTestedAtBlock('openai')).toBeNull()
    expect(readConnectionTestedAtBlock('github')).toBe(2_000)
  })

  it('holds only times, never a key', () => {
    noteConnectionTestedBlock('claude', 5)
    expect(localStorage.getItem('ltm-connections-last-tested')).toBe('{"claude":5}')
  })

  it('reads as plain words', () => {
    const now = 10 * 24 * 3_600_000
    expect(testedAgoBlock(now - 20_000, now)).toBe('just now')
    expect(testedAgoBlock(now - 60_000, now)).toBe('1 minute ago')
    expect(testedAgoBlock(now - 5 * 60_000, now)).toBe('5 minutes ago')
    expect(testedAgoBlock(now - 3 * 3_600_000, now)).toBe('3 hours ago')
    expect(testedAgoBlock(now - 30 * 3_600_000, now)).toBe('yesterday')
    expect(testedAgoBlock(now - 4 * 24 * 3_600_000, now)).toBe('4 days ago')
  })
})
