// Paths as links write them: with `./`, `../` and either slash. One spelling for
// finding what a link means, listing links and repairing them after a move.
// A path of the vault itself is vaultRelPathBlock's.

/** Slashes forward, `.` and `..` worked out; a `..` above the top is dropped. */
export function normalizeLinkPathBlock(path: string): string {
  const sanitized = path.replace(/\\/g, '/').trim()
  if (!sanitized) return ''
  const parts = sanitized.split('/').filter(Boolean)
  const stack: string[] = []
  for (const part of parts) {
    if (part === '.') continue
    if (part === '..') {
      if (stack.length > 0) stack.pop()
      continue
    }
    stack.push(part)
  }
  return stack.join('/')
}

export function dirnameLinkPathBlock(path: string): string {
  const normalized = normalizeLinkPathBlock(path)
  const idx = normalized.lastIndexOf('/')
  if (idx < 0) return ''
  return normalized.slice(0, idx)
}

export function leafLinkPathBlock(path: string): string {
  const normalized = normalizeLinkPathBlock(path)
  const idx = normalized.lastIndexOf('/')
  if (idx < 0) return normalized
  return normalized.slice(idx + 1)
}

export function joinLinkPathBlock(parent: string, child: string): string {
  const base = normalizeLinkPathBlock(parent)
  const relRaw = child.replace(/\\/g, '/').trim()
  if (!base) return normalizeLinkPathBlock(relRaw)
  if (!relRaw) return base
  return normalizeLinkPathBlock(`${base}/${relRaw}`)
}

/** From a folder to a file, with `..` where needed; capitals are not told apart. */
export function relativeLinkPathBlock(fromDir: string, toPath: string): string {
  const fromParts = normalizeLinkPathBlock(fromDir).split('/').filter(Boolean)
  const toParts = normalizeLinkPathBlock(toPath).split('/').filter(Boolean)
  let i = 0
  while (
    i < fromParts.length
    && i < toParts.length
    && fromParts[i].toLowerCase() === toParts[i].toLowerCase()
  ) {
    i += 1
  }
  const up = new Array(Math.max(0, fromParts.length - i)).fill('..')
  const down = toParts.slice(i)
  return [...up, ...down].join('/')
}

export function hasExplicitExtensionBlock(path: string): boolean {
  const leaf = leafLinkPathBlock(path)
  const idx = leaf.lastIndexOf('.')
  return idx > 0
}

export function hasUriSchemeBlock(value: string): boolean {
  return /^[A-Za-z][A-Za-z0-9+.-]*:/.test(value)
}

/** One name for the two ways an accent is kept (é as one letter, or e and its mark, as macOS and its archives had it)
 *  and for capitals: what finds a file by what a link says. */
export const foundByBlock = (path: string): string => (mayHaveAccentsBlock(path) ? path.normalize('NFC') : path).toLowerCase()

const accentedPaths = new WeakMap<readonly string[], Map<string, string>>()

/** Letters beyond the plain ones: only such a name can be kept in two ways. */
export const mayHaveAccentsBlock = (path: string): boolean => /[\u0080-\uffff]/.test(path)

/** `path` with its accents kept as the file's own name has them, when it is one of `paths`. The list is read once. */
export function spelledAsFileBlock(path: string, paths: readonly string[]): string {
  if (!mayHaveAccentsBlock(path)) return path
  let known = accentedPaths.get(paths)
  if (!known) {
    known = new Map(paths.filter(mayHaveAccentsBlock).map(one => [one.normalize('NFC'), one]))
    accentedPaths.set(paths, known)
  }
  return known.get(path.normalize('NFC')) ?? path
}
