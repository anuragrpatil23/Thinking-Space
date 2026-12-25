import { dirnameLinkPathBlock, foundByBlock, hasExplicitExtensionBlock, joinLinkPathBlock, leafLinkPathBlock, normalizeLinkPathBlock } from '@/services/lego_blocks/units/linkPathBlock'
import { fuzzyMatchScoreBlock } from '@/services/lego_blocks/units/fuzzySearchBlock'

const WIKILINK_TOKEN_PATTERN = /(!)?\[\[([^[\]]+?)\]\]/g
const THINKING_SPACE_WIKILINK_PREFIX = 'ts-wikilink:'

type WikilinkTextTokenKind = 'text' | 'wikilink'

export interface ParsedWikilinkTargetBlock {
  raw: string
  path: string
  heading: string | null
  blockRef: string | null
}

export interface WikilinkTextTokenBlock {
  kind: WikilinkTextTokenKind
  text: string
  target: string | null
  alias: string | null
  embed: boolean
}

export interface ResolveWikilinkPathBlockInput {
  currentPath: string
  target: string
  candidatePaths: string[]
}

export interface ResolveWikilinkPathBlockResult {
  path: string | null
  heading: string | null
  blockRef: string | null
}

export interface WikilinkSuggestionBlock {
  path: string
  target: string
  score: number
}

export interface BuildWikilinkSuggestionsBlockInput {
  currentPath: string
  query: string
  candidatePaths: string[]
  limit?: number
}

function stripMarkdownExtension(path: string): string {
  if (path.toLowerCase().endsWith('.md')) return path.slice(0, -3)
  return path
}

function extensionVariants(path: string): string[] {
  const normalized = normalizeLinkPathBlock(path)
  if (!normalized) return []
  if (hasExplicitExtensionBlock(normalized)) return [normalized]
  return [
    normalized,
    `${normalized}.md`,
    `${normalized}.excalidraw.md`,
    `${normalized}.excalidraw`,
  ]
}

/** The paths a name can mean. Nearly every name means one, so that one stands by itself: a Set for each of a
 *  large vault's names is some 10 MB. */
type CandidateLookup = Map<string, string | Set<string>>

function addLookupKey(map: CandidateLookup, key: string, path: string): void {
  // A piece of a tidied path is tidy, but for what is left of "folder/.md": tidying each again was a third of the work.
  const normalizedKey = foundByBlock(key.endsWith('/') ? normalizeLinkPathBlock(key) : key)
  if (!normalizedKey) return
  const existing = map.get(normalizedKey)
  if (existing === undefined) map.set(normalizedKey, path)
  else if (typeof existing !== 'string') existing.add(path)
  else if (existing !== path) map.set(normalizedKey, new Set([existing, path]))
}

// Memoize the lookup by array identity. Sync runs and the wikilink path
// cache pass the same candidatePaths array for every link in a pass, so
// without this the full map (4 keys per vault file) was rebuilt per link —
// O(files × links) work that dominated full-sync time on large vaults.
const candidateLookupCache = new WeakMap<string[], CandidateLookup>()

function buildCandidateLookup(candidatePaths: string[]): CandidateLookup {
  const cached = candidateLookupCache.get(candidatePaths)
  if (cached) return cached
  const map = buildCandidateLookupUncached(candidatePaths)
  candidateLookupCache.set(candidatePaths, map)
  return map
}

function buildCandidateLookupUncached(candidatePaths: string[]): CandidateLookup {
  const map: CandidateLookup = new Map()
  for (const rawPath of candidatePaths) {
    const path = normalizeLinkPathBlock(rawPath)
    if (!path) continue
    addLookupKey(map, path, path)

    const withoutMd = stripMarkdownExtension(path)
    addLookupKey(map, withoutMd, path)

    const fileName = path.slice(path.lastIndexOf('/') + 1)
    addLookupKey(map, fileName, path)
    addLookupKey(map, stripMarkdownExtension(fileName), path)
  }
  return map
}

function sharedPathPrefixLength(a: string, b: string): number {
  const aParts = normalizeLinkPathBlock(a).split('/').filter(Boolean)
  const bParts = normalizeLinkPathBlock(b).split('/').filter(Boolean)
  const len = Math.min(aParts.length, bParts.length)
  let shared = 0
  for (let i = 0; i < len; i += 1) {
    if (aParts[i].toLowerCase() !== bParts[i].toLowerCase()) break
    shared += 1
  }
  return shared
}

