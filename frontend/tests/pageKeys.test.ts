// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { focusPageSearchBlock, undoFromNoticeBlock } from '@/components/lego_blocks/units/pageKeysBlock'
import { dismissTabNoticeBlock, getTabNoticesBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

afterEach(() => { document.body.innerHTML = ''; for (const { id } of getTabNoticesBlock()) dismissTabNoticeBlock(id) })

describe('⌘F', () => {
  it('goes to the search field of the page that is shown, not of one kept behind it', () => {
    document.body.innerHTML = '<div aria-hidden="true"><input type="search" id="behind"></div><input type="search" id="page">'
    expect(focusPageSearchBlock()).toBe(true)
    expect(document.activeElement?.id).toBe('page')
  })
  it('stays inside a dialog that is open', () => {
    document.body.innerHTML = '<input type="search" id="page"><div role="dialog" aria-modal="true"><p>Remove it?</p></div>'
    expect(focusPageSearchBlock()).toBe(false)
  })
  it('leaves the key alone where there is nothing to search', () => {
    expect(focusPageSearchBlock()).toBe(false)
  })
})

describe('⌘Z', () => {
  it('does the undo of the latest notice, once', () => {
    const [first, second] = [vi.fn(), vi.fn()]
    showTabNoticeBlock({ text: 'Removed one', action: { label: 'Undo', run: first } })
    showTabNoticeBlock({ text: 'Removed two', action: { label: 'Undo', run: second } })
    showTabNoticeBlock({ text: 'Saved' })
    expect(undoFromNoticeBlock(document.body)).toBe(true)
    expect([first.mock.calls.length, second.mock.calls.length]).toEqual([0, 1])
    expect(getTabNoticesBlock().map(({ text }) => text)).toEqual(['Removed one', 'Saved'])
  })
  it('is the field’s own while something is being written', () => {
    const run = vi.fn()
    showTabNoticeBlock({ text: 'Removed', action: { label: 'Undo', run } })
    document.body.innerHTML = '<div contenteditable="true"><p id="p">Words</p></div>'
    expect(undoFromNoticeBlock(document.getElementById('p'))).toBe(false)
    expect(run).not.toHaveBeenCalled()
  })
})
