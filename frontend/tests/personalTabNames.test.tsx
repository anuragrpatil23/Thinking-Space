// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const files = vi.hoisted(() => new Map<string, string>())
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({
  getVaultFS: () => ({
    read: async (path: string) => { if (!files.has(path)) throw new Error('no such file'); return files.get(path)! },
    write: async (path: string, text: string) => { files.set(path, text) },
    exists: async (path: string) => files.has(path),
    list: async () => ({ files: [], folders: [] }),
    mkdir: async () => undefined,
  }),
}))

import { usePersonalTabNameBlock } from '@/components/lego_blocks/hooks/usePersonalTabNameBlock'
import { cleanPersonalTabNameBlock, namedPersonalTabBlock, personalTabNameBlock, registerPersonalTabNamesBlock } from '@/services/lego_blocks/units/personalTabNamesBlock'
import { loadPersonalTabNamesOrch, savePersonalTabNameOrch } from '@/services/orchestrators/personalTabNamesOrch'

const MOVED = { id: 'moved', formerNameSettings: { label: 'oldLabel', iconText: 'oldIcon' } }
const UI = '.thinking-space/preferences/ui.json'

beforeEach(() => { files.clear(); registerPersonalTabNamesBlock({ moved: { label: '', iconText: '' } }) })
afterEach(cleanup)

describe("a personal tab's name", () => {
  it('is its own until the person gives it one, and the page follows at once', async () => {
    const { result } = renderHook(() => usePersonalTabNameBlock('moved', 'Own'))
    expect(result.current).toBe('Own')
    await act(() => savePersonalTabNameOrch('moved', { label: '  My  tab ', iconText: 'mt' }))
    expect(result.current).toBe('My tab')
    expect(namedPersonalTabBlock({ id: 'moved', label: 'Own' })).toEqual({ id: 'moved', label: 'My tab', iconText: 'mt' })
  })

  it('counts a name chosen where it used to be kept, until it is changed or cleared here', async () => {
    files.set(UI, JSON.stringify({ oldLabel: 'Before', oldIcon: 'b4' }))
    await loadPersonalTabNamesOrch([MOVED])
    expect(personalTabNameBlock('moved')).toEqual({ label: 'Before', iconText: 'b4' })
    await savePersonalTabNameOrch('moved', { label: '', iconText: '' })
    await loadPersonalTabNamesOrch([MOVED])
    expect(personalTabNameBlock('moved')).toEqual({ label: '', iconText: '' })
    expect(JSON.parse(files.get(UI)!)).toEqual({ oldLabel: 'Before', oldIcon: 'b4' })
  })

  it('takes three signs for an icon, an emoji being one, and nothing from a broken file', () => {
    expect(cleanPersonalTabNameBlock({ label: 5, iconText: '👨‍👩‍👧 📈 ab' })).toEqual({ label: '', iconText: '👨‍👩‍👧📈a' })
    expect(cleanPersonalTabNameBlock(null)).toEqual({ label: '', iconText: '' })
  })
})
