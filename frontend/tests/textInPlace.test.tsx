// @vitest-environment jsdom
import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { TextInPlaceBlock } from '@/components/kit/UIKit'

vi.mock('@/components/lego_blocks/units/ui/InlineEditorBlock', () => ({
  preloadInlineEditorBlock: () => undefined,
  InlineEditorBlock: ({ value, onChange, onBlur, onCancel, ariaLabel }: { value: string; onChange: (text: string) => void; onBlur: (text: string) => void; onCancel: () => void; ariaLabel: string }) =>
    <textarea aria-label={ariaLabel} value={value} onChange={event => onChange(event.target.value)} onBlur={event => onBlur(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') onCancel() }} />,
}))
afterEach(cleanup)

function Page({ onSave }: { onSave: (text: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  return <TextInPlaceBlock value="It zooms." draft={draft} onDraft={setDraft} onCommit={(text) => { onSave(text); setDraft(null) }} label="Summary" />
}

it('is written over where it stands, in the box it was read in, and Escape leaves it as it was', () => {
  const onSave = vi.fn()
  render(<Page onSave={onSave} />)
  const placed = (element: HTMLElement) => element.className.split(' ').filter(name => /^-?(mx|px|py|w|text|block|rounded)/.test(name)).join(' ')
  const read = placed(screen.getByRole('button'))
  fireEvent.click(screen.getByRole('button'))
  expect(placed(screen.getByLabelText('Summary').parentElement!)).toBe(read)
  fireEvent.keyDown(screen.getByLabelText('Summary'), { key: 'Escape' })
  expect(onSave).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button'))
  fireEvent.change(screen.getByLabelText('Summary'), { target: { value: 'It pans.' } })
  fireEvent.blur(screen.getByLabelText('Summary'))
  expect(onSave).toHaveBeenCalledWith('It pans.')
})
