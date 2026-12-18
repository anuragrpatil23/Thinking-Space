// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addDebugLogListenerBlock, installConsoleInterceptBlock, popsUpBlock, tellFailureBlock, type DebugLogEntryBlock } from '@/services/lego_blocks/units/debugLogBlock'

describe('what is shown over the page', () => {
  const seen: DebugLogEntryBlock[] = []
  let stop = () => {}
  beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {}); installConsoleInterceptBlock(); stop = addDebugLogListenerBlock(entry => seen.push(entry)) })
  afterEach(() => { stop(); seen.length = 0 })

  it('keeps a warning for the debug panel, and shows an error', () => {
    console.warn('a detail for a developer')
    console.error('it broke')
    expect(seen.map(entry => [entry.level, popsUpBlock(entry)])).toEqual([['warn', false], ['error', true]])
  })

  it('tells a lost save in plain words, with the error kept beside them', () => {
    tellFailureBlock('Your last ink strokes are not saved yet.', new Error('EACCES: permission denied'), 'Notebook')
    expect(popsUpBlock(seen[0])).toBe(true)
    expect(seen[0].message).toBe('Your last ink strokes are not saved yet.')
    expect(seen[0].details).toContain('EACCES')
  })
})
