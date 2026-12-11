// What a link's hover card shows about the note it points to: a title and the
// first few lines of prose, as plain text. Pure: the body arrives with its
// frontmatter already removed (splitFrontmatterDocumentBlock).

export interface LinkPreviewExcerptBlock {
  title: string
  excerpt: string
}

export const LINK_PREVIEW_EXCERPT_CHARS_BLOCK = 320

/** Markdown inline syntax → the words a reader sees. */
export function plainInlineMarkdownBlock(line: string): string {
  return line
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')                       // images
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')              // [[target|label]]
    .replace(/\[\[([^\]]+)\]\]/g, '$1')                          // [[target]]
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')                    // [text](href)
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(\*|_)(.+?)\1/g, '$2')
    .replace(/~~(.+?)~~/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function fileTitle(path: string): string {
  const name = path.split('/').filter(Boolean).pop() ?? path
  return name.replace(/\.md$/i, '')
}

export function linkPreviewExcerptBlock(
  path: string,
  body: string,
  maxChars: number = LINK_PREVIEW_EXCERPT_CHARS_BLOCK,
): LinkPreviewExcerptBlock {
  let title = ''
  const parts: string[] = []
  let length = 0
  let inFence = false
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim()
    if (/^(```|~~~)/.test(line)) { inFence = !inFence; continue }
    if (inFence || !line) continue
    const heading = /^#{1,6}\s+(.*)$/.exec(line)
    if (heading) {
      if (!title && parts.length === 0) title = plainInlineMarkdownBlock(heading[1])
      continue
    }
    // Tables, rules, html comments and quotes' markers carry no prose of their own.
    if (/^\|/.test(line) || /^(-{3,}|\*{3,}|_{3,})$/.test(line) || /^<!--/.test(line)) continue
    const text = plainInlineMarkdownBlock(line.replace(/^>\s?/, '').replace(/^([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/, ''))
    if (!text) continue
    parts.push(text)
    length += text.length + 1
    if (length >= maxChars) break
  }
  let excerpt = parts.join(' ')
  if (excerpt.length > maxChars) {
    const cut = excerpt.lastIndexOf(' ', maxChars)
    excerpt = `${excerpt.slice(0, cut > maxChars * 0.6 ? cut : maxChars).trimEnd()}…`
  }
  return { title: title || fileTitle(path), excerpt }
}
