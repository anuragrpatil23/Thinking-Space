import { afterEach, expect, it, vi } from 'vitest'
import { isWeakMachineBlock, machineSeenBlock } from '@/services/lego_blocks/units/weakMachineBlock'

// One place says whether to go easy on this machine. It once took an 8 GB Air and a cheap laptop for strong.

afterEach(() => vi.unstubAllGlobals())
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36'
const weak = (navigator: object) => { vi.stubGlobal('navigator', { maxTouchPoints: 0, ...navigator }); return isWeakMachineBlock(machineSeenBlock()) }

it.each([
  ['a MacBook Air with 8 GB', { userAgent: MAC, hardwareConcurrency: 8, deviceMemory: 8 }, true],
  ['a MacBook Air with 16 GB', { userAgent: MAC, hardwareConcurrency: 8, deviceMemory: 16 }, false],
  ['a big Mac', { userAgent: MAC, hardwareConcurrency: 18, deviceMemory: 32 }, false],
  ['an old Intel Mac with two cores', { userAgent: MAC, hardwareConcurrency: 4, deviceMemory: 16 }, true],
  ['a cheap Windows laptop, 4 cores and 8 threads', { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', hardwareConcurrency: 8, deviceMemory: 16 }, true],
  ['a good Windows computer', { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', hardwareConcurrency: 16, deviceMemory: 32 }, false],
  ['an iPhone', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', hardwareConcurrency: 6, maxTouchPoints: 5 }, false],
  ['an iPad, which says it is a Mac', { userAgent: MAC, hardwareConcurrency: 8, maxTouchPoints: 5 }, false],
  ['an Android phone with 8 GB', { userAgent: 'Mozilla/5.0 (Linux; Android 15)', hardwareConcurrency: 8, deviceMemory: 8, maxTouchPoints: 5 }, false],
  ['a machine that says nothing', { userAgent: '' }, false],
])('%s', (_name, navigator, expected) => { expect(weak(navigator)).toBe(expected) })
