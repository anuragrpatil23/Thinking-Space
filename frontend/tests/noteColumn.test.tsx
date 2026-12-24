// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import NoteColumnBlock from '@/components/lego_blocks/units/NoteColumnBlock'
import { readMarkdownEditorSettingsBlock, writeMarkdownEditorSettingsBlock } from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'

beforeEach(() => localStorage.clear())
afterEach(cleanup)
const column = () => screen.getByTestId('note').style.getPropertyValue('--note-column')
const set = (patch: object) => act(() => writeMarkdownEditorSettingsBlock({ ...readMarkdownEditorSettingsBlock(), ...patch }))

it('a note stands in the middle at 680, and an open one follows the setting', () => {
  render(<NoteColumnBlock onPhone={false} data-testid="note">words</NoteColumnBlock>)
  expect(column()).toBe('680px')
  set({ noteWidthPx: 900 })
  expect(column()).toBe('900px')
  set({ noteInMiddle: false })
  expect(column()).toBe('')
  expect(screen.getByTestId('note').hasAttribute('data-note-column')).toBe(false)
  set({ noteInMiddle: true })
  expect(column()).toBe('900px')
})

it('a phone has no column, and a width out of range is brought back into it', () => {
  render(<NoteColumnBlock onPhone data-testid="note">words</NoteColumnBlock>)
  expect(column()).toBe('')
  set({ noteWidthPx: 9000 })
  expect(readMarkdownEditorSettingsBlock().noteWidthPx).toBe(1200)
})
