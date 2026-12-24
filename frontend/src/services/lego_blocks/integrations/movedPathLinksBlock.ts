// What a note says after a file or folder it links to has moved. Text in, text out:
// which notes to ask, and the reading and writing, are movedPathReferencesOrch's.

import {
  parseWikilinkTargetBlock,
  resolveWikilinkPathBlock,
  splitTextByWikilinksBlock,
} from '@/services/lego_blocks/units/obsidianWikilinkBlock'
import {
  findYamlCommentStartIndexBlock,
  isLikelyYamlPathScalarBlock,
  splitFrontmatterDocumentBlock,
} from '@/services/lego_blocks/units/linkIndexBlock'
import {
  dirnameLinkPathBlock,
  hasExplicitExtensionBlock,
  hasUriSchemeBlock,
  joinLinkPathBlock,
  leafLinkPathBlock,
  normalizeLinkPathBlock,
  relativeLinkPathBlock,
} from '@/services/lego_blocks/units/linkPathBlock'
import { isSameOrChildPathBlock, remapPathAfterMoveBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'

function formatWikilinkPathLikeOriginal(
  originalPath: string,
  currentPath: string,
  nextAbsolutePath: string,
): string {
  const raw = originalPath.replace(/\\/g, '/').trim()
  const hadLeadingSlash = raw.startsWith('/')
  const hadRelativePrefix = raw.startsWith('./') || raw.startsWith('../')
  const hadSlash = raw.includes('/')
  const hadExplicitExtension = hasExplicitExtensionBlock(raw)
  const currentDir = dirnameLinkPathBlock(currentPath)

  let rewritten: string
  if (hadLeadingSlash || (hadSlash && !hadRelativePrefix)) {
    rewritten = normalizeLinkPathBlock(nextAbsolutePath)
  } else if (hadRelativePrefix) {
    rewritten = relativeLinkPathBlock(currentDir, nextAbsolutePath)
    if (!rewritten) rewritten = leafLinkPathBlock(nextAbsolutePath)
    if (!rewritten.startsWith('../') && !rewritten.startsWith('./')) {
      rewritten = `./${rewritten}`
    }
  } else {
    rewritten = leafLinkPathBlock(nextAbsolutePath)
  }

  if (!hadExplicitExtension && rewritten.toLowerCase().endsWith('.md')) {
    rewritten = rewritten.slice(0, -3)
  }
  if (hadLeadingSlash) rewritten = `/${rewritten}`
  return rewritten
}

function formatMarkdownLinkPathLikeOriginal(
  originalPath: string,
  currentPath: string,
  nextAbsolutePath: string,
): string {
  const raw = originalPath.replace(/\\/g, '/').trim()
  const hadLeadingSlash = raw.startsWith('/')
  const hadExplicitExtension = hasExplicitExtensionBlock(raw)
  const currentDir = dirnameLinkPathBlock(currentPath)

  let rewritten: string
  if (hadLeadingSlash) {
    rewritten = `/${normalizeLinkPathBlock(nextAbsolutePath)}`
  } else {
    rewritten = relativeLinkPathBlock(currentDir, nextAbsolutePath)
    if (!rewritten) rewritten = leafLinkPathBlock(nextAbsolutePath)
    if (raw.startsWith('./') && !rewritten.startsWith('../') && !rewritten.startsWith('./')) {
      rewritten = `./${rewritten}`
    }
  }

  if (!hadExplicitExtension && rewritten.toLowerCase().endsWith('.md')) {
    rewritten = rewritten.slice(0, -3)
  }
  return rewritten
}

function resolveYamlScalarAbsolutePathBlock(
  rawValue: string,
  currentPath: string,
  sourcePath: string,
  candidatePathsBeforeMove: string[],
): string | null {
  const value = rawValue.trim()
  if (!isLikelyYamlPathScalarBlock(value)) return null
  if (value.startsWith('#') || hasUriSchemeBlock(value)) return null

  const normalizedCurrentPath = normalizeLinkPathBlock(currentPath)
  const normalizedSourcePath = normalizeLinkPathBlock(sourcePath)
  const currentDir = dirnameLinkPathBlock(normalizedCurrentPath)
  const candidates: string[] = []
  const pushCandidate = (candidate: string) => {
    const normalized = normalizeLinkPathBlock(candidate)
    if (!normalized) return
    if (!candidates.includes(normalized)) candidates.push(normalized)
  }

  const resolved = resolveWikilinkPathBlock({
    currentPath: normalizedCurrentPath,
    target: value,
    candidatePaths: candidatePathsBeforeMove,
  }).path
  if (resolved) pushCandidate(resolved)

  if (value.startsWith('/')) {
    pushCandidate(value.slice(1))
  } else if (value.startsWith('./') || value.startsWith('../')) {
    pushCandidate(joinLinkPathBlock(currentDir, value))
  } else if (value.includes('/')) {
    pushCandidate(value)
    pushCandidate(joinLinkPathBlock(currentDir, value))
  } else {
    pushCandidate(joinLinkPathBlock(currentDir, value))
    pushCandidate(value)
  }

  for (const candidate of candidates) {
    if (isSameOrChildPathBlock(candidate, normalizedSourcePath)) return candidate
  }
  return null
}

function rewriteYamlScalarValueBlock(
  scalar: string,
  currentPath: string,
  sourcePath: string,
  targetPath: string,
  candidatePathsBeforeMove: string[],
): string {
  const trimmed = scalar.trim()
  if (!trimmed) return scalar

  const quote = (trimmed.startsWith('"') && trimmed.endsWith('"'))
    ? '"'
    : (trimmed.startsWith('\'') && trimmed.endsWith('\''))
      ? '\''
      : ''
  const unquoted = quote ? trimmed.slice(1, -1) : trimmed
  const absolutePath = resolveYamlScalarAbsolutePathBlock(unquoted, currentPath, sourcePath, candidatePathsBeforeMove)
  if (!absolutePath) return scalar

  const movedAbsolutePath = remapPathAfterMoveBlock(
    absolutePath,
    normalizeLinkPathBlock(sourcePath),
    normalizeLinkPathBlock(targetPath),
  )
  const rewrittenPath = formatWikilinkPathLikeOriginal(unquoted, remapPathAfterMoveBlock(currentPath, sourcePath, targetPath), movedAbsolutePath)
  if (!rewrittenPath || rewrittenPath === unquoted) return scalar

  const rewrittenUnquoted = quote === '\''
    ? rewrittenPath.replace(/'/g, '\'\'')
    : quote === '"'
      ? rewrittenPath.replace(/"/g, '\\"')
      : rewrittenPath
  return quote ? `${quote}${rewrittenUnquoted}${quote}` : rewrittenUnquoted
}

function rewriteYamlFrontmatterPathScalarsBlock(
  frontmatterBlock: string,
  currentPath: string,
  sourcePath: string,
  targetPath: string,
  candidatePathsBeforeMove: string[],
): string {
  if (!frontmatterBlock) return frontmatterBlock
  const lineBreak = frontmatterBlock.includes('\r\n') ? '\r\n' : '\n'
  const lines = frontmatterBlock.split(/\r?\n/)
  if (lines.length < 3 || lines[0] !== '---') return frontmatterBlock

  const closeIndex = lines.findIndex((line, index) => index > 0 && line === '---')
  if (closeIndex < 0) return frontmatterBlock

  const rewrittenLines = [...lines]
  for (let i = 1; i < closeIndex; i += 1) {
    const line = lines[i]
    if (!line || /^\s*#/.test(line)) continue

    const mappingMatch = /^(\s*[^:#\n][^:\n]*:\s*)(.+)$/.exec(line)
    const listMatch = mappingMatch ? null : /^(\s*-\s+)(.+)$/.exec(line)
    const prefix = mappingMatch?.[1] ?? listMatch?.[1]
    const valuePart = mappingMatch?.[2] ?? listMatch?.[2]
    if (!prefix || !valuePart) continue
    if (valuePart.trimStart().startsWith('|') || valuePart.trimStart().startsWith('>')) continue
    if (/^[^"'#\s][^:]*:\s+/.test(valuePart.trimStart())) continue

    const leadingValueWhitespace = (valuePart.match(/^\s*/) ?? [''])[0]
    const trimmedValue = valuePart.trimStart()
    const commentStart = findYamlCommentStartIndexBlock(trimmedValue)
    const scalarSegment = (commentStart >= 0 ? trimmedValue.slice(0, commentStart) : trimmedValue).trimEnd()
    const commentSegment = commentStart >= 0 ? trimmedValue.slice(commentStart) : ''
    if (!scalarSegment) continue

    const rewrittenScalar = rewriteYamlScalarValueBlock(
      scalarSegment,
      currentPath,
      sourcePath,
      targetPath,
      candidatePathsBeforeMove,
    )
    if (rewrittenScalar === scalarSegment) continue

    rewrittenLines[i] = `${prefix}${leadingValueWhitespace}${rewrittenScalar}${commentSegment ? ` ${commentSegment}` : ''}`
  }

  const rebuilt = rewrittenLines.join(lineBreak)
  if (frontmatterBlock.endsWith('\n') || frontmatterBlock.endsWith('\r\n')) {
    return rebuilt.endsWith(lineBreak) ? rebuilt : `${rebuilt}${lineBreak}`
  }
  return rebuilt
}

/** The note's text with every wikilink, markdown link and frontmatter path that led to `sourcePath`,
 *  or to something under it, leading to `targetPath`. Each keeps the form it was written in.
 *  `currentPath` is where the note was before the move: its links were written there. One that
 *  moved along gets them as they read from its new place. */
export function rewriteMovedPathsInMarkdownBlock(
  content: string,
  currentPath: string,
  sourcePath: string,
  targetPath: string,
  candidatePathsBeforeMove: string[],
): string {
  const normalizedCurrentPath = normalizeLinkPathBlock(currentPath)
  const normalizedSourcePath = normalizeLinkPathBlock(sourcePath)
  const normalizedTargetPath = normalizeLinkPathBlock(targetPath)
  const pathAfterMove = remapPathAfterMoveBlock(normalizedCurrentPath, normalizedSourcePath, normalizedTargetPath)

  const wikilinkTokens = splitTextByWikilinksBlock(content)
  const rewrittenWikilinks = wikilinkTokens.map((token) => {
    if (token.kind !== 'wikilink' || !token.target) return token.text
    const parsedTarget = parseWikilinkTargetBlock(token.target)
    if (!parsedTarget.path) return token.text

    const resolved = resolveWikilinkPathBlock({
      currentPath: normalizedCurrentPath,
      target: token.target,
      candidatePaths: candidatePathsBeforeMove,
    })
    if (!resolved.path || !isSameOrChildPathBlock(resolved.path, normalizedSourcePath)) return token.text

    const movedResolvedPath = remapPathAfterMoveBlock(resolved.path, normalizedSourcePath, normalizedTargetPath)
    const rewrittenPath = formatWikilinkPathLikeOriginal(parsedTarget.path, pathAfterMove, movedResolvedPath)
    const suffix = parsedTarget.blockRef
      ? `#^${parsedTarget.blockRef}`
      : parsedTarget.heading
        ? `#${parsedTarget.heading}`
        : ''
    const aliasPart = token.alias?.trim() ? `|${token.alias.trim()}` : ''
    const embedPrefix = token.embed ? '!' : ''
    return `${embedPrefix}[[${rewrittenPath}${suffix}${aliasPart}]]`
  }).join('')

  const rewrittenLinks = rewrittenWikilinks.replace(
    /(!?)\[([^\]]*?)\]\(([^)\n]+)\)/g,
    (full: string, bang: string, label: string, destination: string) => {
      const rawDestination = destination.trim()
      if (!rawDestination) return full

      const wrapped = rawDestination.startsWith('<') && rawDestination.endsWith('>')
      const unwrappedDestination = wrapped ? rawDestination.slice(1, -1).trim() : rawDestination
      const destinationMatch = /^(\S+)([\s\S]*)$/.exec(unwrappedDestination)
      if (!destinationMatch) return full

      const linkPathWithSuffix = destinationMatch[1] ?? ''
      const trailing = destinationMatch[2] ?? ''
      if (!linkPathWithSuffix || linkPathWithSuffix.startsWith('#') || hasUriSchemeBlock(linkPathWithSuffix)) {
        return full
      }

      const hashIdx = linkPathWithSuffix.indexOf('#')
      const pathPart = (hashIdx >= 0 ? linkPathWithSuffix.slice(0, hashIdx) : linkPathWithSuffix).trim()
      const hashSuffix = hashIdx >= 0 ? linkPathWithSuffix.slice(hashIdx) : ''
      if (!pathPart) return full

      const absoluteLinkPath = pathPart.startsWith('/')
        ? normalizeLinkPathBlock(pathPart.slice(1))
        : normalizeLinkPathBlock(joinLinkPathBlock(dirnameLinkPathBlock(normalizedCurrentPath), pathPart))
      if (!absoluteLinkPath || !isSameOrChildPathBlock(absoluteLinkPath, normalizedSourcePath)) return full

      const movedAbsolutePath = remapPathAfterMoveBlock(absoluteLinkPath, normalizedSourcePath, normalizedTargetPath)
      const rewrittenPath = formatMarkdownLinkPathLikeOriginal(pathPart, pathAfterMove, movedAbsolutePath)
      const rewrittenDestinationCore = `${rewrittenPath}${hashSuffix}${trailing}`
      const rewrittenDestination = wrapped ? `<${rewrittenDestinationCore}>` : rewrittenDestinationCore
      return `${bang}[${label}](${rewrittenDestination})`
    },
  )

  const { frontmatter, body } = splitFrontmatterDocumentBlock(rewrittenLinks)
  if (!frontmatter) return rewrittenLinks
  const rewrittenFrontmatter = rewriteYamlFrontmatterPathScalarsBlock(
    frontmatter,
    normalizedCurrentPath,
    normalizedSourcePath,
    normalizedTargetPath,
    candidatePathsBeforeMove,
  )
  if (rewrittenFrontmatter === frontmatter) return rewrittenLinks
  return `${rewrittenFrontmatter}${body}`
}
