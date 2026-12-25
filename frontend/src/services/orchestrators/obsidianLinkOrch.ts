import { dirnameLinkPathBlock, foundByBlock, joinLinkPathBlock, leafLinkPathBlock, mayHaveAccentsBlock, normalizeLinkPathBlock, spelledAsFileBlock } from '@/services/lego_blocks/units/linkPathBlock'
import {
  buildWikilinkSuggestionsBlock,
  buildThinkingSpaceWikilinkHrefBlock,
  deriveWikilinkLabelBlock,
  parseWikilinkTargetBlock,
  resolveWikilinkPathBlock,
  splitTextByWikilinksBlock,
  type ResolveWikilinkPathBlockResult,
  type WikilinkSuggestionBlock,
} from '@/services/lego_blocks/units/obsidianWikilinkBlock'
import { listMarkdownPaths } from './fileSystemOrch'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { getVaultAssetIndexPaths, onCacheTablesWrittenBlock } from '@/services/lego_blocks/integrations/dbBlock'

const WIKILINK_CACHE_TTL_MS = 20_000

let wikilinkPathCache:
  | {
    expiresAt: number
    paths: string[]
  }
  | null = null

function nowMs(): number {
  return Date.now()
}

function toMdastWikilinkNodes(text: string): Array<Record<string, unknown>> {
  const tokens = splitTextByWikilinksBlock(text)
  const nodes: Array<Record<string, unknown>> = []

  for (const token of tokens) {
    if (token.kind === 'text') {
      nodes.push({ type: 'text', value: token.text })
      continue
    }

    const target = token.target
    if (!target) {
      nodes.push({ type: 'text', value: token.text })
      continue
    }

    const label = deriveWikilinkLabelBlock(target, token.alias)
    if (token.embed && isImageWikilinkTargetBlock(target)) {
      nodes.push({
        type: 'image',
        url: buildThinkingSpaceWikilinkHrefBlock(target),
        alt: label,
      })
    } else {
      nodes.push({
        type: 'link',
        url: buildThinkingSpaceWikilinkHrefBlock(target),
        children: [{ type: 'text', value: label }],
      })
    }
  }

  return nodes
}

function isImageWikilinkTargetBlock(target: string): boolean {
  const parsed = parseWikilinkTargetBlock(target)
  const normalizedPath = parsed.path.toLowerCase()
  return /\.(png|jpe?g|gif|webp|bmp|svg|avif|tiff?|heic|heif)$/.test(normalizedPath)
}

function transformMarkdownTreeWithWikilinks(node: unknown): void {
  if (!node || typeof node !== 'object') return
  const typedNode = node as { type?: string; children?: unknown[]; value?: string }
  if (!Array.isArray(typedNode.children) || typedNode.children.length === 0) return

  if (typedNode.type === 'code' || typedNode.type === 'inlineCode' || typedNode.type === 'link') return

  for (let i = 0; i < typedNode.children.length; i += 1) {
    const child = typedNode.children[i]
    if (!child || typeof child !== 'object') continue
    const typedChild = child as { type?: string; value?: string }

    if (typedChild.type === 'text' && typeof typedChild.value === 'string') {
      const replaced = toMdastWikilinkNodes(typedChild.value)
      const unchanged = replaced.length === 1
        && replaced[0]?.type === 'text'
        && replaced[0]?.value === typedChild.value
      if (!unchanged) {
        typedNode.children.splice(i, 1, ...replaced)
        i += replaced.length - 1
      }
      continue
    }

    transformMarkdownTreeWithWikilinks(child)
  }
}

async function getCachedMarkdownPaths(): Promise<string[]> {
  const cache = wikilinkPathCache
  if (cache && cache.expiresAt > nowMs()) return cache.paths

  return refreshMarkdownPathCache()
}

async function refreshMarkdownPathCache(): Promise<string[]> {
  const nextPaths = await listMarkdownPaths()
  wikilinkPathCache = {
    paths: nextPaths,
    expiresAt: nowMs() + WIKILINK_CACHE_TTL_MS,
  }
  return nextPaths
}

export function remarkObsidianWikilinksOrch() {
  return (tree: unknown) => {
    transformMarkdownTreeWithWikilinks(tree)
  }
}

export async function resolveWikilinkTargetOrch(input: {
  currentPath: string
  target: string
  candidatePaths?: string[]
}): Promise<ResolveWikilinkPathBlockResult> {
  const candidatePaths = input.candidatePaths ?? await getCachedMarkdownPaths()
  const initialResult = resolveWikilinkPathBlock({
    currentPath: input.currentPath,
    target: input.target,
    candidatePaths,
  })
  if (initialResult.path || input.candidatePaths) return initialResult

  const refreshedPaths = await refreshMarkdownPathCache()
  return resolveWikilinkPathBlock({
    currentPath: input.currentPath,
    target: input.target,
    candidatePaths: refreshedPaths,
  })
}

