// @vitest-environment jsdom
import { renderHook, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

const vault = vi.hoisted(() => ({ paths: [] as string[], lastReadAsked: 0 }))
vi.mock('@/services/orchestrators/fileSystemOrch', () => ({ listMarkdownPaths: async () => vault.paths }))
vi.mock('@/services/orchestrators/pdfReadingPositionSyncOrch', () => ({ readLastReadDocumentsOrch: async () => { vault.lastReadAsked += 1; return [] } }))

import { useReadingStartBlock } from '@/components/lego_blocks/hooks/shared/useReadingStartBlock'

const onOpen = () => {}
const onMac = () => renderHook(() => useReadingStartBlock({ onIos: false, onOpen })).result

it('on the Mac too, a vault with no textbook says so, and Reading opens on what it has', async () => {
  vault.paths = ['Notes/a.md']
  const start = onMac()
  await waitFor(() => expect(start.current.hasTextbooks).toBe(false))
  expect(vault.lastReadAsked).toBe(0)
})

it('one with a textbook keeps its shelf', async () => {
  vault.paths = ['Work/AI-Textbooks/sea-textbook.md']
  const start = onMac()
  await waitFor(() => expect(start.current.hasTextbooks).toBe(true))
})
