// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { finishActiveEpubFlipBlock, flipEpubPageBlock, type EpubPageFlipRendererBlock } from '@/components/lego_blocks/units/epubPageFlipBlock'
import { untilBlock } from './helpers/untilBlock'

afterEach(() => { finishActiveEpubFlipBlock(); document.body.innerHTML = ''; vi.unstubAllGlobals() })

// Pressing the next-page key again before the last leaf had started to turn threw that turn away.
describe('quick page turns in an EPUB', () => {
  it('turns one page for every press, one after the other', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'about:blank', revokeObjectURL: () => undefined }))
    const stage = document.createElement('div')
    const frame = document.createElement('iframe')
    document.body.append(stage, frame)
    let page = 1
    let turning = 0
    let most = 0
    const renderer = {
      page: 1, pages: 40, size: 100, start: 0,
      getContents: () => [{ doc: frame.contentDocument!, index: 0 }],
      getBoundingClientRect: () => stage.getBoundingClientRect(),
    } as unknown as EpubPageFlipRendererBlock
    const turn = async () => {
      most = Math.max(most, ++turning)
      await new Promise((resolve) => setTimeout(resolve, 5))
      page += 1
      turning -= 1
    }
    await Promise.all(Array.from({ length: 5 }, () => flipEpubPageBlock({ renderer, stage, direction: 1, spread: true, paper: '#fff', night: false, turn })))
    await untilBlock(() => expect(page).toBe(6))
    expect(most).toBe(1)
  })
})
