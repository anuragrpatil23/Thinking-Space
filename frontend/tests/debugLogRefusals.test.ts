// @vitest-environment jsdom
// Capacitor puts every refusal of the iOS shell in console.error: only a real one is for the debug panel.
import { expect, it, vi } from 'vitest'
import { addDebugLogListenerBlock, installConsoleInterceptBlock } from '@/services/lego_blocks/units/debugLogBlock'

it('a file that is not there yet is no error in the debug log, a folder that cannot be reached is', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  installConsoleInterceptBlock()
  const shown: string[] = []
  addDebugLogListenerBlock(({ message }) => { shown.push(message) })
  console.error({ code: 'NOT_THERE', message: '“drafts” does not exist' })
  console.error({ code: 'NO_FOLDER', message: 'Your folder cannot be reached' })
  expect(shown).toHaveLength(1)
  expect(shown[0]).toContain('cannot be reached')
})
