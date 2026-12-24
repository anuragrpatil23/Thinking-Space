// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { expect, it } from 'vitest'
import { useVaultGraphReplayBlock } from '@/components/lego_blocks/hooks/shared/useVaultGraphReplayBlock'
import type { VaultGraphData } from '@/services/orchestrators/vaultGraphOrch'

const graph = (maxBirthMs: number): VaultGraphData => ({ nodes: [], links: [], projects: [], minBirthMs: 100, maxBirthMs })

it('a playhead at the end stays at the end when notes come in; one put elsewhere stays there', () => {
  const { result, rerender } = renderHook(({ data }) => useVaultGraphReplayBlock(data), { initialProps: { data: graph(500) } })
  act(() => result.current.handleScrub(500))
  rerender({ data: graph(900) })
  expect(result.current.scrubMs).toBe(900)
  act(() => result.current.handleScrub(300))
  rerender({ data: graph(1200) })
  expect(result.current.scrubMs).toBe(300)
})
