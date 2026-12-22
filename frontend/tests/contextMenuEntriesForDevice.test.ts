import { describe, expect, it } from 'vitest'
import { entriesForThisDeviceBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'

const noop = () => {}
const entries: ContextMenuEntryBlock[] = [
  { key: 'finder', label: 'Open in Finder', disabled: true, onClick: noop },
  { key: 'sep-1', kind: 'separator' },
  { key: 'tab', label: 'Open in New Tab', onClick: noop },
  { key: 'sep-2', kind: 'separator' },
  { key: 'abs', label: 'Copy Absolute Path', disabled: true, onClick: noop },
  { key: 'sep-3', kind: 'separator' },
  { key: 'rel', label: 'Copy Relative Path', onClick: noop },
  { key: 'sep-4', kind: 'separator' },
]

describe('entriesForThisDeviceBlock', () => {
  it('keeps every entry off the phone', () => {
    expect(entriesForThisDeviceBlock(entries, false)).toBe(entries)
  })

  it('leaves out what the phone cannot do, and the separators it strands', () => {
    expect(entriesForThisDeviceBlock(entries, true).map((entry) => entry.key)).toEqual(['tab', 'sep-2', 'rel'])
  })
})
