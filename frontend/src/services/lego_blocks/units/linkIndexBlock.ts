// Link index block — extracts links (wikilinks, markdown links, YAML path scalars)
// from markdown content for building a backlink index in IndexedDB.
// Pure logic, no DB or FS dependencies.

import {
  MARKDOWN_LINK_PATTERN_BLOCK,
  markdownPathReadingsBlock,
  parseMarkdownDestinationBlock,
} from '@/services/lego_blocks/units/markdownDestinationBlock'
import { dirnameLinkPathBlock, hasUriSchemeBlock, joinLinkPathBlock, normalizeLinkPathBlock, spelledAsFileBlock } from '@/services/lego_blocks/units/linkPathBlock'
import {
  splitTextByWikilinksBlock,
  parseWikilinkTargetBlock,
  resolveWikilinkPathBlock,
} from '@/services/lego_blocks/units/obsidianWikilinkBlock'

// ── Types ──

export type LinkType = 'wikilink' | 'markdown' | 'yaml'

export interface ExtractedLink {
  targetFilePath: string
  linkType: LinkType
  rawText: string
}

// ── Frontmatter helpers (extracted from fileSystemOrch for reuse) ──

export function splitFrontmatterDocumentBlock(content: string): { frontmatter: string; body: string } {
  const openMatch = content.match(/^---(\r?\n)/)
  if (!openMatch) return { frontmatter: '', body: content }

  const lineBreak = openMatch[1]
  const start = openMatch[0].length
  const closeToken = `${lineBreak}---`
  const closeIndex = content.indexOf(closeToken, start)
  if (closeIndex < 0) return { frontmatter: '', body: content }

  let frontmatterEnd = closeIndex + closeToken.length
  if (content.startsWith(lineBreak, frontmatterEnd)) {
    frontmatterEnd += lineBreak.length
  }
  return {
    frontmatter: content.slice(0, frontmatterEnd),
    body: content.slice(frontmatterEnd),
  }
}

export function isLikelyYamlPathScalarBlock(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) return false
  if (/^(true|false|null|~|yes|no|on|off)$/i.test(trimmed)) return false
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return false
  if (trimmed.startsWith('|') || trimmed.startsWith('>')) return false
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return false
  if (trimmed.startsWith('&') || trimmed.startsWith('*') || trimmed.startsWith('!')) return false
  if (trimmed.includes('[[') || trimmed.includes('](') || trimmed.includes('{{')) return false

  return (
    trimmed.startsWith('./')
    || trimmed.startsWith('../')
    || trimmed.startsWith('/')
    || trimmed.includes('/')
    || /\.[A-Za-z0-9]{1,8}$/i.test(trimmed)
  )
}

export function findYamlCommentStartIndexBlock(value: string): number {
  let inSingle = false
  let inDouble = false

  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i]
    if (ch === '\'' && !inDouble) {
      const next = value[i + 1]
      if (inSingle && next === '\'') {
        i += 1
        continue
      }
      inSingle = !inSingle
      continue
    }
    if (ch === '"' && !inSingle) {
      const prev = value[i - 1]
      if (prev !== '\\') inDouble = !inDouble
      continue
    }
    if (ch === '#' && !inSingle && !inDouble) {
      if (i === 0 || /\s/.test(value[i - 1] ?? '')) return i
    }
  }

  return -1
}

// ── Link extraction ──

/** The name of a file that is no note: `boat.png`, not `v1.2 plans`. */
const OTHER_FILE = /\.(?!md$)[a-z][a-z0-9]{1,9}$/i

const otherFilePath = (written: string, notePath: string): string =>
  /^\.\.?\//.test(written) ? joinLinkPathBlock(dirnameLinkPathBlock(notePath), written) : normalizeLinkPathBlock(written)

function extractWikilinks(
  content: string,
  filePath: string,
  candidatePaths: string[],
): ExtractedLink[] {
  const links: ExtractedLink[] = []
  const tokens = splitTextByWikilinksBlock(content)
  const normalizedFilePath = normalizeLinkPathBlock(filePath)

  for (const token of tokens) {
    if (token.kind !== 'wikilink' || !token.target) continue
    const parsed = parseWikilinkTargetBlock(token.target)
    if (!parsed.path) continue

    const resolved = resolveWikilinkPathBlock({
      currentPath: normalizedFilePath,
      target: token.target,
      candidatePaths,
    })
    // A picture or a PDF is not among the notes: it is listed as it is written, its folders or its bare name.
    const target = resolved.path ?? (OTHER_FILE.test(parsed.path) ? otherFilePath(parsed.path, normalizedFilePath) : null)
    if (!target) continue

    links.push({
      targetFilePath: target,
      linkType: 'wikilink',
      rawText: token.text,
    })
  }

  return links
}

