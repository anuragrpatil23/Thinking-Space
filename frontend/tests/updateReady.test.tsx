// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { shipReadyBlock } from '../electron/src/lego_blocks/shipReadyBlock'
import UpdateReadyRailBlock from '@/components/lego_blocks/integrations/UpdateReadyRailBlock'
import { TooltipProvider } from '@/components/lego_blocks/units/ui/tooltip'

afterEach(() => { cleanup(); delete (window as { electronAPI?: unknown }).electronAPI })
const show = () => render(<TooltipProvider><UpdateReadyRailBlock /></TooltipProvider>)

it('is there only while a version is ready, and restarts when pressed', async () => {
  let tell: (isReady: boolean) => void = () => {}
  const updateRestart = vi.fn(async () => true)
  ;(window as { electronAPI?: unknown }).electronAPI = { updateReadyGet: async () => false, onUpdateReadyChanged: (handler: typeof tell) => { tell = handler; return () => {} }, updateRestart }
  show()
  await act(async () => {})
  expect(screen.queryByRole('button')).toBeNull()
  act(() => tell(true))
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Update ready · Restart' })) })
  expect(updateRestart).toHaveBeenCalledTimes(1)
  act(() => tell(false)) // it is being put in
  expect((screen.getByRole('button', { name: 'Restarting…' }) as HTMLButtonElement).disabled).toBe(true)
})

it('goes when nothing came of it, and is not there on the web', async () => {
  show()
  expect(screen.queryByRole('button')).toBeNull()
  cleanup()
  ;(window as { electronAPI?: unknown }).electronAPI = { updateReadyGet: async () => true, updateRestart: async () => false }
  show()
  const button = await screen.findByRole('button')
  await act(async () => { fireEvent.click(button) })
  expect(screen.queryByRole('button')).toBeNull()
})

it('asks the tool for a restart only when there is something to restart for', () => {
  const place = mkdtempSync(join(tmpdir(), 'ready-'))
  try {
    let changed = () => {}
    const close = vi.fn()
    // The folder's own notice is macOS's, and comes when it likes: here the test gives it.
    const ship = shipReadyBlock(place, (_folder, onAny) => { changed = onAny; return { on: vi.fn(), close } })
    expect([ship.isReady(), ship.askRestart()]).toEqual([false, false])
    const heard: boolean[] = []
    const stop = ship.watch(isReady => heard.push(isReady))
    writeFileSync(join(place, 'ready.json'), '{}')
    for (const gone of [{ pid: process.pid, at: 1 }, { pid: 2 ** 30, at: Date.now() }, {}]) { // from before the Mac was started; ended; no word
      writeFileSync(join(place, 'running.json'), JSON.stringify(gone))
      expect(ship.isReady()).toBe(false)
    }
    writeFileSync(join(place, 'running.json'), JSON.stringify({ pid: process.pid, at: Date.now() }))
    changed(); changed()
    expect(heard).toEqual([true])
    expect(ship.askRestart()).toBe(true)
    expect(JSON.parse(readFileSync(join(place, 'asks/restart.json'), 'utf8')).at).toBeGreaterThan(0)
    writeFileSync(join(place, 'shipping.json'), '{}')
    changed()
    expect(heard).toEqual([true, false])
    stop()
    expect(close).toHaveBeenCalledTimes(1)
    expect(shipReadyBlock(join(place, 'none')).watch(() => {})()).toBeUndefined()
  } finally { rmSync(place, { recursive: true, force: true }) }
})
