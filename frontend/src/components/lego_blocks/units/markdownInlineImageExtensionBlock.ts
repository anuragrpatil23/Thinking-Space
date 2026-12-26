import { isInMarkdownCodeBlock } from '@/components/lego_blocks/units/editorOpenQueryBlock'
import { RangeSetBuilder } from '@codemirror/state'
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from '@codemirror/view'
import { onVaultAssetsListedOrch, resolveMarkdownLinkFileOrch, resolveWikilinkAssetTargetOrch } from '@/services/orchestrators/obsidianLinkOrch'
import { parseThinkingSpaceWikilinkHrefBlock } from '@/services/lego_blocks/units/obsidianWikilinkBlock'
import { classifyMarkdownLinkTargetBlock } from '@/services/lego_blocks/units/markdownLinkTargetBlock'
import { readImageDocumentOrch } from '@/services/orchestrators/imageDocumentsOrch'

// Live-preview phase 1 (CM6 decoration model — markdown stays the document,
// rendering happens on top): image embeds render inline as widgets while the
// cursor is elsewhere; putting the cursor on the line reveals the raw syntax
// (per-line reveal, the Obsidian behavior). Handles the two syntaxes the app
// writes/reads: `![[vault-target]]` wikilink embeds (what paste-to-attachment
// inserts) and `![alt](url-or-relative-path)` markdown images.

const WIKILINK_EMBED_RE_BLOCK = /!\[\[([^\]\n]+?)\]\]/g
const MARKDOWN_IMAGE_RE_BLOCK = /!\[([^\]\n]*)\]\(([^)\n]+?)\)/g
const IMAGE_EXTENSIONS_BLOCK = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'avif', 'svg'])
const PLACEHOLDER_HEIGHT_PX_BLOCK = 120
const MAX_RENDER_HEIGHT_PX_BLOCK = 480

interface LoadedImageEntryBlock {
  url: string
  width: number
  height: number
  bytes: number
}

// Session-scoped cache keyed by `${notePath}::${target}` — object URLs plus
// natural dimensions, so revisits render at full size immediately (reserved
// height = no scroll jank on the second encounter onward).
//
// BOUNDED ON PURPOSE. An object URL pins its Blob's bytes for the life of the
// document, and WebKit holds the decoded bitmap (width * height * 4 — far
// larger than the encoded file) for anything still reachable. Unbounded, this
// map grew for every image the reader ever scrolled past, which on iOS walks
// the web content process straight into a jetsam kill: the app quits to the
// home screen mid-read, more often the longer the session. Electron never
// notices the same leak, which is why this only ever showed up on iPad.
const IMAGE_CACHE_MAX_BYTES_BLOCK = 32 * 1024 * 1024
const IMAGE_CACHE_MAX_ENTRIES_BLOCK = 32
const imageCacheBlock = new Map<string, LoadedImageEntryBlock | 'error'>()
const pendingLoadsBlock = new Set<string>()
let imageCacheBytesBlock = 0

function cacheKeyNotePathBlock(cacheKey: string): string {
  const marker = cacheKey.indexOf('::')
  return marker < 0 ? cacheKey : cacheKey.slice(0, marker)
}

function releaseImageCacheEntryBlock(cacheKey: string): void {
  const entry = imageCacheBlock.get(cacheKey)
  imageCacheBlock.delete(cacheKey)
  if (!entry || entry === 'error') return
  imageCacheBytesBlock -= entry.bytes
  URL.revokeObjectURL(entry.url)
}

// Evict least-recently-inserted entries until we're back inside budget. Entries
// belonging to `keepNotePath` are never evicted — they are the images currently
// on screen, and revoking a live URL would blank them out mid-scroll. Map
// iteration order is insertion order, so the oldest note's images go first.
function trimImageCacheBlock(keepNotePath: string): void {
  if (imageCacheBytesBlock <= IMAGE_CACHE_MAX_BYTES_BLOCK
    && imageCacheBlock.size <= IMAGE_CACHE_MAX_ENTRIES_BLOCK) {
    return
  }
  for (const cacheKey of Array.from(imageCacheBlock.keys())) {
    if (imageCacheBytesBlock <= IMAGE_CACHE_MAX_BYTES_BLOCK
      && imageCacheBlock.size <= IMAGE_CACHE_MAX_ENTRIES_BLOCK) {
      return
    }
    if (cacheKeyNotePathBlock(cacheKey) === keepNotePath) continue
    releaseImageCacheEntryBlock(cacheKey)
  }
}

