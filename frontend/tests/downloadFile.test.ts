// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { downloadTabFileOrch, downloadTabTextFileOrch } from '@/services/orchestrators/tabServicesOrch'

const app = vi.hoisted(() => ({ isPhone: true, told: [] as string[] }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', async (real) => ({ ...await real<object>(), isCapacitorNative: () => app.isPhone }))
vi.mock('@/services/lego_blocks/units/debugLogBlock', async (real) => ({ ...await real<object>(), tellFailureBlock: (words: string) => { app.told.push(words) } }))

const share = vi.fn<(data: { files: File[] }) => Promise<void>>()
const clicked: string[] = []
beforeEach(() => {
  app.told = []
  clicked.length = 0
  share.mockReset().mockResolvedValue()
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { share }))
  URL.createObjectURL = () => 'blob:here'
  URL.revokeObjectURL = () => undefined
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { clicked.push(this.download) })
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })
const settled = () => new Promise(resolve => setTimeout(resolve, 0))

it('goes to the share sheet on the iPhone and iPad, before anything is waited for', () => {
  app.isPhone = true
  downloadTabTextFileOrch('weight.csv', 'day,kg\n', 'text/csv')
  const [file] = share.mock.calls[0][0].files
  expect([file.name, file.size, file.type]).toEqual(['weight.csv', 7, 'text/csv;charset=utf-8'])
  expect(clicked).toEqual([])
})

it('hands over a file that is made already, as it is', () => {
  app.isPhone = true
  downloadTabFileOrch(new File([new Uint8Array(3)], 'book.epub', { type: 'application/epub+zip' }))
  const [file] = share.mock.calls[0][0].files
  expect([file.name, file.size, file.type]).toEqual(['book.epub', 3, 'application/epub+zip'])
})

it('says so when the sheet does not come, and nothing when it is put away', async () => {
  app.isPhone = true
  share.mockRejectedValueOnce(new DOMException('', 'AbortError'))
  downloadTabTextFileOrch('weight.csv', 'day,kg\n')
  await settled()
  expect(app.told).toEqual([])
  share.mockRejectedValueOnce(new DOMException('', 'NotAllowedError'))
  downloadTabTextFileOrch('weight.csv', 'day,kg\n')
  await settled()
  expect(app.told).toEqual(['weight.csv could not be handed over.'])
})

it('is a download everywhere else', () => {
  app.isPhone = false
  downloadTabTextFileOrch('weight.csv', 'day,kg\n', 'text/csv')
  expect(clicked).toEqual(['weight.csv'])
  expect(share).not.toHaveBeenCalled()
})

it('marks a CSV with accents as UTF-8, so that Excel shows them, and no other file', () => {
  app.isPhone = true
  downloadTabTextFileOrch('weight.csv', 'day,note\n2026-12-03,Café\n', 'text/csv')
  downloadTabTextFileOrch('note.txt', 'Café', 'text/plain')
  const [csv, txt] = share.mock.calls.map(([{ files }]) => files[0].size)
  // é is two bytes, the mark three.
  expect([csv, txt]).toEqual(['day,note\n2026-12-03,Café\n'.length + 1 + 3, 5])
})
