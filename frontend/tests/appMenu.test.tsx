// @vitest-environment jsdom
import { createRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import AppSyncPanelBlock from '@/components/lego_blocks/integrations/AppSyncPanelBlock'
import AppSyncStatusDialogBlock from '@/components/lego_blocks/integrations/AppSyncStatusDialogBlock'
import { appSyncStatusLineBlock, type AppSyncStatusBlock } from '@/components/lego_blocks/units/appSyncStatusBlock'

afterEach(cleanup)

const engine = { kind: 'ready', model: null, detail: null, lastFailure: null, speed: null } as unknown as AppSyncStatusBlock['aiEngineStatus']['engine']
const NOW = new Date()
const calm: AppSyncStatusBlock = {
  aiEngineStatus: { engine, running: 0, queued: 0, recentTokensPerSecond: null } as AppSyncStatusBlock['aiEngineStatus'],
  gitActionRunning: null, gitSyncToolsSupported: true, lastGitActionSummary: null, lastGitCommitAt: null, lastGitPushAt: null,
  lastSyncAttemptAt: null, lastSyncedAt: NOW.getTime() / 1000, needsVaultSetup: false, syncActionRunning: null,
  lastSyncSummary: { mode: 'sync', finishedAt: NOW.getTime(), result: { totalFiles: 13241, parsedNodes: 12000, errors: [] } as never },
}
const failed: AppSyncStatusBlock = { ...calm, lastSyncSummary: { mode: 'sync', finishedAt: 1, result: { totalFiles: 3, parsedNodes: 1, errors: [{ path: 'a.md', error: 'bad date' }] } as never } }

describe("the top bar's menu", () => {
  const draw = (status = calm) => {
    const acts = {
      setSyncPanelOpen: vi.fn(), onNewTab: vi.fn(), onSearch: vi.fn(), runSyncAction: vi.fn(async () => {}), openGitCommitDialog: vi.fn(),
      runGitAction: vi.fn(async () => {}), setAiRunsOpen: vi.fn(), openDebugPanel: vi.fn(),
    }
    render(<AppSyncPanelBlock {...status} {...acts} menuButtonRef={createRef()} aiEngineNeedsAttention={false} debugUnreadCount={0} />)
    return acts
  }

  it('is a list of things to do, each of which does it and closes the menu', () => {
    const acts = draw()
    const rows = screen.getAllByRole('menuitem')
    expect(rows.map(row => row.dataset.label)).toEqual(['New tab', 'Search', 'Sync now', 'Git commit…', 'Git push', 'AI runs', 'Debug console', 'Sync status…'])
    rows.slice(0, -1).forEach(row => fireEvent.click(row))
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

  it('says how the sync stands in one line, red when it went wrong', () => {
    draw(failed)
    expect(screen.getByText('1 file could not be synced').className).toContain('text-destructive')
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
