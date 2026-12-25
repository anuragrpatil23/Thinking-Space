// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'

// The graph beside a session or a note says what it found only once the graph is there.

const graph = vi.hoisted(() => ({ load: vi.fn() }))
vi.mock('@/services/orchestrators/vaultGraphOrch', () => ({ loadVaultGraph: graph.load }))
vi.mock('@/components/lego_blocks/units/VaultGraphCanvasBlock', () => ({ default: () => null }))

import PathGraphSlideOverBlock from '@/components/lego_blocks/integrations/PathGraphSlideOverBlock'
import SessionGraphSlideOverBlock from '@/components/lego_blocks/integrations/SessionGraphSlideOverBlock'

const chain = {
  project: 'Garden', topic: 'Beds', startedIso: '2026-01-02T10:00:00Z', endedIso: '2026-01-02T10:30:00Z',
  touchedPaths: ['/elsewhere/code.ts'], sessions: [],
} as unknown as ActivityChain
const target = { path: 'garden/beds.md', kind: 'file' as const }
const empty = { nodes: [], links: [], projects: [], maxBirthMs: 0 }

beforeEach(() => { graph.load.mockReset() })
afterEach(cleanup)

it.each([
  ['a session', () => <SessionGraphSlideOverBlock chain={chain} onClose={() => {}} />, /worked outside your folder/],
  ['a note', () => <PathGraphSlideOverBlock target={target} onClose={() => {}} />, /not in the graph yet/],
])('%s: nothing is said about it while the graph is built, nor when it could not be', async (_name, panel, claim) => {
  let done: (value: unknown) => void = () => {}
  graph.load.mockReturnValueOnce(new Promise(resolve => { done = resolve }))
  render(panel())
  expect(screen.queryByText(claim)).toBeNull()
  await act(async () => { done(empty) })
  expect(screen.getByText(claim)).toBeTruthy()

  cleanup()
  graph.load.mockRejectedValueOnce(new Error('no disk'))
  await act(async () => { render(panel()) })
  expect(screen.getByText('The graph could not be drawn')).toBeTruthy()
  expect(screen.queryByText(claim)).toBeNull()
})

it('a session whose files were found by the time alone says so', async () => {
  graph.load.mockResolvedValueOnce({ ...empty, nodes: [{ id: 'garden/beds.md', aiTouchMs: Date.parse('2026-01-02T10:10:00Z') }] })
  await act(async () => { render(<SessionGraphSlideOverBlock chain={{ ...chain, touchedPaths: [] }} onClose={() => {}} />) })
  expect(screen.getByText(/1 file touched around then/)).toBeTruthy()
})