function hasImageExtensionBlock(target: string): boolean {
  const clean = target.split(/[#|?]/)[0] ?? ''
  const dot = clean.lastIndexOf('.')
  if (dot < 0) return false
  return IMAGE_EXTENSIONS_BLOCK.has(clean.slice(dot + 1).toLowerCase())
}

async function resolveImageTargetBlock(
  kind: 'wikilink' | 'relative',
  target: string,
  notePath: string,
): Promise<string | null> {
  if (kind === 'wikilink') {
    return resolveWikilinkAssetTargetOrch({ currentPath: notePath, target })
  }
  const link = classifyMarkdownLinkTargetBlock(target)
  return link.kind === 'vault' ? resolveMarkdownLinkFileOrch({ currentPath: notePath, path: link.path }) : null
}

function loadImageBlock(
  cacheKey: string,
  kind: 'wikilink' | 'relative',
  target: string,
  notePath: string,
  onSettled: () => void,
): void {
  if (imageCacheBlock.has(cacheKey) || pendingLoadsBlock.has(cacheKey)) return
  pendingLoadsBlock.add(cacheKey)
  void (async () => {
    try {
      const resolvedPath = await resolveImageTargetBlock(kind, target, notePath)
      if (!resolvedPath) throw new Error('not found')
      const doc = await readImageDocumentOrch(resolvedPath)
      // `doc.bytes` is already a Uint8Array — `Uint8Array.from` on one takes the
      // element-wise path and doubles peak memory for nothing.
      const blob = new Blob([doc.bytes as BlobPart], { type: doc.mime })
      const url = URL.createObjectURL(blob)
      const dimensions = await new Promise<{ width: number; height: number }>((resolve) => {
        const probe = new Image()
        probe.onload = () => resolve({ width: probe.naturalWidth, height: probe.naturalHeight })
        probe.onerror = () => resolve({ width: 0, height: 0 })
        probe.src = url
      })
      releaseImageCacheEntryBlock(cacheKey)
      imageCacheBlock.set(cacheKey, { url, ...dimensions, bytes: blob.size })
      imageCacheBytesBlock += blob.size
      trimImageCacheBlock(notePath)
    } catch {
      imageCacheBlock.set(cacheKey, 'error')
      // It may only not be listed yet: forget the miss when the list of files changes, and look again.
      const stop = onVaultAssetsListedOrch(() => {
        stop()
        if (imageCacheBlock.get(cacheKey) === 'error') imageCacheBlock.delete(cacheKey)
        onSettled()
      })
    } finally {
      pendingLoadsBlock.delete(cacheKey)
      onSettled()
    }
  })()
}

class InlineImageWidgetBlock extends WidgetType {
  /** What there was of the picture when this was made: asked for only in `eq`, both would have the same, and the grey box stayed. */
  private readonly found: LoadedImageEntryBlock | 'error' | undefined

  constructor(
    private readonly cacheKey: string,
    private readonly kind: 'wikilink' | 'relative' | 'external',
    private readonly target: string,
    private readonly notePath: string,
    private readonly alt: string,
    private readonly requestRefresh: () => void,
  ) {
    super()
    this.found = imageCacheBlock.get(cacheKey)
  }

  override eq(other: InlineImageWidgetBlock): boolean {
    return other.cacheKey === this.cacheKey
      && other.found === this.found
  }

  override toDOM(): HTMLElement {
    const container = document.createElement('span')
    container.className = 'ltm-cm-inline-image'
    container.style.display = 'inline-block'
    container.style.maxWidth = '100%'
    container.style.verticalAlign = 'text-bottom'

    const appendImg = (src: string, width: number, height: number) => {
      const img = document.createElement('img')
      img.src = src
      img.alt = this.alt
      img.draggable = false
      img.style.maxWidth = '100%'
      img.style.maxHeight = `${MAX_RENDER_HEIGHT_PX_BLOCK}px`
      img.style.borderRadius = '6px'
      img.style.display = 'block'
      if (width > 0 && height > 0) {
        // Natural dimensions reserve layout space before decode — no jank.
        img.width = width
        img.height = height
        img.style.height = 'auto'
      }
      container.appendChild(img)
    }

    if (this.kind === 'external') {
      appendImg(this.target, 0, 0)
      return container
    }

    const cached = imageCacheBlock.get(this.cacheKey)
    if (cached && cached !== 'error') {
      appendImg(cached.url, cached.width, cached.height)
      return container
    }

    if (cached === 'error') {
      const badge = document.createElement('span')
      badge.textContent = `image not found: ${this.target}`
      badge.className = 'ltm-cm-inline-image-error'
      badge.style.cssText = 'font-size:11px;opacity:0.6;border:1px dashed currentColor;border-radius:4px;padding:1px 6px;'
      container.appendChild(badge)
      return container
    }

    const placeholder = document.createElement('span')
    placeholder.style.cssText = `display:inline-block;width:180px;height:${PLACEHOLDER_HEIGHT_PX_BLOCK}px;border-radius:6px;background:currentColor;opacity:0.08;`
    container.appendChild(placeholder)
    loadImageBlock(this.cacheKey, this.kind, this.target, this.notePath, this.requestRefresh)
    return container
  }

  override ignoreEvent(): boolean {
    // Clicks land on the widget (e.g. future lightbox); cursor placement via
    // clicking beside it still works because the syntax range is replaced.
    return false
  }
}

interface InlineImageExtensionOptionsBlock {
  getCurrentPath: () => string | null
}

export function createMarkdownInlineImageExtensionBlock(
  options: InlineImageExtensionOptionsBlock,
): ViewPlugin<{ decorations: DecorationSet }> {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet

      constructor(private readonly view: EditorView) {
        this.decorations = this.build(view)
      }

      update(update: ViewUpdate) {
        if (update.docChanged || update.viewportChanged || update.selectionSet || update.transactions.length > 0) {
          this.decorations = this.build(update.view)
        }
      }

      private requestRefresh = () => {
        // A load settled — rebuild decorations so placeholders become images.
        queueMicrotask(() => {
          try {
            this.view.dispatch({})
          } catch {
            // View was destroyed while the image loaded; nothing to refresh.
          }
        })
      }

      private build(view: EditorView): DecorationSet {
        const notePath = options.getCurrentPath()
        const builder = new RangeSetBuilder<Decoration>()
        if (!notePath) return builder.finish()

        const cursorLines = new Set<number>()
        for (const range of view.state.selection.ranges) {
          cursorLines.add(view.state.doc.lineAt(range.head).number)
          cursorLines.add(view.state.doc.lineAt(range.anchor).number)
        }

        for (const { from, to } of view.visibleRanges) {
          let position = from
          while (position <= to) {
            const line = view.state.doc.lineAt(position)
            if (!cursorLines.has(line.number)) {
              type MatchBlock = { start: number; end: number; kind: 'wikilink' | 'relative' | 'external'; target: string; alt: string }
              const matches: MatchBlock[] = []

              WIKILINK_EMBED_RE_BLOCK.lastIndex = 0
              for (let m = WIKILINK_EMBED_RE_BLOCK.exec(line.text); m; m = WIKILINK_EMBED_RE_BLOCK.exec(line.text)) {
                const target = (m[1] ?? '').split('|')[0].trim()
                if (!hasImageExtensionBlock(target)) continue
                matches.push({ start: m.index, end: m.index + m[0].length, kind: 'wikilink', target, alt: target })
              }

              MARKDOWN_IMAGE_RE_BLOCK.lastIndex = 0
              for (let m = MARKDOWN_IMAGE_RE_BLOCK.exec(line.text); m; m = MARKDOWN_IMAGE_RE_BLOCK.exec(line.text)) {
                // `<a b.png>` and `a.png "title"` are the path and no more, as when the note is read.
                const rawUrl = (m[2] ?? '').trim().replace(/\s+(?:"[^"]*"|'[^']*')$/, '').replace(/^<(.*)>$/, '$1')
                const isExternal = /^https?:\/\//i.test(rawUrl) || rawUrl.startsWith('data:')
                if (!isExternal && !hasImageExtensionBlock(rawUrl)) continue
                // A wikilink parsed as href (preview pipeline) also matches here; skip those.
                if (parseThinkingSpaceWikilinkHrefBlock(rawUrl)) continue
                matches.push({
                  start: m.index,
                  end: m.index + m[0].length,
                  kind: isExternal ? 'external' : 'relative',
                  target: rawUrl,
                  alt: m[1] ?? '',
                })
              }

              matches.sort((a, b) => a.start - b.start)
              let lastEnd = -1
              for (const match of matches) {
                if (match.start < lastEnd || isInMarkdownCodeBlock(view.state, line.from + match.start, 1)) continue
                lastEnd = match.end
                const cacheKey = `${notePath}::${match.target}`
                builder.add(
                  line.from + match.start,
                  line.from + match.end,
                  Decoration.replace({
                    widget: new InlineImageWidgetBlock(
                      cacheKey,
                      match.kind,
                      match.target,
                      notePath,
                      match.alt,
                      this.requestRefresh,
                    ),
                  }),
                )
              }
            }
            position = line.to + 1
          }
        }
        return builder.finish()
      }
    },
    { decorations: (plugin) => plugin.decorations },
  )
}
