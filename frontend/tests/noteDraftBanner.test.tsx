// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import NoteDraftBannerBlock from '@/components/lego_blocks/integrations/NoteDraftBannerBlock'
import { DISCARD_AFTER_MS_BLOCK } from '@/components/lego_blocks/hooks/shared/useDelayedDiscardBlock'
import { RouteActivityContextBlock } from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import { appendCanvasFence } from '@/services/lego_blocks/units/noteCanvasBlock'
import { noteDraftSummaryBlock, plainDraftTextBlock } from '@/services/lego_blocks/units/noteDraftSummaryBlock'
import { unsavedPartOfDraftBlock, type NoteDraftEntryBlock } from '@/services/lego_blocks/units/noteDraftJournalBlock'

const NOW = new Date(2026, 11, 17, 18, 0)
const draft = (over: Partial<NoteDraftEntryBlock> = {}): NoteDraftEntryBlock => ({
  id: 'a', targetPath: 'thoughts/2026-12-17.md', content: 'Hello there', updatedAt: new Date(2026, 11, 17, 14, 5).toISOString(), createdTarget: false, ...over,
})
const line = (over: Partial<NoteDraftEntryBlock> = {}) => noteDraftSummaryBlock(draft(over), NOW)

describe('a draft in one line', () => {
  it('says how it starts, without the marks', () => {
    expect(plainDraftTextBlock('---\n## Tides\n\n> - [ ] the **sea** _bulges_ [twice](x), see [[moon|the moon]] and [[Orbits]]\n1. `x` snake_case_name 2 * 3 * 4'))
      .toBe('Tides the sea bulges twice, see the moon and Orbits x snake_case_name 2 * 3 * 4')
    expect(line({ content: '---\ntitle: "T"\n---\nThe moon\n' }).text).toBe('The moon')
  })
  it('counts one word as one', () => {
    expect(line({ content: 'Hello' }).size).toBe('1 word')
    expect(line({ content: 'one two three' }).size).toBe('3 words')
    expect(line({ kind: 'tasks', content: 'Buy ink\n\n' })).toMatchObject({ what: 'Unsaved tasks', size: '1 task', text: 'Buy ink' })
    expect(line({ kind: 'tasks', content: '- Buy ink\nCall' })).toMatchObject({ size: '2 tasks', text: 'Buy ink, Call' })
  })
  it('names what has no words', () => {
    expect(line({ kind: 'excalidraw-delta', content: '{"elements":[]}', targetPath: 'draw/Orbit.excalidraw.md' })).toMatchObject({ what: 'Unsaved drawing', text: '', instead: 'changes to a drawing', size: '', place: 'draw/Orbit' })
    expect(line({ content: '![[photo.png]]' })).toMatchObject({ text: '', instead: 'a picture', size: '' })
    const canvas = '```thinkspace-canvas v1\n{"elements":[]}\n```'
    expect(line({ content: appendCanvasFence('', canvas) })).toMatchObject({ text: '', instead: 'a drawing' })
    expect(line({ content: appendCanvasFence('Two words\n', canvas) })).toMatchObject({ text: 'Two words', size: '2 words and a drawing' })
    expect(line({ content: '---\nemotions:\n  - calm\n---\n' }).instead).toBe('no words, only its details')
  })
  it('says where it was headed and when it was typed', () => {
    expect(line().place).toBe('thoughts/2026-12-17')
    expect(line({ targetPath: null }).place).toBe('')
    expect(line().typed).toMatch(/^typed (2:05|14:05)/)
    expect(line({ updatedAt: new Date(2026, 11, 16, 23, 0).toISOString() }).typed).toMatch(/^typed yesterday, /)
    expect(line({ updatedAt: new Date(2026, 11, 2).toISOString() }).typed).not.toMatch(/:/)
    expect(line({ updatedAt: '' }).typed).toBe('')
  })
})

