// A drawing in the desktop app that names a model's weights (kit.transformer):
// find the checkpoint among the linked code folders, ask the person in the
// app's own bar, remember the answer per drawing and file, and only after a yes
// read it, turn it into float tensors, and hand those to the page. Approved by
// Anurag 2026-12-18; the rules are in docs/contracts/SECURITY.md. Nothing the
// page sends takes part: the request is read from the page's file, the answer
// is the person's click, and the grant is kept where the page cannot reach.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { codeRepoTargetBlock } from '@/services/lego_blocks/units/codeRepoRefBlock'
import {
  drawingPageRunTextBlock, drawingWeightsDecisionBlock, drawingWeightsGrantKeyBlock, drawingWeightsRequestsBlock, drawingWeightsSliceScriptBlock, parseDrawingWeightsGrantBlock,
  type DrawingWeightsRequestBlock,
} from '@/services/lego_blocks/units/drawingWeightsAskBlock'
import { readSafetensorsBlock, readTorchCheckpointBlock, type TorchTensorBlock } from '@/services/lego_blocks/units/torchCheckpointBlock'
import { packDrawingWeightsBlock } from '@/services/lego_blocks/units/drawingWeightsBlock'
import type { TransformerConfigBlock } from '@/services/lego_blocks/units/transformerRunBlock'
import { listLinkedFoldersOrch } from '@/services/orchestrators/linkedFoldersOrch'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'

export interface DrawingWeightsAskItemBlock extends DrawingWeightsRequestBlock { folder: string }

interface Api {
  linkedFoldersCodeStat?: (id: string, rel: string) => Promise<{ size: number; mtime: number }>
  linkedFoldersCodeReadWeights?: (id: string, rel: string) => Promise<Uint8Array>
  linkedFoldersCodeReadData?: (id: string, rel: string) => Promise<string>
}
interface Webview { executeJavaScript?: (code: string) => Promise<unknown>; getURL?: () => string; addEventListener: (e: string, f: () => void) => void; removeEventListener: (e: string, f: () => void) => void }

const SLICE = 3 * 1024 * 1024
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
const sha256 = async (b: Uint8Array) => hex(await crypto.subtle.digest('SHA-256', b as BufferSource))
const toBase64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s) }

/** The checkpoint read as data and packed as float tensors; nothing else of the file goes on. */
async function tensorsOf(api: Api, folderId: string, r: DrawingWeightsRequestBlock, bytes: Uint8Array): Promise<{ config: TransformerConfigBlock; model: Record<string, TorchTensorBlock> }> {
  if (/\.safetensors$/i.test(r.path)) {
    const dir = r.path.includes('/') ? r.path.slice(0, r.path.lastIndexOf('/') + 1) : ''
    const config = JSON.parse(await api.linkedFoldersCodeReadData!(folderId, `${dir}config.json`)) as TransformerConfigBlock
    return { config, model: readSafetensorsBlock(bytes) }
  }
  const ck = readTorchCheckpointBlock(bytes) as { model?: Record<string, TorchTensorBlock>; config?: TransformerConfigBlock }
  if (!ck?.model || !ck.config) throw new Error(`${r.file} holds no "model" and "config".`)
  return { config: ck.config, model: ck.model }
}

/** The page's own files, read from the vault: what it could run is hashed with it. */
const readVaultRunnable = async (path: string): Promise<string> => /\.wasm$/i.test(path) ? sha256(await getVaultFS().readBytes(path)) : getVaultFS().read(path)
const withoutHash = (url: string) => url.split('#')[0]

