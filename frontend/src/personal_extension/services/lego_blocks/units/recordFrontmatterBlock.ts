import yaml from 'js-yaml'

// Reading the frontmatter of F9's record files, where a broken file is left out
// rather than stopping the page: null instead of the error the app's own
// parseMarkdownFrontmatterBlock throws. Read only. The two readers differ in
// where they let the block begin and end, so one cannot stand in for the other.

function yamlObjectBlock(text: string): Record<string, unknown> | null {
  try {
    const loaded = yaml.load(text)
    return loaded && typeof loaded === 'object' && !Array.isArray(loaded) ? loaded as Record<string, unknown> : null
  } catch {
    return null
  }
}

/**
 * Blank lines may come before the block, and it ends at a line holding only
 * `---`. The body is still given when the YAML cannot be read.
 */
export function readFrontmatterAndBodyBlock(content: string): { frontmatter: Record<string, unknown> | null; body: string } {
  const trimmed = content.trimStart()
  const afterOpen = trimmed.indexOf('\n')
  if (!trimmed.startsWith('---') || afterOpen === -1) return { frontmatter: null, body: content }
  const rest = trimmed.slice(afterOpen + 1)
  const close = /^---\s*$/m.exec(rest)
  if (!close) return { frontmatter: null, body: content }
  return {
    frontmatter: yamlObjectBlock(rest.slice(0, close.index)),
    body: rest.slice(close.index + close[0].length).replace(/^\n/, ''),
  }
}

/** readFrontmatterAndBodyBlock's frontmatter alone. */
export function parseFrontmatterBlock(content: string): Record<string, unknown> | null {
  return readFrontmatterAndBodyBlock(content).frontmatter
}

/** The block must be the file's first line, and it ends at the first line that begins with `---`; null when there is none or it cannot be read. */
export function splitRecordFrontmatterBlock(content: string): { fm: Record<string, unknown>; body: string } | null {
  if (!content.startsWith('---')) return null
  const end = content.indexOf('\n---', 3)
  if (end === -1) return null
  const fm = yamlObjectBlock(content.slice(3, end))
  return fm && { fm, body: content.slice(end + 4).replace(/^\n+/, '') }
}