function chooseBestCandidate(paths: string[], currentPath: string): string {
  if (paths.length <= 1) return paths[0] ?? ''
  const currentDir = dirnameLinkPathBlock(currentPath)
  return [...paths].sort((a, b) => {
    const dirA = dirnameLinkPathBlock(a)
    const dirB = dirnameLinkPathBlock(b)
    const sameDirA = dirA.toLowerCase() === currentDir.toLowerCase() ? 0 : 1
    const sameDirB = dirB.toLowerCase() === currentDir.toLowerCase() ? 0 : 1
    if (sameDirA !== sameDirB) return sameDirA - sameDirB

    const sharedA = sharedPathPrefixLength(currentDir, dirA)
    const sharedB = sharedPathPrefixLength(currentDir, dirB)
    if (sharedA !== sharedB) return sharedB - sharedA

    return a.localeCompare(b)
  })[0]
}

function splitTargetAndAlias(rawInner: string): { target: string; alias: string | null } {
  const pipeIdx = rawInner.indexOf('|')
  if (pipeIdx < 0) {
    return { target: rawInner.trim(), alias: null }
  }
  // In a table the bar is written \|: that \ is no part of the name, nor a folder's slash.
  const target = rawInner.slice(0, pipeIdx).replace(/\\$/, '').trim()
  const alias = rawInner.slice(pipeIdx + 1).trim()
  return { target, alias: alias || null }
}

function normalizeWikilinkPath(path: string): string {
  return path
    .replace(/\\/g, '/')
    .replace(/^\/+/g, '')
    .replace(/\/+/g, '/')
    .trim()
}

export function parseWikilinkTargetBlock(rawTarget: string): ParsedWikilinkTargetBlock {
  const raw = rawTarget.trim()
  if (!raw) {
    return {
      raw,
      path: '',
      heading: null,
      blockRef: null,
    }
  }

  const hashIdx = raw.indexOf('#')
  if (hashIdx < 0) {
    return {
      raw,
      path: normalizeWikilinkPath(raw),
      heading: null,
      blockRef: null,
    }
  }

  const pathPart = normalizeWikilinkPath(raw.slice(0, hashIdx))
  const suffix = raw.slice(hashIdx + 1).trim()
  if (!suffix) {
    return {
      raw,
      path: pathPart,
      heading: null,
      blockRef: null,
    }
  }

  if (suffix.startsWith('^')) {
    const blockRef = suffix.slice(1).trim()
    return {
      raw,
      path: pathPart,
      heading: null,
      blockRef: blockRef || null,
    }
  }

  return {
    raw,
    path: pathPart,
    heading: suffix,
    blockRef: null,
  }
}

export function splitTextByWikilinksBlock(text: string): WikilinkTextTokenBlock[] {
  if (!text) {
    return [{ kind: 'text', text: '', target: null, alias: null, embed: false }]
  }

  const output: WikilinkTextTokenBlock[] = []
  let cursor = 0
  let match: RegExpExecArray | null

  while ((match = WIKILINK_TOKEN_PATTERN.exec(text)) !== null) {
    const index = match.index
    if (index > cursor) {
      output.push({
        kind: 'text',
        text: text.slice(cursor, index),
        target: null,
        alias: null,
        embed: false,
      })
    }

    const embed = Boolean(match[1])
    const inner = match[2] ?? ''
    const { target, alias } = splitTargetAndAlias(inner)
    const raw = match[0] ?? `[[${inner}]]`

    if (!target) {
      output.push({
        kind: 'text',
        text: raw,
        target: null,
        alias: null,
        embed: false,
      })
    } else {
      output.push({
        kind: 'wikilink',
        text: raw,
        target,
        alias,
        embed,
      })
    }

    cursor = index + raw.length
  }

  if (cursor < text.length) {
    output.push({
      kind: 'text',
      text: text.slice(cursor),
      target: null,
      alias: null,
      embed: false,
    })
  }

  return output.length > 0
    ? output
    : [{ kind: 'text', text, target: null, alias: null, embed: false }]
}

export function toObsidianWikilinkTargetBlock(path: string): string {
  return stripMarkdownExtension(normalizeLinkPathBlock(path))
}

export function deriveWikilinkLabelBlock(target: string, alias: string | null): string {
  if (alias && alias.trim()) return alias.trim()
  const parsed = parseWikilinkTargetBlock(target)
  if (parsed.path) {
    const leaf = stripMarkdownExtension(leafLinkPathBlock(parsed.path))
    if (parsed.heading) return `${leaf} > ${parsed.heading}`
    if (parsed.blockRef) return `${leaf} > ^${parsed.blockRef}`
    return leaf
  }
  if (parsed.heading) return parsed.heading
  if (parsed.blockRef) return `^${parsed.blockRef}`
  return target.trim()
}

