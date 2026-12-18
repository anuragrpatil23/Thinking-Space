// @vitest-environment jsdom
// A drawing in the app asking for a model's weights (approved by Anurag 2026-12-18): every way it must be refused.
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'fs/promises'
import os from 'os'
import path from 'path'
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { readLinkedWeightsBlock } from '../electron/src/lego_blocks/linkedFoldersBlock'
import { drawingPageRunnablesBlock, drawingPageRunTextBlock, drawingWeightsDecisionBlock, drawingWeightsRequestsBlock, drawingWeightsSliceScriptBlock, parseDrawingWeightsGrantBlock } from '../src/services/lego_blocks/units/drawingWeightsAskBlock'

const rows = vi.hoisted(() => ({ list: [] as { id: string; path: string; kind: 'code' | 'papers'; available: boolean }[] }))
vi.mock('@/services/orchestrators/linkedFoldersOrch', () => ({ listLinkedFoldersOrch: async () => rows.list }))
const { useDrawingWeightsBlock } = await import('../src/components/lego_blocks/hooks/integrations/useDrawingWeightsBlock')

const PAGE_URL = 'ltm-app://page-ab/x.html'
const files: Record<string, string> = { 'Science/kit.js': 'kit one' }
const readOf = (f: Record<string, string>) => async (p: string) => { if (!(p in f)) throw new Error('none'); return f[p] }
const readFiles = readOf(files)
const PAGE = `<script src="./kit.js"></script><script>const net = kit.transformer({ name: 'tiny', weights: 'Learn-AI:runs/tiny.pt' })</script>`
const tinyPt = readFileSync(path.join(__dirname, 'fixtures/transformer/tiny.pt'))

describe('the main process reads a checkpoint, and nothing else', () => {
  let root = ''
  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'weights-'))
    await mkdir(path.join(root, 'runs'))
    await writeFile(path.join(root, 'runs', 'tiny.pt'), tinyPt)
    await writeFile(path.join(root, 'runs', 'notes.json'), '{}')
    await writeFile(path.join(os.tmpdir(), 'outside.pt'), 'x')
    await symlink(path.join(os.tmpdir(), 'outside.pt'), path.join(root, 'runs', 'away.pt'))
  })
  afterEach(async () => { await rm(root, { recursive: true, force: true }) })

  it('reads a .pt inside the folder', async () => { expect((await readLinkedWeightsBlock(root, 'runs/tiny.pt')).length).toBe(tinyPt.length) })
  it('refuses another file type', async () => { await expect(readLinkedWeightsBlock(root, 'runs/notes.json')).rejects.toThrow(/Only a model checkpoint/) })
  it('refuses a path that climbs out, by name or by link', async () => {
    await expect(readLinkedWeightsBlock(root, '../outside.pt')).rejects.toThrow(/not available|not inside/)
    await expect(readLinkedWeightsBlock(root, 'runs/away.pt')).rejects.toThrow(/not inside/)
    await expect(readLinkedWeightsBlock(root, '/etc/hosts.pt')).rejects.toThrow(/not inside/)
  })
})

