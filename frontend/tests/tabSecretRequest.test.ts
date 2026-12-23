import { EventEmitter } from 'node:events'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// The other half of what tests/tabSecretStoreBlock.test.ts holds: what happens to a key once a
// site answers. The site, the key and the store are made up.
const net = vi.hoisted(() => ({ asked: [] as string[], fail: '' }))
const KEY = 'made-up-key-1234'
const electron = vi.hoisted(() => () => ({ app: { getPath: () => '/made-up' }, safeStorage: { isEncryptionAvailable: () => true, decryptString: (bytes: Buffer) => bytes.toString('utf-8') } }))
// Main's own copy of Electron, by both names it is found under.
vi.mock('electron', electron)
vi.mock('../electron/node_modules/electron/index.js', electron)
vi.mock('fs/promises', () => ({
  readFile: async () => JSON.stringify({ version: 1, ciphertextBase64: Buffer.from(JSON.stringify({ secrets: { 'weather/key': { value: 'made-up-key-1234', host: 'api.example.com' } } })).toString('base64') }),
}))
vi.mock('https', () => ({
  request: (url: URL, _options: unknown, answer: (res: EventEmitter & { statusCode: number }) => void) => {
    net.asked.push(url.toString())
    const request = Object.assign(new EventEmitter(), { setTimeout: () => undefined, write: () => undefined, destroy: () => undefined, end: () => {
      if (net.fail) { request.emit('error', new Error(net.fail)); return }
      const res = Object.assign(new EventEmitter(), { statusCode: 302, headers: { location: 'https://elsewhere.example/' } })
      answer(res)
      res.emit('end')
    } })
    return request
  },
}))

import { requestWithTabSecretBlock } from '../electron/src/lego_blocks/tabSecretStoreBlock'

const ask = () => requestWithTabSecretBlock({ tab: 'weather', name: 'key', url: 'https://api.example.com/v1?key={{secret}}' }, url => url)

beforeEach(() => { net.asked = []; net.fail = '' })

describe('a key once it is sent', () => {
  it('is not carried to where a redirect points', async () => {
    expect((await ask()).status).toBe(302)
    expect(net.asked).toEqual([`https://api.example.com/v1?key=${KEY}`])
  })
  it('is taken out of an error that quotes the address', async () => {
    net.fail = `connect failed for https://api.example.com/v1?key=${KEY}`
    await expect(ask()).rejects.toThrow('connect failed for https://api.example.com/v1?key=…')
  })
})
