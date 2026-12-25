import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error a script, without types
import { appAddress, assertAppAt, filesAt, findPressed, routeSteps, takeStep } from '../scripts/look/steps.mjs'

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

  it('presses what is in the last thing opened, then what is behind it', async () => {
    // Stands in for a browser's page: each place knows the names of its buttons.
    const place = (name: string, buttons: string[]) => {
      const found = (is: boolean) => ({ count: async () => (is ? 1 : 0), first: () => name, getByText: () => found(false), or: () => found(false) })
      return {
        getByRole: (_: string, { name: said }: { name: string }) => found(buttons.includes(said)),
        getByLabel: () => found(false), getByPlaceholder: () => found(false), getByText: () => found(false), locator: () => found(false),
      }
    }
    const open = [place('panel', ['Add flat', 'Cancel']), place('dialog', ['Cancel'])]
    const page = { ...place('page', ['Add flat', 'Compare']), locator: (which: string) => (which.includes('dialog') ? { all: async () => [...open] } : { getByText: () => ({ count: async () => 0 }) }) }
    expect(await findPressed(page, 'Cancel')).toBe('dialog')
    expect(await findPressed(page, 'Add flat')).toBe('panel')
    expect(await findPressed(page, 'Compare')).toBe('page')
  })

  it('says which words nothing on the page has, and keeps any other error of a press', async () => {
    const page = (there: number) => {
      const found = { count: async () => there, first: () => found, or: () => found, getByText: () => found, all: async () => [], click: async () => { throw new Error('Timeout 8000ms exceeded') } }
      return { getByRole: () => found, getByLabel: () => found, getByPlaceholder: () => found, getByText: () => found, locator: () => found }
    }
    await expect(takeStep(page(0), 'Move the pipes')).rejects.toThrow('nothing says "Move the pipes"')
    await expect(takeStep(page(1), 'Move the pipes')).rejects.toThrow('Timeout')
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
