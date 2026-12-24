// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import type { ScheduleSpecBlock } from '@/services/lego_blocks/integrations/schedulesBlock'

const there = { key: 'water', label: 'com.thinkingspace.water', title: 'Water', enabled: true, schedule: { kind: 'interval', seconds: 60 }, execution: { kind: 'shell', command: '/bin/echo', args: [] }, managedBy: 'thinking-space', createdAt: '2026-01-01', updatedAt: '2026-01-01' } as ScheduleSpecBlock
const save = vi.fn(async (spec: ScheduleSpecBlock) => spec)
vi.mock('@/services/lego_blocks/integrations/schedulesBlock', () => ({
  getScheduleBlock: async (key: string) => (key === there.key ? there : null), saveScheduleBlock: (spec: ScheduleSpecBlock) => save(spec),
}))
vi.mock('@/components/lego_blocks/units/ui/InlineEditorBlock', () => ({
  preloadInlineEditorBlock: () => {},
  default: ({ value, onChange, ariaLabel }: { value: string; onChange: (next: string) => void; ariaLabel: string }) => <input aria-label={ariaLabel} value={value} onChange={event => onChange(event.target.value)} />,
}))
const { default: ScheduleFormBlock } = await import('@/components/lego_blocks/integrations/ScheduleFormBlock')

afterEach(() => { cleanup(); save.mockClear() })
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

it('a new schedule does not take the place of the one that has its key', async () => {
  render(<MemoryRouter><ScheduleFormBlock mode="create" /></MemoryRouter>)
  type('Key (slug)', 'water')
  type('Title', 'Water the roof')
  fireEvent.click(screen.getByRole('radio', { name: 'Shell command' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Shell command' }), { target: { value: '/bin/date' } })
  fireEvent.click(screen.getByRole('button', { name: 'Create schedule' }))
  await waitFor(() => expect(screen.getByText(/already a schedule/)).toBeTruthy())
  expect(save).not.toHaveBeenCalled()
  type('Key (slug)', 'water-roof')
  fireEvent.click(screen.getByRole('button', { name: 'Create schedule' }))
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
})