export function buildThinkingSpaceWikilinkHrefBlock(target: string): string {
  return `${THINKING_SPACE_WIKILINK_PREFIX}${encodeURIComponent(target.trim())}`
}

export function isThinkingSpaceWikilinkHrefBlock(href: string | null | undefined): boolean {
  return typeof href === 'string' && href.startsWith(THINKING_SPACE_WIKILINK_PREFIX)
}

export function parseThinkingSpaceWikilinkHrefBlock(href: string): { target: string } | null {
  if (!isThinkingSpaceWikilinkHrefBlock(href)) return null
  const encoded = href.slice(THINKING_SPACE_WIKILINK_PREFIX.length)
  if (!encoded) return null
  try {
    const decoded = decodeURIComponent(encoded).trim()
    if (!decoded) return null
    return { target: decoded }
  } catch {
    return null
  }
}

export function resolveWikilinkPathBlock(
  input: ResolveWikilinkPathBlockInput,
): ResolveWikilinkPathBlockResult {
  const parsed = parseWikilinkTargetBlock(input.target)
  if (!parsed.path) {
    return {
      path: normalizeLinkPathBlock(input.currentPath) || null,
      heading: parsed.heading,
      blockRef: parsed.blockRef,
    }
  }

  const lookup = buildCandidateLookup(input.candidatePaths)
  const currentDir = dirnameLinkPathBlock(input.currentPath)
  const hasRelativePrefix = parsed.path.startsWith('./') || parsed.path.startsWith('../')
  const hasSlash = parsed.path.includes('/')

  const pathQueries: string[] = []
  const appendVariants = (basePath: string) => {
    for (const variant of extensionVariants(basePath)) {
      pathQueries.push(foundByBlock(variant))
    }
  }

  if (hasRelativePrefix) {
    appendVariants(joinLinkPathBlock(currentDir, parsed.path))
  } else if (hasSlash) {
    appendVariants(parsed.path)
    appendVariants(joinLinkPathBlock(currentDir, parsed.path))
  } else {
    appendVariants(joinLinkPathBlock(currentDir, parsed.path))
    appendVariants(parsed.path)
  }

  for (const query of pathQueries) {
    const matched = lookup.get(query)
    if (!matched) continue
    const selected = typeof matched === 'string' ? matched : chooseBestCandidate([...matched], input.currentPath)
    return {
      path: selected || null,
      heading: parsed.heading,
      blockRef: parsed.blockRef,
    }
  }

  return {
    path: null,
    heading: parsed.heading,
    blockRef: parsed.blockRef,
  }
}

export function buildWikilinkSuggestionsBlock(
  input: BuildWikilinkSuggestionsBlockInput,
): WikilinkSuggestionBlock[] {
  const currentDir = dirnameLinkPathBlock(input.currentPath)
  const query = input.query.trim()
  const maxItems = input.limit ?? 40

  const ranked: WikilinkSuggestionBlock[] = []
  for (const rawPath of input.candidatePaths) {
    const normalizedPath = normalizeLinkPathBlock(rawPath)
    if (!normalizedPath) continue

    const target = toObsidianWikilinkTargetBlock(normalizedPath)
    if (!target) continue

    const baseName = stripMarkdownExtension(leafLinkPathBlock(normalizedPath))
    const targetScore = fuzzyMatchScoreBlock(query, target)
    const baseScore = fuzzyMatchScoreBlock(query, baseName)
    const bestTextScore = query
      ? Math.max(targetScore, baseScore >= 0 ? baseScore + 2.5 : -1)
      : 0
    if (query && bestTextScore < 0) continue

    const candidateDir = dirnameLinkPathBlock(normalizedPath)
    const sameDirBonus = candidateDir.toLowerCase() === currentDir.toLowerCase() ? 4 : 0
    const sharedPrefixBonus = sharedPathPrefixLength(currentDir, candidateDir) * 0.55
    const score = bestTextScore + sameDirBonus + sharedPrefixBonus

    ranked.push({
      path: normalizedPath,
      target,
      score,
    })
  }

  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    if (a.target !== b.target) return a.target.localeCompare(b.target)
    return a.path.localeCompare(b.path)
  })

  return ranked.slice(0, Math.max(1, maxItems))
}
