import { describe, expect, it, vi } from 'vitest'
import { untilBlock } from './helpers/untilBlock'

vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({ isElectron: () => false, isCapacitorNative: () => false }))

/** The app's own code once more, as another browser tab has it. */
async function tab() {
  vi.resetModules()
  const { tellOtherTabsSavedBlock } = await import('@/services/lego_blocks/units/savedInOtherTabBlock')
  const { subscribeExternalVaultChangesBlock } = await import('@/services/lego_blocks/integrations/vaultExternalChangeBlock')
  const heard: unknown[] = []
  const stop = subscribeExternalVaultChangesBlock(change => { heard.push(change) })
  return { save: tellOtherTabsSavedBlock, heard, stop }
}
const saved = (path: string) => ({ kind: 'change', path, relPath: path })

describe('two browser tabs', () => {
  it('hear what the other saved, never themselves, and nothing once they stopped listening', async () => {
    const one = await tab()
    const two = await tab()
    one.save('notes/a.md')
    await untilBlock(() => expect(two.heard).toEqual([saved('notes/a.md')]))
    two.stop()
    one.save('notes/b.md')
    two.save('notes/c.md')
    await untilBlock(() => expect(one.heard).toEqual([saved('notes/c.md')]))
    expect(two.heard).toEqual([saved('notes/a.md')])
    one.stop()
  })
})
