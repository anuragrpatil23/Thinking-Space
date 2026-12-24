// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'

const haptic = vi.fn(async () => undefined)
vi.mock('@capacitor/core', async (original) => ({ ...await original<object>(), Capacitor: { isNativePlatform: () => true }, registerPlugin: () => ({ haptic }) }))
const { startTickHapticsBlock, hapticBlock } = await import('@/services/lego_blocks/units/hapticBlock')
afterEach(() => { haptic.mockClear() })

it('answers a finger only: a click the page makes itself is not felt', () => {
  startTickHapticsBlock()
  document.body.innerHTML = '<input type="checkbox">'
  document.querySelector('input')!.click()
  expect(haptic).not.toHaveBeenCalled()
  hapticBlock('delete')
  expect(haptic).toHaveBeenCalledWith({ kind: 'delete' })
})
