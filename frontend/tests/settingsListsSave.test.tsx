// @vitest-environment jsdom
// A list in Settings saves by itself. What is changed while that save runs is saved too, and stays on the page.
import { act, cleanup, renderHook } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { useExplorerColorSettingsBlock } from '@/components/lego_blocks/hooks/shared/useExplorerColorSettingsBlock'
import { useMoonSceneSettingsBlock } from '@/components/lego_blocks/hooks/shared/useMoonSceneSettingsBlock'
import { useSchedulerSettingsBlock } from '@/components/lego_blocks/hooks/shared/useSchedulerSettingsBlock'
import type { SchedulerSettingsBlock } from '@/services/orchestrators/schedulerSettingsOrch'
import type { ExplorerFolderColorPreferenceBlock, MoonSceneMessagePreferenceBlock } from '@/services/orchestrators/vaultUiPreferencesOrch'

const SAVE_MS = 400
const kept = vi.hoisted(() => ({ moon: [] as unknown[] }))
vi.mock('@/services/orchestrators/vaultUiPreferencesOrch', async (original) => ({
  ...await original<object>(),
  setMoonSceneMessagesPreferenceOrch: async (messages: MoonSceneMessagePreferenceBlock[]) => {
    await new Promise(done => setTimeout(done, 400))
    kept.moon = messages
    return { moonSceneMessages: messages }
  },
}))
beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })
/** In small steps, so that the page is drawn between a save's start and its end, as it is for a person. */
const pass = async (ms: number) => {
  for (let left = ms; left > 0; left -= 50) await act(async () => { await vi.advanceTimersByTimeAsync(50) })
}

/** What Settings does with it: the saved value comes back as the prop. */
function useSaved<T>(first: T) {
  const [saved, setSaved] = useState(first)
  return { saved, save: async (next: T) => { await new Promise(done => setTimeout(done, SAVE_MS)); setSaved(structuredClone(next)) } }
}

it('a time added while the sync times are saved', async () => {
  const first = { tasks: [{ id: 'sync', timesOfDay: ['08:00'] }] } as unknown as SchedulerSettingsBlock
  const { result } = renderHook(() => {
    const { saved, save } = useSaved(first)
    return { saved, ...useSchedulerSettingsBlock({ schedulerSettings: saved, onSchedulerSettingsChange: save }) }
  })
  act(() => result.current.onAddScheduledTime('sync', '09:00'))
  await pass(500)
  act(() => result.current.onAddScheduledTime('sync', '10:00'))
  await pass(3000)
  expect(result.current.schedulerSettingsDraft.tasks[0].timesOfDay).toEqual(['08:00', '09:00', '10:00'])
  expect(result.current.saved.tasks[0].timesOfDay).toEqual(['08:00', '09:00', '10:00'])
})

it('a folder named while the colours are saved', async () => {
  const { result } = renderHook(() => {
    const { saved, save } = useSaved<ExplorerFolderColorPreferenceBlock[]>([])
    return { saved, ...useExplorerColorSettingsBlock({ explorerFolderColorRules: saved, onExplorerFolderColorRulesChange: save }) }
  })
  let id = ''
  act(() => { id = result.current.onAddExplorerColorRule('read') })
  await pass(900)
  act(() => result.current.onUpdateExplorerColorRule(id, { folderPath: 'reading' }))
  await pass(3000)
  expect(result.current.explorerFolderColorRulesDraft[0].folderPath).toBe('reading')
  expect(result.current.saved[0].folderPath).toBe('reading')
})

it('words typed while the moon’s messages are saved', async () => {
  const { result } = renderHook(() => useMoonSceneSettingsBlock())
  let id = ''
  act(() => { id = result.current.onAddMoonSceneMessage() })
  act(() => result.current.onUpdateMoonSceneMessage(id, { text: 'drink' }))
  await pass(900)
  act(() => result.current.onUpdateMoonSceneMessage(id, { text: 'drink water' }))
  await pass(3000)
  expect(kept.moon).toMatchObject([{ text: 'drink water' }])
})
