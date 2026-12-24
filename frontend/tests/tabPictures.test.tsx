// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const leaving = vi.fn()
const forget = vi.fn(async (_tabId: string) => {})
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({ isCapacitorNative: () => true }))
vi.mock('@/services/lego_blocks/units/topChromeNativeBridgeBlock', () => ({
  leavingNativeTabBlock: (...said: unknown[]) => leaving(...said),
  forgetNativeTabPictureBlock: (tabId: string) => forget(tabId),
}))

import { useTabPicturesBlock } from '@/components/lego_blocks/hooks/shared/useTabPicturesBlock'
import { tabPlaceBlock } from '@/services/lego_blocks/integrations/workspaceTabsBlock'

/** The shell's answer comes once the next tab is drawn: its own thread was busy with that. */
async function leaveOneForTwo(takenAfter: number) {
  let answer = (_at: number) => {}
  leaving.mockImplementation(() => new Promise<number>((done) => { answer = done }))
  const { result, rerender } = renderHook(({ id }) => useTabPicturesBlock(id), { initialProps: { id: 'one' } })
  result.current()
  rerender({ id: 'two' })
  await act(async () => answer(Date.now() + takenAfter))
}

describe('the picture on a tab card', () => {
  beforeEach(() => { leaving.mockReset(); forget.mockClear(); document.body.innerHTML = '' })

  it('is asked for the tab that is left, and kept when it was taken before the next one was drawn', async () => {
    await leaveOneForTwo(-1000)
    expect(leaving).toHaveBeenCalledWith('one', false)
    expect(forget).not.toHaveBeenCalled()
  })

  it('is forgotten when it came after the next tab was drawn', async () => {
    await leaveOneForTwo(1000)
    expect(forget).toHaveBeenCalledWith('one')
  })

  it('says when a sheet lies over the page, and not for one in a hidden page', async () => {
    document.body.innerHTML = '<div aria-modal="true"></div>'
    const sheet = document.body.firstElementChild!
    vi.spyOn(sheet, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
    await leaveOneForTwo(-1000)
    expect(leaving).toHaveBeenLastCalledWith('one', true)
    vi.spyOn(sheet, 'getClientRects').mockReturnValue([] as unknown as DOMRectList)
    await leaveOneForTwo(-1000)
    expect(leaving).toHaveBeenLastCalledWith('one', false)
  })
})

describe('what a card draws an icon for', () => {
  it.each([
    ['/', '/'], ['/reading?x=1', '/reading'], ['/tab/plants', '/tab/plants'], ['/thinking-space', '/thinking-space'],
    ['/thinking-space?file=Areas%2FBeans.md', 'file:note'], ['/thinking-space?file=Books%2FShore.PDF', 'file:pdf'],
    ['/thinking-space?file=A.excalidraw.md', 'file:drawing'], ['/thinking-space?file=a.jpeg', 'file:image'],
  ])('%s is %s', (route, place) => expect(tabPlaceBlock(route)).toBe(place))
})
