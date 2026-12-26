// @vitest-environment jsdom
import { createRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import AppSyncPanelBlock from '@/components/lego_blocks/integrations/AppSyncPanelBlock'
import AppSyncStatusDialogBlock from '@/components/lego_blocks/integrations/AppSyncStatusDialogBlock'
import AiEngineStatusDetailsBlock from '@/components/lego_blocks/units/AiEngineStatusDetailsBlock'
import type { AiEngineStatusBlock } from '@/components/lego_blocks/hooks/shared/useAiEngineStatusBlock'
import { aiEngineLineBlock } from '@/services/lego_blocks/integrations/intelligence/aiEngineLineBlock'
import type { EngineStateBlock } from '@/services/lego_blocks/units/intelligence/engineStatusBlock'
import { shortFolderPathBlock } from '@/services/lego_blocks/units/shortFolderPathBlock'
import { appSyncStatusLineBlock, syncChangesTextBlock, type AppSyncStatusBlock } from '@/components/lego_blocks/units/appSyncStatusBlock'

afterEach(cleanup)

const engine: EngineStateBlock = { kind: 'ready', source: 'supervisor', model: 'mlx-community/Qwen3.8-27B-4bit', checkedAt: 0 }
const aiCalm: AiEngineStatusBlock = { engine, running: 0, queued: 0, supervised: true, recentTokensPerSecond: null }
const NOW = new Date()
const calm: AppSyncStatusBlock = {
  gitActionRunning: null, gitSyncToolsSupported: true, lastGitActionSummary: null, lastGitCommitAt: null, lastGitPushAt: null,
  lastSyncAttemptAt: null, lastSyncedAt: NOW.getTime() / 1000, needsVaultSetup: false, syncActionRunning: null,
  lastSyncSummary: { mode: 'sync', finishedAt: NOW.getTime(), result: { totalFiles: 13241, parsedNodes: 12000, errors: [] } as never },
}
const failed: AppSyncStatusBlock = { ...calm, lastSyncSummary: { mode: 'sync', finishedAt: 1, result: { totalFiles: 3, parsedNodes: 1, errors: [{ path: 'a.md', error: 'bad date' }] } as never } }

describe("the top bar's menu", () => {
  const draw = (status = calm, ai = aiCalm) => {
    const acts = {
      setSyncPanelOpen: vi.fn(), onNewTab: vi.fn(), onSearch: vi.fn(), runSyncAction: vi.fn(async () => {}), openGitCommitDialog: vi.fn(),
      runGitAction: vi.fn(async () => {}), setAiRunsOpen: vi.fn(), onSettings: vi.fn(), openDebugPanel: vi.fn(),
    }
    render(<AppSyncPanelBlock {...status} {...acts} menuButtonRef={createRef()} aiEngineStatus={ai} debugUnreadCount={0} />)
    return acts
  }

  it('has an update first, while one is ready, and restarts for it', async () => {
    const updateRestart = vi.fn(async () => true)
    ;(window as { electronAPI?: unknown }).electronAPI = { updateReadyGet: async () => true, updateRestart }
    try {
      draw()
      fireEvent.click(await screen.findByText('Update ready · Restart'))
      expect(updateRestart).toHaveBeenCalledTimes(1)
      expect(screen.getAllByRole('menuitem')[0].dataset.label).toBe('Restarting…')
    } finally { cleanup(); delete (window as { electronAPI?: unknown }).electronAPI }
  })

  it('is a list of things to do, each of which does it and closes the menu', () => {
    const acts = draw()
    const rows = screen.getAllByRole('menuitem')
    expect(rows.map(row => row.dataset.label)).toEqual(['New tab', 'Search', 'Sync now', 'Git commit…', 'Git push', 'Sync status…', 'AI engine and runs', 'Debug console', 'Settings'])
    rows.filter(row => row.dataset.label !== 'Sync status…').forEach(row => fireEvent.click(row))
    const { setSyncPanelOpen, ...rest } = acts
    for (const [name, act] of Object.entries(rest)) expect(act, name).toHaveBeenCalledTimes(1)
    expect(acts.runSyncAction).toHaveBeenCalledWith('sync')
    expect(acts.runGitAction).toHaveBeenCalledWith('push')
    expect(setSyncPanelOpen).toHaveBeenCalledTimes(rows.length - 1)
  })

  it('"Sync status…" swaps the menu for the window, which closes on Done', () => {
    const acts = draw()
    fireEvent.click(screen.getByText('Sync status…'))
    expect(screen.queryByRole('menuitem')).toBeNull()
    expect(acts.setSyncPanelOpen).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('Done'))
    expect(acts.setSyncPanelOpen).toHaveBeenCalledWith(false)
  })

  it('has the app’s own zoom under Search, which stays open while it is pressed', () => {
    let level = 0
    vi.stubGlobal('electronAPI', { appZoomGet: () => level, appZoomSet: (next: number) => { level = next } })
    const { setSyncPanelOpen } = draw()
    const row = screen.getByRole('group', { name: 'Zoom' })
    expect(row.previousElementSibling?.textContent).toContain('Search')
    expect(row.textContent).toContain('100%')
    fireEvent.click(screen.getByLabelText('Zoom: more'))
    fireEvent.click(screen.getByLabelText('Zoom: more'))
    expect([level, row.textContent]).toEqual([1, 'Zoom120%'])
    // By the View menu, or ⌘-
    level = -0.5
    fireEvent(window, new Event('resize'))
    expect(row.textContent).toContain('91%')
    fireEvent.click(screen.getByLabelText('Zoom: 91%, back to the usual'))
    expect([level, row.textContent]).toEqual([0, 'Zoom100%'])
    for (let press = 0; press < 12; press += 1) fireEvent.click(screen.getByLabelText('Zoom: less'))
    expect([level, (screen.getByLabelText('Zoom: less') as HTMLButtonElement).disabled]).toEqual([-4, true])
    expect(setSyncPanelOpen).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('says how the sync stands in one line, red when it went wrong', () => {
    draw(failed)
    expect(screen.getByText('1 file could not be synced').className).toContain('text-destructive')
    // The AI group has a line of its own, and stays calm.
    expect(screen.getByText('AI engine ready · Qwen3.8 27B').className).not.toContain('text-destructive')
  })

  it('says how the AI engine stands under its own group, red when it is down', () => {
    draw(calm, { ...aiCalm, engine: { kind: 'down', source: 'health', checkedAt: 0 }, queued: 3 })
    expect(screen.getByText('AI engine off · 3 waiting').className).toContain('text-destructive')
    expect(screen.getByText(/^Synced/).className).not.toContain('text-destructive')
  })
})

it('the line says what runs, then what failed, then when it synced', () => {
  expect(appSyncStatusLineBlock(calm).text).toMatch(/^Synced .+ · 13[,.\s]?241 files$/)
  expect(appSyncStatusLineBlock({ ...failed, syncActionRunning: 'sync' })).toEqual({ text: 'Syncing…' })
  expect(appSyncStatusLineBlock({ ...calm, lastGitActionSummary: { mode: 'push', finishedAt: 1, error: 'rejected' } })).toEqual({ text: 'Last git push failed', bad: true })
  expect(appSyncStatusLineBlock({ ...calm, lastSyncedAt: 0, lastSyncSummary: null }).text).toBe('Not synced yet')
})

it('the status window has the details and the rebuild', () => {
  const rebuild = vi.fn()
  render(<AppSyncStatusDialogBlock {...failed} onRebuild={rebuild} onClose={() => {}} />)
  expect(screen.getByText('a.md')).toBeTruthy()
  fireEvent.click(screen.getByText('Rebuild index'))
  expect(rebuild).toHaveBeenCalled()
})

it('the AI line says what runs, and nothing red when there is no engine', () => {
  expect(aiEngineLineBlock({ ...aiCalm, running: 2 })).toEqual({ text: 'AI engine ready · Qwen3.8 27B · 2 running' })
  expect(aiEngineLineBlock({ ...aiCalm, engine: { kind: 'unknown', source: 'none', checkedAt: 0 } })).toEqual({ text: 'No AI engine set up' })
  expect(aiEngineLineBlock({ ...aiCalm, engine: { ...engine, kind: 'paused' } })).toEqual({ text: 'AI engine paused' })
})

it('the AI engine in full: why it is away, that nothing was lost, and the last failure', () => {
  const away: EngineStateBlock = { ...engine, kind: 'failed', failuresLastHour: 4, lastFailure: { at: new Date(NOW.getTime() - 120_000).toISOString(), reason: 'Out of memory', detail: 'metal::malloc', inFlight: [{ requestId: '1', job: 'session-digest' }] } }
  render(<AiEngineStatusDetailsBlock status={{ ...aiCalm, engine: away, queued: 2 }} now={NOW.getTime()} />)
  for (const words of ['Down', '4 failures in the last hour', '2 waiting', /^Paused, none lost/, 'Qwen3.8-27B-4bit', /2 min ago/, 'metal::malloc', /session-digest/]) expect(screen.getByText(words)).toBeTruthy()
})

it('what a sync found is said in words', () => {
  const result = { totalFiles: 13247, parsedNodes: 0, skippedFiles: 0, deletedNodes: 0, errors: [], durationMs: 1 }
  const run = { mode: 'sync' as const, finishedAt: 1, result }
  expect(syncChangesTextBlock(run)).toBe('Nothing new')
  expect(syncChangesTextBlock({ ...run, result: { ...result, parsedNodes: 12, deletedNodes: 3 } })).toBe('12 new or changed, 3 removed')
  expect(syncChangesTextBlock({ ...run, result: { ...result, errors: [{ path: 'a.md', error: 'x' }] } })).toBeNull()
  expect(syncChangesTextBlock({ ...run, mode: 'rebuild', result: { ...result, parsedNodes: 5 } })).toBe('All 5 notes read again')
})

it('a folder path fits on one line and keeps the folder’s name', () => {
  expect(shortFolderPathBlock('/Users/sam/Library/Mobile Documents/iCloud~md~obsidian/Documents/My-Notes/')).toBe('~/…/My-Notes')
  expect(shortFolderPathBlock('/Users/sam/Notes')).toBe('~/Notes')
  expect(shortFolderPathBlock('/Volumes/Disk/Notes')).toBe('/…/Notes')
  expect(shortFolderPathBlock('C:\\Users\\sam\\Docs\\Notes')).toBe('~/…/Notes')
})
