// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import AiActivityProjectMappingSettingsBlock from '@/components/lego_blocks/integrations/AiActivityProjectMappingSettingsBlock'
import { readAiActivityMappingBlock, writeAiActivityMappingBlock } from '@/services/lego_blocks/units/aiActivityMappingBlock'

vi.mock('@/components/lego_blocks/hooks/shared/useAiActivityBlock', () => ({ useAiActivityBlock: () => ({ projects: [], sessions: [] }) }))
vi.mock('@/components/lego_blocks/hooks/shared/useProjectsBlock', () => ({ useProjectsBlock: () => ({ projects: [] }) }))
vi.mock('@/components/lego_blocks/units/ui/InlineEditorBlock', () => ({
  preloadInlineEditorBlock: () => {},
  InlineEditorBlock: ({ value, onChange, onBlur, ariaLabel }: { value: string; onChange: (next: string) => void; onBlur?: (value: string) => void; ariaLabel: string }) =>
    <input aria-label={ariaLabel} value={value} onChange={e => onChange(e.target.value)} onBlur={e => onBlur?.(e.target.value)} />,
}))
afterEach(cleanup)

it('takes a new name with a space in it, and keeps the rule while its field is empty', () => {
  writeAiActivityMappingBlock({ rules: [{ id: 'r', mode: 'exact', match: 'app', output: 'Garden', enabled: true }], colors: {} })
  render(<AiActivityProjectMappingSettingsBlock />)
  const field = () => screen.getByLabelText('Project name') as HTMLInputElement
  const type = (value: string) => fireEvent.change(field(), { target: { value } })
  type('')
  expect(field().value).toBe('')
  type('My ')
  expect(field().value).toBe('My ')
  type('My garden')
  expect(readAiActivityMappingBlock().rules[0].output).toBe('My garden')
  type('')
  fireEvent.blur(field())
  expect(field().value).toBe('My garden')
})
