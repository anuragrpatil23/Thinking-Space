// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useLatestThreadRoundsBlock, useThreadRoundsBlock } from '@/components/lego_blocks/hooks/useThreadRoundsBlock'
import { OpeningPictureBlock } from '@/components/lego_blocks/units/ui/LoadedPictureBlock'

const app = (api: object) => { (window as unknown as { electronAPI?: unknown }).electronAPI = api }
afterEach(() => { cleanup(); vi.useRealTimers(); app({}); delete (window as unknown as { electronAPI?: unknown }).electronAPI })

it('shows a picture, and the same one large after a click', async () => {
  const read = vi.fn(async () => 'data:image/png;base64,AA')
  render(<OpeningPictureBlock pictureKey="a" title="look.png" alt="The new list" read={read} />)
  await screen.findByAltText('The new list')
  fireEvent.click(screen.getByRole('button', { name: 'Make look.png large' }))
  const dialog = screen.getByRole('dialog', { name: 'look.png' })
  await within(dialog).findByAltText('The new list')
  fireEvent.click(within(dialog).getByText('Close'))
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('says why a picture cannot be shown', async () => {
  render(<OpeningPictureBlock pictureKey="a" title="look.png" alt="x" read={async () => { throw new Error('That file is not on this Mac.') }} />)
  await screen.findByText('That file is not on this Mac.')
})

it('gives the rounds of the topic asked for, and never those of the one before', async () => {
  app({ threadRoundsList: async (topic: number) => ({ ok: true, value: [{ id: `r${topic}` }] }), threadRoundsLatest: async () => ({ ok: true, value: { 7: '2026-12-23T09:00:00Z' } }) })
  const { result, rerender } = renderHook(({ topic }: { topic: number | null }) => useThreadRoundsBlock(topic), { initialProps: { topic: 1 as number | null } })
  await waitFor(() => expect(result.current).toEqual([{ id: 'r1' }]))
  rerender({ topic: 2 })
  expect(result.current).toEqual([])
  await waitFor(() => expect(result.current).toEqual([{ id: 'r2' }]))
  rerender({ topic: null })
  expect(result.current).toEqual([])
  const latest = renderHook(() => useLatestThreadRoundsBlock())
  await waitFor(() => expect(latest.result.current).toEqual({ 7: '2026-12-23T09:00:00Z' }))
})

it('looks again while on screen, and keeps the same list when nothing changed', async () => {
  vi.useFakeTimers()
  const list = vi.fn(async () => ({ ok: true, value: [{ id: 'r1' }] }))
  app({ threadRoundsList: list })
  const { result } = renderHook(() => useThreadRoundsBlock(1))
  await act(async () => { await vi.advanceTimersByTimeAsync(0) })
  const first = result.current
  await act(async () => { await vi.advanceTimersByTimeAsync(10_000) })
  expect(list).toHaveBeenCalledTimes(2)
  expect(result.current).toBe(first)
})

it('is empty where the app cannot be asked', () => {
  expect(renderHook(() => useThreadRoundsBlock(1)).result.current).toEqual([])
})