describe('what the app takes from the page', () => {
  it('only a well-formed name and a checkpoint in a repo', () => {
    expect(drawingWeightsRequestsBlock(PAGE)).toEqual([{ name: 'tiny', repo: 'Learn-AI', path: 'runs/tiny.pt', file: 'tiny.pt' }])
    expect(drawingWeightsRequestsBlock(`kit.transformer({ name: 'x', weights: 'Learn-AI:../../etc/passwd.pt' })`)).toEqual([])
    expect(drawingWeightsRequestsBlock(`kit.transformer({ name: 'x', weights: 'Learn-AI:notes/secret.json' })`)).toEqual([])
    expect(drawingWeightsRequestsBlock(`kit.transformer({ name: '<b>x</b>', weights: 'Learn-AI:a.pt' })`)).toEqual([])
  })
  it('a slice script carries a checked name, whole numbers and base64 only', () => {
    expect(drawingWeightsSliceScriptBlock('tiny', 0, 2, 'QUJD')).toContain('__drawingWeightsIn("tiny", 0, 2, "QUJD")')
    expect(drawingWeightsSliceScriptBlock('tiny', 0, 1, 'QUJD"); alert(1); ("')).toBeNull()
    expect(drawingWeightsSliceScriptBlock('a"b', 0, 1, 'QUJD')).toBeNull()
  })
  it('a yes holds for this page and this file only; anything else asks again', () => {
    const g = { answer: 'yes' as const, size: 10, mtime: 5, page: 'p1' }
    expect(drawingWeightsDecisionBlock(g, 'p1', { size: 10, mtime: 5 })).toBe('yes')
    expect(drawingWeightsDecisionBlock(g, 'p2', { size: 10, mtime: 5 })).toBe('ask')
    expect(drawingWeightsDecisionBlock(g, 'p1', { size: 11, mtime: 5 })).toBe('ask')
    expect(parseDrawingWeightsGrantBlock('{"answer":"sure","size":1,"mtime":1,"page":"p"}')).toBeNull()
  })
})

describe('the app asks, and reads only after a yes', () => {
  const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m } as unknown as Storage & { m: Map<string, string> } }
  const api = () => ({ linkedFoldersCodeStat: vi.fn(async () => ({ size: 10, mtime: 5 })), linkedFoldersCodeReadWeights: vi.fn(async () => new Uint8Array(tinyPt)), linkedFoldersCodeReadData: vi.fn() })
  beforeEach(() => { rows.list = [{ id: 'code~1', path: '/Users/x/Learn-AI', kind: 'code', available: true }] })

  it('a page asks: the person is asked, and nothing is read before the yes', async () => {
    const a = api(), s = store()
    const { result } = renderHook(() => useDrawingWeightsBlock({ html: PAGE, pagePath: 'Science/x.html', address: PAGE_URL, webview: null, enabled: true, api: a, storage: s, readText: readFiles }))
    await waitFor(() => expect(result.current.asks).toHaveLength(1))
    expect(result.current.asks[0]).toMatchObject({ name: 'tiny', file: 'tiny.pt', folder: 'Learn-AI' })
    expect(a.linkedFoldersCodeReadWeights).not.toHaveBeenCalled()
    act(() => result.current.answer(result.current.asks[0], true))
    await waitFor(() => expect(result.current.given).toEqual(['tiny']))
    expect(a.linkedFoldersCodeReadWeights).toHaveBeenCalledWith('code~1', 'runs/tiny.pt')
  })

  it('a no is remembered, and the page is not asked about again', async () => {
    const a = api(), s = store()
    const first = renderHook(() => useDrawingWeightsBlock({ html: PAGE, pagePath: 'Science/x.html', address: PAGE_URL, webview: null, enabled: true, api: a, storage: s, readText: readFiles }))
    await waitFor(() => expect(first.result.current.asks).toHaveLength(1))
    act(() => first.result.current.answer(first.result.current.asks[0], false))
    const again = renderHook(() => useDrawingWeightsBlock({ html: PAGE, pagePath: 'Science/x.html', address: PAGE_URL, webview: null, enabled: true, api: a, storage: s, readText: readFiles }))
    await new Promise((r) => setTimeout(r, 50))
    expect(again.result.current.asks).toEqual([])
    expect(a.linkedFoldersCodeReadWeights).not.toHaveBeenCalled()
  })

  it('a folder that is not linked is never asked about or read', async () => {
    rows.list = []
    const a = api(), s = store()
    const { result } = renderHook(() => useDrawingWeightsBlock({ html: PAGE, pagePath: 'Science/x.html', address: PAGE_URL, webview: null, enabled: true, api: a, storage: s, readText: readFiles }))
    await new Promise((r) => setTimeout(r, 50))
    expect(result.current.asks).toEqual([])
    expect(a.linkedFoldersCodeStat).not.toHaveBeenCalled()
  })

  it('a forged yes from the page counts for nothing: its messages carry no answer, and a yes for another page or file is not this one', async () => {
    const a = api(), s = store()
    // the page posts what it likes; the app's handshake reads a step and names only
    dispatchEvent(new MessageEvent('message', { data: { tag: 'thinking-space-drawing', allow: true, weights: 'tiny' } }))
    s.setItem('drawing-weights:Science/x.html:Learn-AI:runs/tiny.pt', JSON.stringify({ answer: 'yes', size: 10, mtime: 5, page: 'not this page' }))
    const { result } = renderHook(() => useDrawingWeightsBlock({ html: PAGE, pagePath: 'Science/x.html', address: PAGE_URL, webview: null, enabled: true, api: a, storage: s, readText: readFiles }))
    await waitFor(() => expect(result.current.asks).toHaveLength(1))
    expect(a.linkedFoldersCodeReadWeights).not.toHaveBeenCalled()
  })
})