describe('the part its file does not have', () => {
  const FILE = '---\ntitle: "T"\n---\n# Garden\n\nRows of beans by the wall.\n\nWater them.\n'
  const said = (content: string, file: string | null) => noteDraftSummaryBlock(draft({ content }), NOW, unsavedPartOfDraftBlock(content, file))

  it('is what was typed at the end, also at the end of a line', () => {
    expect(said(`${FILE}\nPick on Friday.\nThen eat.`, FILE)).toMatchObject({ what: 'Unsaved words', text: 'Pick on Friday. Then eat.', size: '5 words' })
    expect(said(FILE.replace('wall.', 'wall. Peas too.'), FILE)).toMatchObject({ text: 'Peas too.', size: '2 words' })
  })
  it('is the changed line, when one in the middle was changed', () => {
    expect(said(FILE.replace('Rows of beans', 'Rows of peas'), FILE)).toMatchObject({ text: 'Rows of peas by the wall.', size: '6 words' })
  })
  it('is the whole draft when the file is gone, or nothing in particular is new', () => {
    expect(said(FILE, null)).toMatchObject({ what: 'Unsaved note', text: 'Garden Rows of beans by the wall. Water them.', size: '9 words' })
    expect(said('Water them.\n\nRows of beans by the wall.', FILE)).toMatchObject({ what: 'Unsaved note', size: '8 words' })
    expect(said(`${FILE}\n***`, FILE)).toMatchObject({ what: 'Unsaved note', size: '9 words' })
  })
  it('does not take the line ends of a Windows note for new words', () => {
    expect(said(`${FILE}Pick on Friday.`, FILE.replace(/\n/g, '\r\n'))).toMatchObject({ text: 'Pick on Friday.', size: '3 words' })
  })
  it('says when a drawing is new too', () => {
    const canvas = '```thinkspace-canvas v1\n{"elements":[]}\n```'
    expect(said(appendCanvasFence(`${FILE}\nPick.\n`, canvas), FILE)).toMatchObject({ text: 'Pick.', size: '1 word and a drawing' })
    expect(said(appendCanvasFence(FILE, canvas), FILE)).toMatchObject({ what: 'Unsaved note', text: '', instead: 'a drawing' })
  })
})

describe('the line on the page', () => {
  const onRestore = vi.fn()
  const onDiscard = vi.fn()
  beforeEach(() => { vi.useFakeTimers(); onRestore.mockReset(); onDiscard.mockReset() })
  afterEach(() => { cleanup(); vi.useRealTimers() })
  const banner = (drafts: NoteDraftEntryBlock[], here = true) => (
    <RouteActivityContextBlock.Provider value={here}>
      <NoteDraftBannerBlock drafts={drafts} phone={false} onRestore={onRestore} onDiscard={onDiscard} />
    </RouteActivityContextBlock.Provider>
  )
  const press = (name: string | RegExp) => fireEvent.click(screen.getAllByRole('button', { name })[0])
  const pass = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })

  it('stays until the person chooses, however short the note', () => {
    render(banner([draft({ content: 'Hi' })]))
    pass(60 * 60_000)
    expect(screen.queryByText('“Hi”')).not.toBeNull()
    expect(onDiscard).not.toHaveBeenCalled()
    press('Restore')
    expect(onRestore).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }))
  })

  it('deletes only when the time to undo has passed', () => {
    render(banner([draft()]))
    press('Discard')
    expect(screen.queryByText('Discarded:')).not.toBeNull()
    expect(screen.queryByRole('button', { name: 'Restore' })).toBeNull()
    pass(DISCARD_AFTER_MS_BLOCK - 1)
    expect(onDiscard).not.toHaveBeenCalled()
    pass(1)
    expect(onDiscard.mock.calls).toEqual([['a']])
  })

  it('takes it back with Undo', () => {
    render(banner([draft()]))
    press('Discard'); press('Undo')
    pass(60_000)
    expect(onDiscard).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Restore' })).not.toBeNull()
  })

  it('deletes at once when the person leaves the page', () => {
    const view = render(banner([draft()]))
    press('Discard')
    view.rerender(banner([draft()], false))
    expect(onDiscard.mock.calls).toEqual([['a']])
    pass(60_000)
    expect(onDiscard).toHaveBeenCalledTimes(1)
  })

  it('a closing app leaves the draft where it is', () => {
    render(banner([draft()]))
    press('Discard')
    act(() => { window.dispatchEvent(new Event('beforeunload')); window.dispatchEvent(new Event('pagehide')) })
    expect(onDiscard).not.toHaveBeenCalled()
  })

  it('shows the newest of several, and the rest on request', () => {
    render(banner([draft({ content: 'newest' }), draft({ id: 'b', content: 'older' }), draft({ id: 'c', content: 'oldest' })]))
    expect(screen.queryByText('“older”')).toBeNull()
    press('and 2 more')
    expect(screen.queryByText('“older”')).not.toBeNull()
    expect(screen.queryByText('“oldest”')).not.toBeNull()
  })
})