// Every file that is not a note, under its own name in small letters, from the list the last sync kept. Read when a
// picture is first looked for by its name, held for the next one, and let go when a sync writes the list. Only what has
// the name asked for goes on to be weighed: the full table of a vault's names (four for each file) made 60 MB of 20,000 files.
let assetsByName: Promise<Map<string, string | string[]>> | null = null
let watchesAssets = false

function byName(paths: string[]): Map<string, string | string[]> {
  const names = new Map<string, string | string[]>()
  for (const path of paths) {
    const name = foundByBlock(path.slice(path.lastIndexOf('/') + 1))
    const before = names.get(name)
    if (before === undefined) names.set(name, path)
    else if (typeof before === 'string') names.set(name, [before, path])
    else before.push(path)
  }
  return names
}

async function assetsNamed(name: string): Promise<string[]> {
  if (!watchesAssets) {
    watchesAssets = true
    onCacheTablesWrittenBlock(['assets'], () => { assetsByName = null })
  }
  const reading = assetsByName ?? getVaultAssetIndexPaths().then(byName)
  assetsByName = reading
  reading.catch(() => { if (assetsByName === reading) assetsByName = null })
  const names = await reading
  return [name, `${name}.excalidraw`].flatMap(each => names.get(foundByBlock(each)) ?? [])
}

/** Tells when files other than notes came or went: a picture that was not found looks again. Returns the unsubscribe. */
export function onVaultAssetsListedOrch(listener: () => void): () => void {
  return onCacheTablesWrittenBlock(['assets'], listener)
}

/** Where the picture or file a link names is: beside the note, at the path it gives, or, for a bare name, the nearest file of that name. */
export async function resolveWikilinkAssetTargetOrch(input: {
  currentPath: string
  target: string
}): Promise<string | null> {
  return resolveMarkdownLinkFileOrch({ currentPath: input.currentPath, path: parseWikilinkTargetBlock(input.target).path })
}

/** The same for a plain markdown link or picture, whose path is decoded already: a # in it belongs to the name. */
export async function resolveMarkdownLinkFileOrch(input: {
  currentPath: string
  path: string
}): Promise<string | null> {
  const rawPath = input.path.trim()
  if (!rawPath) return null
  const normalizedRawPath = rawPath.replace(/\\/g, '/')
  const currentDir = dirnameLinkPathBlock(input.currentPath)
  const fs = getVaultFS()

  const candidates = new Set<string>()
  if (normalizedRawPath.startsWith('/')) {
    candidates.add(normalizeLinkPathBlock(normalizedRawPath.slice(1)))
  } else {
    candidates.add(joinLinkPathBlock(currentDir, normalizedRawPath))
    candidates.add(normalizeLinkPathBlock(normalizedRawPath))
  }

  for (const candidate of candidates) {
    if (!candidate) continue
    if (!(await fs.exists(candidate))) continue
    if (!mayHaveAccentsBlock(candidate)) return candidate
    // The disk finds a name with an accent however it is written; the app knows the file by its own spelling
    return spelledAsFileBlock(candidate, await (/\.md$/i.test(candidate) ? getCachedMarkdownPaths() : assetsNamed(leafLinkPathBlock(candidate))).catch(() => []))
  }

  if (normalizedRawPath.includes('/')) return null
  const { path } = resolveWikilinkPathBlock({ currentPath: input.currentPath, target: normalizedRawPath, candidatePaths: await assetsNamed(normalizedRawPath).catch(() => []) })
  return path && await fs.exists(path) ? path : null
}

export async function getWikilinkSuggestionsOrch(input: {
  currentPath: string
  query: string
  limit?: number
  candidatePaths?: string[]
}): Promise<WikilinkSuggestionBlock[]> {
  const candidatePaths = input.candidatePaths ?? await getCachedMarkdownPaths()
  const initialSuggestions = buildWikilinkSuggestionsBlock({
    currentPath: input.currentPath,
    query: input.query,
    candidatePaths,
    limit: input.limit,
  })
  if (initialSuggestions.length > 0 || input.candidatePaths) return initialSuggestions

  const refreshedPaths = await refreshMarkdownPathCache()
  return buildWikilinkSuggestionsBlock({
    currentPath: input.currentPath,
    query: input.query,
    candidatePaths: refreshedPaths,
    limit: input.limit,
  })
}
