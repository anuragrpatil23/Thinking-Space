import { describe, expect, it } from 'vitest'
import { explorerFolderLabelBlock, explorerFolderLabelsVersionBlock, registerExplorerFolderLabelProviderBlock } from '@/services/lego_blocks/units/explorerFolderLabelBlock'

describe('explorer folder labels', () => {
  it('shows a provider label, updates on change, and survives a broken provider', () => {
    expect(explorerFolderLabelBlock('garden/bed-1')).toBeNull()
    let notify: () => void = () => {}
    const stopBroken = registerExplorerFolderLabelProviderBlock({ id: 'broken', label: () => { throw new Error('no') } })
    const stop = registerExplorerFolderLabelProviderBlock({
      id: 'test',
      label: path => (path === 'garden/bed-1' ? 'Tomatoes' : null),
      subscribe: (onChange) => { notify = onChange; return () => {} },
    })
    expect([explorerFolderLabelBlock('garden/bed-1'), explorerFolderLabelBlock('garden')]).toEqual(['Tomatoes', null])
    const before = explorerFolderLabelsVersionBlock()
    notify()
    expect(explorerFolderLabelsVersionBlock()).toBe(before + 1)
    stop()
    stopBroken()
    expect(explorerFolderLabelBlock('garden/bed-1')).toBeNull()
  })
})