function extractMarkdownLinks(
  content: string,
  filePath: string,
  candidatePaths: string[],
): ExtractedLink[] {
  const links: ExtractedLink[] = []
  const normalizedFilePath = normalizeLinkPathBlock(filePath)
  const currentDir = dirnameLinkPathBlock(normalizedFilePath)

  let match: RegExpExecArray | null
  while ((match = MARKDOWN_LINK_PATTERN_BLOCK.exec(content)) !== null) {
    const destination = parseMarkdownDestinationBlock(match[3] ?? '')
    if (!destination || hasUriSchemeBlock(destination.path)) continue

    const [absolutePath, asWritten] = markdownPathReadingsBlock(destination.path).map(path => (path.startsWith('/')
      ? normalizeLinkPathBlock(path.slice(1))
      : normalizeLinkPathBlock(joinLinkPathBlock(currentDir, path))))
    if (!absolutePath) continue

    links.push({
      // A name with a % of its own is there letter by letter
      targetFilePath: asWritten && candidatePaths.includes(asWritten) ? asWritten : spelledAsFileBlock(absolutePath, candidatePaths),
      linkType: 'markdown',
      rawText: match[0],
    })
  }

  return links
}

// Memoized by array identity — sync passes the same candidatePaths array for
// every file in a run, so normalizing the whole vault's paths per file was
// O(files²) work on large vaults.
const normalizedCandidateSetCache = new WeakMap<string[], Set<string>>()

function getNormalizedCandidateSet(candidatePaths: string[]): Set<string> {
  const cached = normalizedCandidateSetCache.get(candidatePaths)
  if (cached) return cached
  const set = new Set(candidatePaths.map(normalizeLinkPathBlock))
  normalizedCandidateSetCache.set(candidatePaths, set)
  return set
}

function extractYamlPathScalars(
  content: string,
  filePath: string,
  candidatePaths: string[],
): ExtractedLink[] {
  const { frontmatter } = splitFrontmatterDocumentBlock(content)
  if (!frontmatter) return []

  const links: ExtractedLink[] = []
  const normalizedFilePath = normalizeLinkPathBlock(filePath)
  const currentDir = dirnameLinkPathBlock(normalizedFilePath)
  const normalizedCandidateSet = getNormalizedCandidateSet(candidatePaths)
  const lines = frontmatter.split(/\r?\n/)
  if (lines.length < 3 || lines[0] !== '---') return []

  const closeIndex = lines.findIndex((line, index) => index > 0 && line === '---')
  if (closeIndex < 0) return []

  for (let i = 1; i < closeIndex; i += 1) {
    const line = lines[i]
    if (!line || /^\s*#/.test(line)) continue

    const mappingMatch = /^(\s*[^:#\n][^:\n]*:\s*)(.+)$/.exec(line)
    const listMatch = mappingMatch ? null : /^(\s*-\s+)(.+)$/.exec(line)
    const valuePart = mappingMatch?.[2] ?? listMatch?.[2]
    if (!valuePart) continue
    if (valuePart.trimStart().startsWith('|') || valuePart.trimStart().startsWith('>')) continue
    if (/^[^"'#\s][^:]*:\s+/.test(valuePart.trimStart())) continue

    const trimmedValue = valuePart.trimStart()
    const commentStart = findYamlCommentStartIndexBlock(trimmedValue)
    const scalarSegment = (commentStart >= 0 ? trimmedValue.slice(0, commentStart) : trimmedValue).trimEnd()
    if (!scalarSegment) continue

    const quote = (scalarSegment.startsWith('"') && scalarSegment.endsWith('"'))
      ? '"'
      : (scalarSegment.startsWith('\'') && scalarSegment.endsWith('\''))
        ? '\''
        : ''
    const unquoted = quote ? scalarSegment.slice(1, -1) : scalarSegment
    if (!isLikelyYamlPathScalarBlock(unquoted)) continue
    if (unquoted.startsWith('#') || hasUriSchemeBlock(unquoted)) continue

    // Resolve to absolute path
    const resolved = resolveWikilinkPathBlock({
      currentPath: normalizedFilePath,
      target: unquoted,
      candidatePaths,
    }).path

    if (resolved) {
      links.push({
        targetFilePath: resolved,
        linkType: 'yaml',
        rawText: scalarSegment,
      })
      continue
    }

    // Fallback: manual resolution for path-like values
    let absolutePath: string | null = null
    if (unquoted.startsWith('/')) {
      absolutePath = normalizeLinkPathBlock(unquoted.slice(1))
    } else if (unquoted.startsWith('./') || unquoted.startsWith('../')) {
      absolutePath = joinLinkPathBlock(currentDir, unquoted)
    } else if (unquoted.includes('/')) {
      absolutePath = normalizeLinkPathBlock(unquoted)
    }

    if (absolutePath && normalizedCandidateSet.has(absolutePath)) {
      links.push({
        targetFilePath: absolutePath,
        linkType: 'yaml',
        rawText: scalarSegment,
      })
    }
  }

  return links
}

/**
 * Extract all links (wikilinks, markdown links, YAML path scalars) from markdown content.
 * Returns resolved absolute vault-relative paths for each link found.
 */
export function extractLinksFromContentBlock(
  content: string,
  filePath: string,
  candidatePaths: string[],
): ExtractedLink[] {
  const wikilinks = extractWikilinks(content, filePath, candidatePaths)
  const markdownLinks = extractMarkdownLinks(content, filePath, candidatePaths)
  const yamlLinks = extractYamlPathScalars(content, filePath, candidatePaths)
  // Avoid 3x spread — concat is faster for combining arrays
  return wikilinks.concat(markdownLinks, yamlLinks)
}