/** `address` is the webview's approved page, without its #: weights go only while the webview shows it. */
export function useDrawingWeightsBlock(o: { html: string; pagePath: string | undefined; address: string | null; webview: Webview | null; enabled: boolean; api?: Api; storage?: Storage; readText?: (path: string) => Promise<string> }) {
  const readText = o.readText ?? readVaultRunnable
  const api = o.api ?? (typeof window !== 'undefined' ? (window as unknown as { electronAPI?: Api }).electronAPI : undefined)
  const storage = o.storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined)
  const requests = useMemo(() => (o.enabled && o.pagePath ? drawingWeightsRequestsBlock(o.html) : []), [o.enabled, o.pagePath, o.html])
  const [asks, setAsks] = useState<DrawingWeightsAskItemBlock[]>([])
  const [ready, setReady] = useState<{ name: string; bytes: Uint8Array }[]>([])
  const [problem, setProblem] = useState('')
  const [found, setFound] = useState<{ r: DrawingWeightsRequestBlock; folderId: string; folder: string; stat: { size: number; mtime: number }; page: string }[]>([])

  // which requests point at a linked code folder, and what is remembered for each: no reading of the file yet
  useEffect(() => {
    let live = true
    setAsks([]); setReady([]); setFound([])
    if (!requests.length || !api?.linkedFoldersCodeStat || !api.linkedFoldersCodeReadWeights || !storage) return
    void (async () => {
      // the page is its HTML and every file of its folder it names to run: a changed script asks again too
      const page = await sha256(new TextEncoder().encode(await drawingPageRunTextBlock(o.html, o.pagePath!, readText)))
      const rows = (await listLinkedFoldersOrch().catch(() => null)) ?? []
      const all: typeof found = []
      for (const r of requests) {
        const target = codeRepoTargetBlock(r.repo, rows)
        if (target.status !== 'linked') continue                  // a folder that is not linked is never asked about
        const stat = await api.linkedFoldersCodeStat!(target.folder.id, r.path).catch(() => null)
        if (!stat) continue
        all.push({ r, folderId: target.folder.id, folder: target.folder.path.replace(/\/+$/, '').split('/').pop() ?? r.repo, stat, page })
      }
      if (!live) return
      setFound(all)
      setAsks(all.filter((f) => drawingWeightsDecisionBlock(parseDrawingWeightsGrantBlock(storage.getItem(drawingWeightsGrantKeyBlock(o.pagePath!, f.r))), page, f.stat) === 'ask').map((f) => ({ ...f.r, folder: f.folder })))
    })()
    return () => { live = false }
  }, [requests, api, storage, o.html, o.pagePath, readText])

  // read only what is allowed now: a yes for this page and this file
  useEffect(() => {
    let live = true
    void (async () => {
      const out: { name: string; bytes: Uint8Array }[] = []
      for (const f of found) {
        const key = drawingWeightsGrantKeyBlock(o.pagePath!, f.r), grant = parseDrawingWeightsGrantBlock(storage!.getItem(key))
        if (drawingWeightsDecisionBlock(grant, f.page, f.stat) !== 'yes') continue
        try {
          const raw = await api!.linkedFoldersCodeReadWeights!(f.folderId, f.r.path)
          const hash = await sha256(raw)
          if (grant!.sha256 && grant!.sha256 !== hash) { storage!.removeItem(key); setAsks((a) => [...a, { ...f.r, folder: f.folder }]); continue }   // the file changed: ask again
          const { config, model } = await tensorsOf(api!, f.folderId, f.r, raw)
          out.push({ name: f.r.name, bytes: packDrawingWeightsBlock(config, { model: f.r.name, source: `${f.r.repo}:${f.r.path}`, sha256: hash }, model) })
          storage!.setItem(key, JSON.stringify({ ...grant, sha256: hash }))
        } catch (e) { setProblem(`${f.r.file}: ${(e as Error).message}`) }
      }
      if (live) setReady(out)
    })()
    return () => { live = false }
  }, [found, asks, api, storage, o.pagePath])

  // hand the page its weights, in slices, each time it loads
  useEffect(() => {
    const w = o.webview, address = o.address
    if (!w?.executeJavaScript || !w.getURL || !address || !ready.length) return
    // only while the webview still shows the approved page: a page it navigated to gets nothing
    const showing = () => { try { return withoutHash(w.getURL!()) === withoutHash(address) } catch { return false } }
    const give = () => { void (async () => {
      for (const { name, bytes } of ready) {
        const count = Math.ceil(bytes.length / SLICE)
        for (let i = 0; i < count; i++) {
          if (!showing()) return
          const script = drawingWeightsSliceScriptBlock(name, i, count, toBase64(bytes.subarray(i * SLICE, (i + 1) * SLICE)))
          if (script) { try { await w.executeJavaScript!(script) } catch { return /* not loaded yet, or gone: the next dom-ready gives again */ } }
        }
      }
    })() }
    give()
    w.addEventListener('dom-ready', give)
    return () => w.removeEventListener('dom-ready', give)
  }, [o.webview, o.address, ready])

  const answer = useCallback((r: DrawingWeightsRequestBlock, yes: boolean) => {
    const f = found.find((x) => x.r.name === r.name)
    if (!f || !storage) return
    storage.setItem(drawingWeightsGrantKeyBlock(o.pagePath!, r), JSON.stringify({ answer: yes ? 'yes' : 'no', size: f.stat.size, mtime: f.stat.mtime, page: f.page }))
    setAsks((a) => a.filter((x) => x.name !== r.name))
  }, [found, storage, o.pagePath])

  return { asks, answer, problem, given: ready.map((r) => r.name) }
}
