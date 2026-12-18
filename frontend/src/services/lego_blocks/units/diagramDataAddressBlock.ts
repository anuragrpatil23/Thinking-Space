// Where a model drawing's or a training run's data is read from. An address
// is a vault path, as it always was, or `@linked-code/<folder id>/<path>`: a
// folder of a linked code folder (a repo on disk, or on GitHub), read only and
// under the linked-code rules. How a vault folder names its data in a code
// repo is not decided here: it is the research pages' own `code:` line, read
// in diagramDataSourceOrch. Pure: no reading happens here.

export const DIAGRAM_LINKED_PREFIX_BLOCK = '@linked-code/'

export type DiagramAddressBlock =
  | { kind: 'vault'; path: string }
  | { kind: 'linked'; folderId: string; path: string }

const cleanParts = (path: string): string[] | null => {
  const parts = path.split('/').filter(part => part !== '')
  // nothing climbs, nothing hidden: the same refusals main makes, said early
  if (parts.some(part => part === '..' || part === '.' || part.startsWith('.'))) return null
  return parts
}

/** An address taken apart; null when a linked address names no folder or tries to climb. */
export function parseDiagramAddressBlock(address: string): DiagramAddressBlock | null {
  if (!address.startsWith(DIAGRAM_LINKED_PREFIX_BLOCK)) return { kind: 'vault', path: address }
  const parts = cleanParts(address.slice(DIAGRAM_LINKED_PREFIX_BLOCK.length))
  if (!parts || parts.length === 0 || !/^[A-Za-z0-9._~-]+$/.test(parts[0])) return null
  return { kind: 'linked', folderId: parts[0], path: parts.slice(1).join('/') }
}

export const isLinkedDiagramAddressBlock = (address: string): boolean => address.startsWith(DIAGRAM_LINKED_PREFIX_BLOCK)

/** How a linked file is asked for: `.json` and `.jsonl` as data (up to 16 MB), a picture as an image, the rest as text (up to 512 KB). */
export function diagramReadKindBlock(path: string): 'data' | 'text' | 'image' {
  const dot = path.lastIndexOf('.'), ext = dot < 0 ? '' : path.slice(dot).toLowerCase()
  if (ext === '.json' || ext === '.jsonl') return 'data'
  if (ext === '.png' || ext === '.jpg' || ext === '.jpeg' || ext === '.gif' || ext === '.webp') return 'image'
  return 'text'
}

const fromBase64 = (base64: string): Uint8Array | null => {
  try {
    const binary = atob(base64.replace(/\s+/g, ''))
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return bytes
  } catch { return null }
}

/**
 * A piece table written as JSON, for storage that carries no binary files:
 * `{rows, columns, dtype: 'float16', base64}`, the base64 being the same
 * little-endian float16 bytes as `<step>.f16`, row by row. Returns those
 * bytes, or null when the file is not this run's table.
 */
export function decodeJsonInputTableBlock(text: string, rows: number, columns: number): Uint8Array | null {
  let doc: unknown
  try { doc = JSON.parse(text) } catch { return null }
  if (typeof doc !== 'object' || doc === null) return null
  const table = doc as { rows?: unknown; columns?: unknown; dtype?: unknown; base64?: unknown }
  if (table.rows !== rows || table.columns !== columns || table.dtype !== 'float16' || typeof table.base64 !== 'string') return null
  const bytes = fromBase64(table.base64)
  return bytes && bytes.length === rows * columns * 2 ? bytes : null
}
