// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SessionShownFilesBlock } from '@/components/lego_blocks/integrations/SessionShownFilesBlock'
import type { ClaudeShownFileBlock } from '@/services/lego_blocks/units/openClaudeSessionTypesBlock'
import { untilDrawnBlock } from './helpers/untilDrawnBlock'

const file = (n: number, more: Partial<ClaudeShownFileBlock> = {}): ClaudeShownFileBlock => ({ key: `k${n}`, name: `sketch-${n}.png`, caption: `Sketch ${n}`, at: '2026-12-22T10:00:00.000Z', canShow: true, ...more })
const show = (files: ClaudeShownFileBlock[]) => {
  const picture = vi.fn(async (_id: string, key: string) => ({ ok: true as const, value: `data:image/png;base64,${key}` }))
  ;(window as unknown as { electronAPI: unknown }).electronAPI = { claudeSessionsShownFiles: async () => ({ ok: true, value: files }), claudeSessionsShownPicture: picture }
  return { picture, ...render(<SessionShownFilesBlock sessionId="s" label="Shown to you" />) }
}
afterEach(() => { cleanup(); delete (window as unknown as { electronAPI?: unknown }).electronAPI })

describe('what a session showed', () => {
  it('puts the newest in sight and numbers them in the order they came', async () => {
    const { picture } = show([file(1), file(2), file(3)])
    expect(await untilDrawnBlock(() => screen.getByAltText('Sketch 3'))).toBeTruthy()
    expect(picture).toHaveBeenCalledWith('s', 'k3')
    expect(screen.getAllByRole('listitem').map(row => row.textContent?.slice(0, 13))).toEqual(['2sketch-2.png', '1sketch-1.png'])
    expect(picture).toHaveBeenCalledTimes(1)
  })

  it('makes one large, and goes to the one before and after', async () => {
    show([file(1), file(2), file(3)])
    fireEvent.click(await untilDrawnBlock(() => screen.getByText('sketch-2.png')))
    const dialog = screen.getByRole('dialog', { name: '2. sketch-2.png' })
    expect(await untilDrawnBlock(() => within(dialog).getByAltText('Sketch 2'))).toBeTruthy()
    fireEvent.click(within(dialog).getByLabelText('Earlier'))
    expect(screen.getByRole('dialog', { name: '1. sketch-1.png' })).toBeTruthy()
    expect((screen.getByLabelText('Earlier') as HTMLButtonElement).disabled).toBe(true)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' })
    expect(screen.getByRole('dialog', { name: '2. sketch-2.png' })).toBeTruthy()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('keeps the line of one that was cleared, and cannot open it', async () => {
    show([file(1), file(2, { canShow: false })])
    expect(await untilDrawnBlock(() => screen.getByAltText('Sketch 1'))).toBeTruthy()
    expect((screen.getByText('sketch-2.png').closest('button') as HTMLButtonElement).disabled).toBe(true)
  })

  it('draws nothing where there is nothing, or no desktop app', async () => {
    const { container, unmount } = show([])
    await Promise.resolve()
    expect(container.innerHTML).toBe('')
    unmount()
    delete (window as unknown as { electronAPI?: unknown }).electronAPI
    expect(render(<SessionShownFilesBlock sessionId="s" label="Shown to you" />).container.innerHTML).toBe('')
  })
})
