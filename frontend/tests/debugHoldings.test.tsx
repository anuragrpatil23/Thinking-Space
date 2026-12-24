// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { DebugDiskBlock, DebugRunningBlock } from '@/components/lego_blocks/units/DebugHoldingsBlock'
import { debugFolderNameBlock, debugLargestItemsBlock } from '@/services/lego_blocks/units/debugWordsBlock'

vi.mock('electron', () => ({ app: { getPath: () => '/tmp', getAppPath: () => '/tmp' } }))
const { parseFootprintBlock, parseStartedBlock } = await import('../electron/src/lego_blocks/processMemoryBlock')
const { groupDiskUseBlock, parseDiskUseBlock } = await import('../electron/src/lego_blocks/appDiskUseBlock')

const MB = 1024 ** 2

it('reads what macOS counts for each part, with its own peak, and not the sum as a part', () => {
  const found = parseFootprintBlock(`======
App Helper (Renderer) [26495]: 64-bit    Footprint: 211 MB (16384 bytes per page)
======
Auxiliary data:
    phys_footprint: 211 MB
    phys_footprint_peak: 777 MB

======
App Helper [26421]: 64-bit    Footprint: 8897 KB (16384 bytes per page)
======
    phys_footprint_peak: 9409 KB
======
Shared Cache C284A291
======
    phys_footprint_peak: 1 GB
======
Summary Footprint: 220 MB
======`)
  expect([...found]).toEqual([[26495, { bytes: 211 * MB, peakBytes: 777 * MB }], [26421, { bytes: 8897 * 1024, peakBytes: 9409 * 1024 }]])
  expect(parseFootprintBlock("footprint: Unable to find pid for process matching '9'").size).toBe(0)
})

it('lists what the app started and what that started, by name only', () => {
  const rows = ['  1     0  900  0.0 /sbin/launchd', ' 10     1 5000  1.0 /Applications/An App.app/Contents/MacOS/An App', ' 11    10 4000  2.5 /Applications/An App.app/Helper', ' 12    10 2048  0.1 /opt/homebrew/bin/node', ' 13    12 1024  0.0 git', ' 14    10  500  9.0 /bin/ps', ' 15     1 7000  0.0 /usr/bin/other'].join('\n')
  expect(parseStartedBlock(rows, 10, new Set([10, 11]))).toEqual([{ pid: 12, name: 'node', bytes: 2 * MB, cpuPercent: 0.1 }, { pid: 13, name: 'git', bytes: MB, cpuPercent: 0 }])
})

it('counts the disk by what it is for, the largest first', () => {
  const sizes = parseDiskUseBlock('2048\t/data/Partitions/ws-a b\n10\t/data/Cache\ndu: no')
  expect(sizes.get('/data/Partitions/ws-a b')).toBe(2 * MB)
  const groups = groupDiskUseBlock([{ group: 'app', name: 'Cache', bytes: 10 }, { group: 'web', name: 'one', bytes: 5 }, { group: 'web', name: 'two', bytes: 90 }, { group: 'logs', name: 'none', bytes: 0 }])
  expect(groups.map(({ id, bytes, items }) => [id, bytes, items.map(({ name }) => name)])).toEqual([['web', 95, ['two', 'one']], ['app', 10, ['Cache']]])
})

it('calls a site by its name in the list, and says when it is no longer there', () => {
  const sites = new Map([['persist:ws-1', 'Tide tables']])
  expect([debugFolderNameBlock('ws-1', sites), debugFolderNameBlock('ws-2', sites), debugFolderNameBlock('profile-x', sites), debugFolderNameBlock('new-thing', sites)])
    .toEqual(['Tide tables', 'Sites no longer in your list', 'Other profiles', 'new-thing'])
  const { shown, others, othersBytes } = debugLargestItemsBlock([{ name: 'ws-2', bytes: 3 }, { name: 'ws-3', bytes: 4 }, { name: 'ws-1', bytes: 5 }, { name: 'z', bytes: 1 }], sites, 2)
  expect(shown).toEqual([{ name: 'Sites no longer in your list', bytes: 7 }, { name: 'Tide tables', bytes: 5 }])
  expect([others, othersBytes]).toEqual([1, 1])
})

it('says "about" where the count is only an estimate, and waits in words for the disk', () => {
  const part = { pid: 7, kind: 'graphics', name: null, memoryBytes: 681 * MB, peakBytes: 900 * MB, cpuPercent: 0.14, threads: 3 } as const
  const { container, rerender } = render(<DebugRunningBlock parts={[part]} memoryBytes={681 * MB} isMemoryExact />)
  expect(container.textContent).toMatch(/Running now681 MB.*Graphicsdraws the window · process 7681 MBmost 900 MB · 0\.1% CPU/)
  rerender(<DebugRunningBlock parts={[part]} memoryBytes={681 * MB} isMemoryExact={false} />)
  expect(container.textContent).toContain('about 681 MB')
  rerender(<DebugDiskBlock disk={null} sites={new Map()} />)
  expect(container.textContent).toContain('Counting.')
})
