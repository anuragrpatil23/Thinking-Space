// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LoadedPictureBlock, OpeningPageBlock, OpeningPictureBlock } from '@/components/lego_blocks/units/ui/LoadedPictureBlock'
import { untilDrawnBlock } from './helpers/untilDrawnBlock'

const PICTURE = 'data:image/png;base64,AAEC'
let come: Array<() => void> = []
const [make, letGo] = [vi.fn(() => 'blob:one'), vi.fn()]

beforeEach(() => {
  come = []
  vi.stubGlobal('IntersectionObserver', class {
    constructor(private readonly tell: (entries: Array<{ isIntersecting: boolean }>) => void) {}
    observe() { this.tell([{ isIntersecting: false }]); come.push(() => this.tell([{ isIntersecting: true }])) }
    disconnect() {}
  })
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: make, revokeObjectURL: letGo }))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); make.mockClear(); letGo.mockClear() })

it('reads a picture only when it comes near the screen', async () => {
  const [near, far] = [vi.fn(async () => PICTURE), vi.fn(async () => PICTURE)]
  render(<><LoadedPictureBlock pictureKey="a" alt="near" read={near} /><LoadedPictureBlock pictureKey="b" alt="far" read={far} /></>)
  await act(async () => come[0]())
  await untilDrawnBlock(() => screen.getByAltText('near'))
  expect(near).toHaveBeenCalledTimes(1)
  expect(far).not.toHaveBeenCalled()
})

it('reads a page only when it comes near the screen', async () => {
  const read = vi.fn(async () => '<p>A page</p>')
  render(<OpeningPageBlock pageKey="a" title="page.html" read={read} />)
  expect(read).not.toHaveBeenCalled()
  await act(async () => come[0]())
  expect(read).toHaveBeenCalledTimes(1)
})

it('holds a picture as a file and not as a text, and lets go of it when it leaves', async () => {
  const { unmount } = render(<LoadedPictureBlock pictureKey="a" alt="near" read={async () => PICTURE} />)
  await act(async () => come[0]())
  const picture = await untilDrawnBlock(() => screen.getByAltText('near'))
  expect(picture.getAttribute('src')).toBe('blob:one')
  expect(letGo).not.toHaveBeenCalled()
  unmount()
  expect(letGo).toHaveBeenCalledWith('blob:one')
})

it('leaves an address it was given to whoever gave it', async () => {
  const { unmount } = render(<LoadedPictureBlock pictureKey="a" alt="near" read={async () => 'blob:theirs'} />)
  await act(async () => come[0]())
  await untilDrawnBlock(() => screen.getByAltText('near'))
  unmount()
  expect(letGo).not.toHaveBeenCalled()
})

it('keeps no more of a picture than it shows, and the whole one for its large view', async () => {
  const drawn: number[][] = []
  vi.stubGlobal('createImageBitmap', async () => ({ width: 2400, height: 1500, close() {} }))
  vi.stubGlobal('devicePixelRatio', 2)
  const [pen, file] = [vi.spyOn(HTMLCanvasElement.prototype, 'getContext'), vi.spyOn(HTMLCanvasElement.prototype, 'toBlob')]
  pen.mockReturnValue({ drawImage: (_whole: unknown, ...at: number[]) => { drawn.push(at) } } as never)
  file.mockImplementation(done => done(new Blob(['small'])))
  render(<OpeningPictureBlock pictureKey="a" title="look.png" alt="near" maxHeight={300} read={async () => PICTURE} />)
  await act(async () => come[0]())
  await untilDrawnBlock(() => screen.getByAltText('near'))
  expect(drawn).toEqual([[0, 0, 960, 600]])
  expect((make.mock.calls as unknown as Blob[][])[0][0].size).toBe(5)
  fireEvent.click(screen.getByRole('button', { name: 'Make look.png large' }))
  const large = await untilDrawnBlock(() => within(screen.getByRole('dialog')).getByAltText('near'))
  expect(large.getAttribute('src')).toBe(PICTURE)
  pen.mockRestore(); file.mockRestore()
})
