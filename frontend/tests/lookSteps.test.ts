import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error a script, without types
import { appAddress, assertAppAt, filesAt, routeSteps } from '../scripts/look/steps.mjs'

describe('the pictures\' shared steps', () => {
  it('finds the app on a server from the address people have', () => {
    for (const given of ['http://localhost:5173', 'http://localhost:5173/', 'localhost:5173', 'http://localhost:5173/thinking-space', 'http://localhost:5173/thinking-space/']) {
      expect(appAddress(given), given).toBe('http://localhost:5173/thinking-space')
    }
    // Served from somewhere else on purpose: left as it is.
    expect(appAddress('https://example.com/app/')).toBe('https://example.com/app')
  })

  it('says why when the app is not there', async () => {
    await expect(assertAppAt('http://127.0.0.1:9/thinking-space')).rejects.toThrow('Nothing answers')
  })

  it('takes an address and its steps apart', () => {
    expect(routeSteps('tab/choir@Songs@see:Not yet')).toEqual({ path: 'tab/choir', steps: ['Songs', 'see:Not yet'], name: 'tab_choir_Songs_see_Not_yet' })
    expect(routeSteps('')).toEqual({ path: '', steps: [], name: 'home' })
  })

  it('hands over a file, or every file of a folder, as bytes', () => {
    const folder = mkdtempSync(join(tmpdir(), 'look-steps-'))
    try {
      expect(() => filesAt(folder)).toThrow('no files')
      for (const name of ['b.pdf', 'a.csv', '.hidden']) writeFileSync(join(folder, name), name)
      expect(filesAt(folder).map((file: { name: string; buffer: Buffer }) => [file.name, String(file.buffer)])).toEqual([['a.csv', 'a.csv'], ['b.pdf', 'b.pdf']])
      expect(filesAt(join(folder, 'b.pdf'))).toHaveLength(1)
    } finally {
      rmSync(folder, { recursive: true })
    }
  })
})
