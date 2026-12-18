// A drawing in the desktop app asking for a model's weights (approved by
// Anurag 2026-12-18; SECURITY.md, "A drawing may be given a model's weights").
// The page only names a model, in its own source:
//   kit.transformer({ name: 'maths-30m', weights: 'Learn-AI:math-world/data/runs/maths-30m/final.pt' })
// The app reads that from the page's file, asks the person in its own bar,
// remembers the answer per drawing and file, reads the file only after a yes,
// and gives the page float tensors only. Pure: the decisions, no reading.

import { parseCodeRepoRefBlock } from './codeRepoRefBlock'

export interface DrawingWeightsRequestBlock {
  /** The name the page gives the model (shown as text). */
  name: string
  repo: string
  /** The checkpoint's path inside the repo. */
  path: string
  /** Its file name, for the ask. */
  file: string
}

const NAME = /^[\w.-]{1,64}$/
const CHECKPOINT = /\.(pt|safetensors)$/i

/** The models a page's file names, as the app reads them: only well-formed names and checkpoint files, at most four. */
export function drawingWeightsRequestsBlock(html: string): DrawingWeightsRequestBlock[] {
  const out: DrawingWeightsRequestBlock[] = []
  for (const m of html.matchAll(/kit\.transformer\(\s*\{([^}]{0,400})\}/g)) {
    const name = /\bname\s*:\s*(['"`])([^'"`]+)\1/.exec(m[1])?.[2] ?? ''
    const ref = parseCodeRepoRefBlock(/\bweights\s*:\s*(['"`])([^'"`]+)\1/.exec(m[1])?.[2] ?? '')
    if (!NAME.test(name) || !ref || !CHECKPOINT.test(ref.path)) continue
    if (out.some((r) => r.name === name)) continue
    out.push({ name, repo: ref.repo, path: ref.path, file: ref.path.slice(ref.path.lastIndexOf('/') + 1) })
    if (out.length === 4) break
  }
  return out
}

/** What is remembered: the answer, and the file and page it was given for. */
export interface DrawingWeightsGrantBlock { answer: 'yes' | 'no'; size: number; mtime: number; sha256?: string; page: string }

export const drawingWeightsGrantKeyBlock = (pagePath: string, r: DrawingWeightsRequestBlock) => `drawing-weights:${pagePath}:${r.repo}:${r.path}`

/**
 * Ask, or not. A yes or a no holds for this page (its text's hash) and this
 * file (its size and time); a changed page or file asks again.
 */
export function drawingWeightsDecisionBlock(grant: DrawingWeightsGrantBlock | null, pageHash: string, stat: { size: number; mtime: number }): 'ask' | 'yes' | 'no' {
  if (!grant || grant.page !== pageHash || grant.size !== stat.size || grant.mtime !== stat.mtime) return 'ask'
  return grant.answer
}

/** A grant read back from storage, or null when it is not one: storage the page could reach is not trusted to hold a yes. */
export function parseDrawingWeightsGrantBlock(raw: string | null): DrawingWeightsGrantBlock | null {
  if (!raw) return null
  try {
    const g = JSON.parse(raw) as DrawingWeightsGrantBlock
    if ((g.answer !== 'yes' && g.answer !== 'no') || typeof g.size !== 'number' || typeof g.mtime !== 'number' || typeof g.page !== 'string') return null
    return g
  } catch { return null }
}

/** The script that hands the page one slice of its weights: a checked name, a whole slice number, and base64 only. */
export function drawingWeightsSliceScriptBlock(name: string, index: number, count: number, base64: string): string | null {
  if (!NAME.test(name) || !Number.isInteger(index) || !Number.isInteger(count) || index < 0 || index >= count || !/^[A-Za-z0-9+/=]*$/.test(base64)) return null
  return `window.__drawingWeightsIn && window.__drawingWeightsIn(${JSON.stringify(name)}, ${index}, ${count}, "${base64}"); true`
}

const RUNNABLE = /["'`]((?:\.{1,2}\/)?[\w@.+-]+(?:\/[\w@.+-]+)*\.(?:m?js|wasm|html?))(?:[?#][^"'`]*)?["'`]/g

/**
 * The files in the page's own folder that a text names and the page could run:
 * every quoted relative name ending in .js, .mjs, .wasm or .html (a script's
 * src, an import, an import map, a worker, a frame). Names resolve against
 * `from` and must stay inside `root`, the folder the app serves; anything
 * else cannot be served to the page. A name the page builds while it runs is
 * not seen here: SECURITY.md says so.
 */
export function drawingPageRunnablesBlock(text: string, from: string, root: string): string[] {
  const out = new Set<string>(), dir = from.includes('/') ? from.slice(0, from.lastIndexOf('/')) : ''
  for (const m of text.matchAll(RUNNABLE)) {
    const parts = (dir ? dir.split('/') : []), steps = m[1].split('/')
    let ok = true
    for (const s of steps) { if (s === '.' || s === '') continue; if (s === '..') { if (!parts.length) { ok = false; break } parts.pop() } else parts.push(s) }
    const p = parts.join('/')
    if (ok && (root === '' || p.startsWith(`${root}/`))) out.add(p)
  }
  return [...out]
}

/** Everything the page could run, read from its folder (at most 64 files), in one sorted text to hash with the page. */
export async function drawingPageRunTextBlock(html: string, pagePath: string, read: (path: string) => Promise<string>): Promise<string> {
  const root = pagePath.includes('/') ? pagePath.slice(0, pagePath.lastIndexOf('/')) : ''
  const seen = new Map<string, string>(), queue = drawingPageRunnablesBlock(html, pagePath, root)
  while (queue.length && seen.size < 64) {
    const p = queue.shift()!
    if (seen.has(p) || p === pagePath) continue
    const text = await read(p).catch(() => '\u0000missing')
    seen.set(p, text)
    if (!/\.wasm$/i.test(p)) queue.push(...drawingPageRunnablesBlock(text, p, root))
  }
  return [html, ...[...seen].sort(([a], [b]) => a.localeCompare(b)).map(([p, t]) => `\u0000${p}\u0000${t}`)].join('')
}
