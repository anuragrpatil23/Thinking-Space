import * as http from 'node:http'
import type * as https from 'node:https'
import type { AddressInfo } from 'node:net'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { gzipSync } from 'node:zlib'
import { netFetchBytesBlock, netFetchTextBlock } from '../electron/src/lego_blocks/netFetchBytesBlock'

const fsMock = vi.hoisted(() => ({ electron: true }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', async original => ({ ...await original<object>(), isElectron: () => fsMock.electron }))
import { fetchTabWebBytesOrch } from '@/services/orchestrators/tabServicesOrch'
import { readTabZipOrch } from '@/services/orchestrators/tabDocumentsOrch'

// Every byte value, so a round trip through text would show.
const FILE = Buffer.from(Array.from({ length: 1024 }, (_, i) => i % 256))
let base = ''
let accept: string | undefined
const server = http.createServer((req, res) => {
  accept = req.headers.accept
  if (req.url === '/file.zip') { res.writeHead(200, { 'content-type': 'application/zip' }); res.end(FILE) }
  else if (req.url === '/moved') { res.writeHead(302, { location: '/file.zip' }); res.end() }
  else if (req.url === '/inside') { res.writeHead(302, { location: 'http://private.test/' }); res.end() }
  else if (req.url === '/loop') { res.writeHead(302, { location: '/loop' }); res.end() }
  else if (req.url === '/unsized') { res.write(FILE); res.write(FILE); res.end() }
  else if (req.url === '/feed') { res.writeHead(200, { 'content-encoding': 'gzip' }); res.end(gzipSync('<rss>नोट</rss>')) }
  else if (req.url === '/bomb') { res.writeHead(200, { 'content-encoding': 'gzip' }); res.end(gzipSync(Buffer.alloc(200_000))) }
  else if (req.url === '/mislabeled') { res.writeHead(200, { 'content-encoding': 'gzip' }); res.end('plain') }
  else if (req.url === '/cut') { res.writeHead(200, { 'content-length': '5000' }); res.write(FILE); setTimeout(() => res.destroy(), 20) }
  else { res.writeHead(404); res.end('no such file') }
})
beforeAll(async () => { await new Promise<void>(done => server.listen(0, '127.0.0.1', done)); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}` })
afterAll(() => { server.closeAllConnections(); server.close() })

const guard = vi.fn((url: string) => { if (url.includes('private.test')) throw new Error('Refusing to fetch'); return url.trim() })
const get = (path: string, maxBytes?: number) => netFetchBytesBlock(base + path, undefined, { assertPublicFetchUrl: guard, request: http.request as unknown as typeof https.request, maxBytes })

describe('net:fetchBytes', () => {
  it('gives the bytes unchanged, with the status and type, asking for any kind of file', async () => {
    const answer = await get('/file.zip')
    expect(answer).toMatchObject({ status: 200, contentType: 'application/zip' })
    expect(Buffer.from(answer.bytesBase64, 'base64').equals(FILE)).toBe(true)
    expect(accept).toBe('*/*')
    expect(await get('/none')).toMatchObject({ status: 404, contentType: null })
  })

  it('checks the address, and every address it is sent on to', async () => {
    guard.mockClear()
    expect((await get('/moved')).status).toBe(200)
    expect(guard.mock.calls.map(([url]) => url)).toEqual([`${base}/moved`, `${base}/file.zip`])
    await expect(get('/inside')).rejects.toThrow('Refusing to fetch')
    await expect(get('/loop')).rejects.toThrow('too many times')
    for (const url of ['file:///etc/hosts', 'ftp://a.test/x', '', null]) await expect(netFetchBytesBlock(url, undefined, { assertPublicFetchUrl: guard })).rejects.toThrow('http/https')
  })

  it('stops a file over the limit, sized or not, and never gives part of one as whole', async () => {
    await expect(get('/file.zip', 1000)).rejects.toThrow('This download is over')
    await expect(get('/unsized', 1500)).rejects.toThrow('This download is over')
    await expect(get('/cut')).rejects.toThrow()
  })
})

describe('net:fetchText', () => {
  const text = (path: string, maxBytes?: number) => netFetchTextBlock(base + path, undefined, { assertPublicFetchUrl: guard, request: http.request as unknown as typeof https.request, maxBytes })

  it('gives a page as text, unpacked, under the same rules', async () => {
    expect(await text('/feed')).toEqual({ status: 200, body: '<rss>नोट</rss>' })
    expect(await text('/mislabeled')).toEqual({ status: 200, body: 'plain' })
    await expect(text('/inside')).rejects.toThrow('Refusing to fetch')
    await expect(text('/loop')).rejects.toThrow('too many times')
    await expect(text('/unsized', 1500)).rejects.toThrow('This download is over')
    await expect(text('/bomb', 100_000)).rejects.toThrow('too large')
  })
})

describe('a tab\'s download', () => {
  afterEach(() => { vi.unstubAllGlobals(); fsMock.electron = true })

  it('comes from the desktop app as bytes, status carried, and opens in the zip reader', async () => {
    const tabDocumentRead = vi.fn(async (_input: object) => ({ members: [{ name: 'prices.csv', bytes: new Uint8Array([1]) }] }))
    const fetchBytes = vi.fn(async (_url: string) => ({ status: 200, bytesBase64: FILE.toString('base64'), contentType: 'application/zip' }))
    vi.stubGlobal('window', { electronAPI: { fetchBytes, tabDocumentRead } })
    const file = await fetchTabWebBytesOrch('https://exchange.example/day.zip')
    expect(file).toEqual({ status: 200, ok: true, contentType: 'application/zip', bytes: new Uint8Array(FILE) })
    expect((await readTabZipOrch('prices', { bytes: file.bytes })).map(member => member.name)).toEqual(['prices.csv'])
    expect(tabDocumentRead).toHaveBeenCalledWith(expect.objectContaining({ tab: 'prices', kind: 'zip', bytes: file.bytes }))
    fetchBytes.mockResolvedValueOnce({ status: 404, bytesBase64: '', contentType: null as never })
    expect(await fetchTabWebBytesOrch('https://exchange.example/no.zip')).toMatchObject({ status: 404, ok: false })
  })

  it('uses the browser\'s fetch on the web, and refuses what is not a web address', async () => {
    fsMock.electron = false
    vi.stubGlobal('fetch', async () => new Response(FILE, { headers: { 'content-type': 'application/zip' } }))
    expect(await fetchTabWebBytesOrch('https://exchange.example/day.zip')).toEqual({ status: 200, ok: true, contentType: 'application/zip', bytes: new Uint8Array(FILE) })
    await expect(fetchTabWebBytesOrch('file:///etc/hosts')).rejects.toThrow('https://')
  })
})