describe('the page is what it can run, and only the approved page is given weights', () => {
  const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } as unknown as Storage }
  const api = () => ({ linkedFoldersCodeStat: vi.fn(async () => ({ size: 10, mtime: 5 })), linkedFoldersCodeReadWeights: vi.fn(async () => new Uint8Array(tinyPt)), linkedFoldersCodeReadData: vi.fn() })
  beforeEach(() => { rows.list = [{ id: 'code~1', path: '/Users/x/Learn-AI', kind: 'code', available: true }] })

  it('names in the page and in its scripts, inside its folder only', async () => {
    expect(drawingPageRunnablesBlock(`<script src="kit.js"></script> import x from './lib/a.mjs'; new Worker("../up.js"); "https://x.org/b.js"`, 'S/p.html', 'S').sort()).toEqual(['S/kit.js', 'S/lib/a.mjs'])
    const text = await drawingPageRunTextBlock('<script src="a.js">', 'S/p.html', readOf({ 'S/a.js': 'import "./b.js"', 'S/b.js': 'B' }))
    expect(text).toContain('S/b.js')
  })

  it('a changed script beside the page asks again', async () => {
    const a = api(), s = store(), f = { ...files }, readF = readOf(f)
    const opts = () => ({ html: PAGE, pagePath: 'Science/x.html', address: PAGE_URL, webview: null, enabled: true, api: a, storage: s, readText: readF })
    const first = renderHook(() => useDrawingWeightsBlock(opts()))
    await waitFor(() => expect(first.result.current.asks).toHaveLength(1))
    act(() => first.result.current.answer(first.result.current.asks[0], true))
    await waitFor(() => expect(first.result.current.given).toEqual(['tiny']))
    first.unmount()
    f['Science/kit.js'] = 'kit two'
    const again = renderHook(() => useDrawingWeightsBlock(opts()))
    await waitFor(() => expect(again.result.current.asks).toHaveLength(1))
  })

  it('weights go only while the webview shows the approved page', async () => {
    const a = api(), s = store()
    let url = PAGE_URL + '#step=1'
    const run = vi.fn(async () => true)
    const webview = { executeJavaScript: run, getURL: () => url, addEventListener: vi.fn(), removeEventListener: vi.fn() }
    s.setItem('drawing-weights:Science/x.html:Learn-AI:runs/tiny.pt', JSON.stringify({ answer: 'yes', size: 10, mtime: 5, page: '' }))
    const { result } = renderHook(() => useDrawingWeightsBlock({ html: PAGE, pagePath: 'Science/x.html', address: PAGE_URL, webview, enabled: true, api: a, storage: s, readText: readFiles }))
    await waitFor(() => expect(result.current.asks).toHaveLength(1))
    act(() => result.current.answer(result.current.asks[0], true))
    await waitFor(() => expect(run).toHaveBeenCalled())
    const given = run.mock.calls.length
    url = 'ltm-app://page-ab/other.html'      // the page went somewhere else in its folder
    const ready = webview.addEventListener.mock.calls.filter(([e]) => e === 'dom-ready').map(([, f]) => f as () => void)
    ready.forEach((f) => f())
    await new Promise((r) => setTimeout(r, 30))
    expect(run.mock.calls.length).toBe(given)
  })
})
