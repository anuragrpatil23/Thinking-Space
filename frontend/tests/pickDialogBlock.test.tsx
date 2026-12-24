// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PickDialogBlock } from '@/components/lego_blocks/units/ui/PickDialogBlock'

afterEach(cleanup)

const options = [
  { value: 'a', label: 'General', detail: 'Interpretability' },
  { value: 'b', label: 'General', detail: 'Learn AI' },
  { value: 'c', label: 'Ideas' },
]

describe('PickDialogBlock', () => {
  it('finds by every word typed, in the name or the line under it, and picks with Enter', () => {
    const onPick = vi.fn()
    render(<PickDialogBlock title="Move to…" options={options} onPick={onPick} onClose={() => {}} />)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'learn gen' } })
    expect(screen.getAllByRole('option')).toHaveLength(1)
    fireEvent.submit(screen.getByRole('dialog'))
    expect(onPick).toHaveBeenCalledWith('b')
  })

  it('moves with the arrows, round the end, and picks nothing when nothing is found', () => {
    const onPick = vi.fn()
    render(<PickDialogBlock title="Move to…" options={options} onPick={onPick} onClose={() => {}} />)
    const box = screen.getByRole('combobox')
    fireEvent.keyDown(box, { key: 'ArrowUp' })
    expect(screen.getAllByRole('option').map(option => option.getAttribute('aria-selected'))).toEqual(['false', 'false', 'true'])
    // The focus stays in the field, so the field names the marked row for a screen reader.
    expect(document.getElementById(box.getAttribute('aria-activedescendant') ?? '')).toBe(screen.getAllByRole('option')[2])
    fireEvent.change(box, { target: { value: 'zzz' } })
    fireEvent.submit(screen.getByRole('dialog'))
    expect(onPick).not.toHaveBeenCalled()
  })

  it('starts in its field at a computer; under a finger the keyboard waits until the field is touched', () => {
    const show = () => render(<PickDialogBlock title="Move to…" options={options} onPick={() => {}} onClose={() => {}} />)
    show()
    expect(document.activeElement).toBe(screen.getByRole('combobox'))
    cleanup()
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)', addEventListener() {}, removeEventListener() {} }))
    show()
    expect(document.activeElement).not.toBe(screen.getByRole('combobox'))
    vi.unstubAllGlobals()
  })
})
