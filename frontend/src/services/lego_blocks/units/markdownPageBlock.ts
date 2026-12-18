// A markdown page's parts: its YAML frontmatter, one plain value of it, and its `# ` title. Pure.

export interface MarkdownPageBlock {
  frontmatter: string
  body: string
}

/** Split a page into its YAML frontmatter (without the fences) and the rest. */
export function splitFrontmatterBlock(source: string): MarkdownPageBlock {
  const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(source)
  if (!match) return { frontmatter: '', body: source }
  return { frontmatter: match[1], body: source.slice(match[0].length) }
}

/** One plain `key: value` line of frontmatter, unquoted; null when absent. */
export function frontmatterValueBlock(frontmatter: string, key: string): string | null {
  const match = new RegExp(`^${key}:[ \\t]*(.*)$`, 'm').exec(frontmatter)
  if (!match) return null
  const value = match[1].trim().replace(/^(["'])(.*)\1$/, '$2')
  return value || null
}

/** The page's `# ` title and the body after it. */
export function splitTitleBlock(body: string): { title: string | null; rest: string } {
  const match = /^[ \t]*#[ \t]+(.+?)[ \t]*#*[ \t]*(?:\r?\n|$)/m.exec(body)
  if (!match || body.slice(0, match.index).trim()) return { title: null, rest: body }
  return { title: match[1].trim(), rest: body.slice(match.index + match[0].length) }
}
