import type { ReactNode } from 'react'

// Extension point for the markdown viewer: an optional module can draw a fenced
// code block of one language (```results, say) in its own way. Without such a
// module the fence shows as ordinary code.
//
// Modules opt in by file name: any `*.markdownFences.tsx` under src/ is
// imported when the viewer first shows, and registers a renderer on import.
// The same pattern as explorerFolderLabelBlock.

export interface MarkdownFenceRendererBlock {
  /** The fence's language, as written after the backticks. */
  lang: string
  /** Draw the fence. path is the page's, relative to the vault. */
  render: (source: string, path: string) => ReactNode
}

const renderers = new Map<string, MarkdownFenceRendererBlock>()
const listeners = new Set<() => void>()
let version = 0

export function registerMarkdownFenceRendererBlock(renderer: MarkdownFenceRendererBlock): () => void {
  renderers.set(renderer.lang, renderer)
  version += 1
  for (const listener of listeners) listener()
  return () => {
    if (renderers.get(renderer.lang) !== renderer) return
    renderers.delete(renderer.lang)
    version += 1
    for (const listener of listeners) listener()
  }
}

/** The renderer for a fence language, or undefined. */
export function markdownFenceRendererBlock(lang: string): MarkdownFenceRendererBlock | undefined {
  return renderers.get(lang)
}

export function subscribeMarkdownFenceRenderersBlock(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function markdownFenceRenderersVersionBlock(): number {
  return version
}

let loadStarted = false

/** Import the opt-in renderer modules once. Safe to call on every mount. */
export function ensureMarkdownFenceRenderersBlock(): void {
  if (loadStarted) return
  loadStarted = true
  const modules = import.meta.glob('/src/**/*.markdownFences.tsx')
  for (const load of Object.values(modules)) {
    void load().catch(() => { /* an optional module failed to load; fences show as code */ })
  }
}
