// @vitest-environment jsdom
// The app mutes the console's warnings unless asked. What a kit piece says to whoever builds with it was muted too.
import { expect, it, vi } from 'vitest'
import { installConsoleNoiseFilterBlock } from '@/services/lego_blocks/units/consoleNoiseFilterBlock'

it('mutes a warning, and lets through what the kit says to the builder', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  installConsoleNoiseFilterBlock()
  console.warn('a library has a word')
  expect(warn).not.toHaveBeenCalled()
  console.warn('[kit] drawn plain')
  expect(warn).toHaveBeenCalledWith('[kit] drawn plain')
})
