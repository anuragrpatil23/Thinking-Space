// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import ReadingSessionEditModalBlock from '@/components/lego_blocks/integrations/ReadingSessionEditModalBlock'
import { buildChains, type ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'

const { edit } = vi.hoisted(() => ({ edit: vi.fn(async () => ({ ok: true, absorbed: 0, total: 1 })) }))
vi.mock('@/services/lego_blocks/integrations/thinkingspaceReadingBlock', () => ({ editThinkingspaceReadingRecord: edit }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({ getVaultFS: () => ({}) }))
afterEach(() => { cleanup(); edit.mockClear() })

const session = (over: Partial<ParsedSession>, from: string, to: string): ParsedSession => ({
  path: `${over.source}/${from}`, source: 'reading-md', project: 'garden', topic: 'Roses', userMsgCount: 1, hadClear: false, mtime: 0,
  startedIso: new Date(`2026-03-04T${from}`).toISOString(), endedIso: new Date(`2026-03-04T${to}`).toISOString(),
  sessionId: from, readingFilePath: 'garden/Roses.md', ...over,
})
/** Reads one document, then another, then talks with Claude about them: one row of the table. */
const row = () => buildChains([
  session({ userMsgCount: 5, topic: 'Tulips', readingFilePath: 'garden/Tulips.md' }, '10:00', '10:20'),
  session({ userMsgCount: 2 }, '10:30', '10:40'),
  session({ userMsgCount: 3 }, '10:42', '10:55'),
  session({ source: 'claude-code', userMsgCount: 9, topic: 'Which roses?', readingFilePath: undefined }, '11:00', '11:30'),
])

it('edits the last document read in the row, with its own pages', async () => {
  const chains = row()
  expect(chains).toHaveLength(1)
  render(<ReadingSessionEditModalBlock chain={chains[0]} dayChains={chains} onClose={() => {}} onSaved={() => {}} />)
  expect((screen.getByLabelText('Pages') as HTMLInputElement).value).toBe('3')
  expect((screen.getByLabelText('Start') as HTMLInputElement).value).toBe('2026-03-04T10:42')
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(edit).toHaveBeenCalled())
  expect((edit.mock.calls[0] as unknown[])[1]).toMatchObject({ key: '10:42', pages: 3 })
})

it('says that another record of the document goes into it, also one of the same row', () => {
  const chains = row()
  render(<ReadingSessionEditModalBlock chain={chains[0]} dayChains={chains} onClose={() => {}} onSaved={() => {}} />)
  expect(document.body.textContent).toContain('Absorbs 1 other record of Roses on save.')
})
