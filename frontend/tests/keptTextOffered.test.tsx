// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { expect, it, vi } from 'vitest'

const kept = vi.hoisted(() => ({ entries: [] as Array<Record<string, unknown>> }))
vi.mock('@/services/lego_blocks/integrations/noteDraftJournalStoreBlock', () => ({
  readAllDraftsBlock: async () => [...kept.entries],
  writeHotDraftBlock: (entry: Record<string, unknown>) => { kept.entries.push(entry); return true },
  writeDurableDraftBlock: async () => true,
  resolveDraftBlock: async (id: string) => { kept.entries = kept.entries.filter(entry => entry.id !== id) },
}))

import { useNoteDraftRecoveryBlock } from '@/components/lego_blocks/hooks/shared/useNoteDraftRecoveryBlock'
import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import { keepTextAsDraftBlock } from '@/services/lego_blocks/integrations/keepTextAsDraftBlock'

it('New Note, already opened this session, offers text another page gave up on, until it is settled', async () => {
  let active = true
  const wrapper = ({ children }: { children: ReactNode }) => <RouteActivityProviderBlock active={active}>{children}</RouteActivityProviderBlock>
  const own: string[] = []
  const { result, rerender } = renderHook(() => useNoteDraftRecoveryBlock({ own }), { wrapper })
  const leaveAndReturn = async (between: () => void) => {
    active = false; rerender()
    between()
    active = true; rerender()
    await act(async () => { await new Promise(done => setTimeout(done, 20)) })
  }
  await act(async () => {})
  const offered = () => result.current.recoverableDrafts.map(entry => entry.content)
  expect(offered()).toEqual([])

  await leaveAndReturn(() => { keepTextAsDraftBlock('words that found no place') })
  await waitFor(() => expect(offered()).toEqual(['words that found no place']))
  // A second one joins the first, and one that was saved after all is not offered
  await leaveAndReturn(() => { keepTextAsDraftBlock('more words'); keepTextAsDraftBlock('landed after all')() })
  expect(offered().sort()).toEqual(['more words', 'words that found no place'])

  // Restored: its entry is still in the journal, and it is not offered again
  act(() => result.current.forgetDraft(result.current.recoverableDrafts[0].id))
  await leaveAndReturn(() => {})
  expect(offered()).toHaveLength(1)
})
