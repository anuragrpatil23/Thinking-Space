// What a linked code folder may show when it is read from GitHub instead of the
// disk. Pure: no Node and no browser APIs, because both sides compile it. The
// main process uses it for the desktop's GitHub reads, and the renderer imports
// it (through src/services/lego_blocks/units/linkedCodeRulesBlock.ts) where the
// renderer does the reading itself, on the iPad. The rules for a folder on disk
// are in linkedFoldersBlock.ts; tests/linkedCodeRulesBlock.test.ts fails if the
// two differ. See docs/contracts/SECURITY.md.

export const LINKED_CODE_GENERATED_FOLDERS_BLOCK: ReadonlySet<string> = new Set(['__pycache__', 'node_modules'])

export const LINKED_CODE_MAX_TEXT_BYTES_BLOCK = 512 * 1024
export const LINKED_CODE_MAX_DATA_BYTES_BLOCK = 16 * 1024 * 1024
// Smaller than the desktop's limit: the bytes cross the network and sit in the iPad's memory.
export const LINKED_CODE_MAX_REMOTE_IMAGE_BYTES_BLOCK = 25 * 1024 * 1024

// Shown as text only. Nothing in a code folder is ever launched.
export const LINKED_CODE_TEXT_EXTENSIONS_BLOCK: ReadonlySet<string> = new Set([
  '.md', '.txt', '.rst', '.log', '.out', '.err', '.json', '.jsonl', '.yaml', '.yml', '.toml', '.csv', '.tsv', '.ipynb',
  '.py', '.sh', '.bash', '.zsh', '.r', '.jl', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.html', '.css', '.sql', '.slurm', '.lsf', '.lean',
])
export const LINKED_CODE_TEXT_NAMES_BLOCK: ReadonlySet<string> = new Set(['readme', 'license', 'makefile', 'dockerfile', 'requirements', 'experiment_id'])
// Data a page reads rather than shows: a run's records, labels and drawn panels.
export const LINKED_CODE_DATA_EXTENSIONS_BLOCK: ReadonlySet<string> = new Set(['.jsonl', '.json', '.html'])
export const LINKED_CODE_IMAGE_EXTENSIONS_BLOCK: ReadonlySet<string> = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.gif'])

// Keys pasted into an otherwise ordinary file, such as a run's saved config.
export const LINKED_CODE_SECRET_CONTENT_BLOCK = /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:sk-ant-[\w-]{20,}|sk-[A-Za-z0-9_-]{32,}|gh[pousr]_[A-Za-z0-9]{36,}|github_pat_\w{40,}|AKIA[0-9A-Z]{16}|hf_[A-Za-z0-9]{30,}|xox[baprs]-[\w-]{20,})/

/** Hidden files, and names that usually hold a secret. Never read, listed or opened. */
export function isBlockedLinkedCodeNameBlock(name: string): boolean {
  return name.startsWith('.')
    || /^(secrets?|credentials?|passwords?)(\.|$)/i.test(name)
    || /(^|[-_.])(tokens?|credentials?|secrets?)\.(json|txt|ya?ml|toml|ini|env)$/i.test(name)
    || /^(api[-_]?keys?|auth|tokens?)(\.(json|txt|ya?ml|toml|ini|env))?$/i.test(name)
    || /^service[-_]?account.*\.json$/i.test(name)
    || /^id_(rsa|dsa|ecdsa|ed25519)/i.test(name)
    || /\.(pem|key|p12|pfx|keystore|asc|env)$/i.test(name)
}

/** The way a file is being read: shown as text, read as a run's data, or as a picture. */
export type LinkedCodeReadKindBlock = 'text' | 'data' | 'image'

const extensionOf = (name: string) => {
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(dot).toLowerCase() : ''
}

/**
 * The parts of a path inside a code folder, or an error. The same refusals as
 * the desktop's `resolveLinkedPathBlock`, without the disk: no way up, no
 * absolute path, no hidden file and no likely secret anywhere along it.
 */
export function linkedCodePathPartsBlock(relPath: unknown): string[] {
  if (typeof relPath !== 'string' || relPath.includes('\0') || relPath.includes('\\') || relPath.startsWith('/')) {
    throw new Error('That path is not inside the linked folder.')
  }
  const parts = relPath.split('/').filter(part => part && part !== '.')
  if (parts.includes('..') || parts.some(isBlockedLinkedCodeNameBlock)) throw new Error('That path is not available.')
  return parts
}

/** Throws unless a file of this name and size may be read this way. Checked before anything is fetched. */
export function assertLinkedCodeReadableBlock(name: string, size: number, kind: LinkedCodeReadKindBlock): void {
  const base = name.toLowerCase()
  const extension = extensionOf(base)
  if (kind === 'text') {
    if (!LINKED_CODE_TEXT_EXTENSIONS_BLOCK.has(extension) && !LINKED_CODE_TEXT_NAMES_BLOCK.has(base)) throw new Error('This kind of file is not shown as text.')
    if (size > LINKED_CODE_MAX_TEXT_BYTES_BLOCK) throw new Error('This file is too large to show here.')
  } else if (kind === 'data') {
    if (!LINKED_CODE_DATA_EXTENSIONS_BLOCK.has(extension)) throw new Error('Only data files are read this way.')
    if (size > LINKED_CODE_MAX_DATA_BYTES_BLOCK) throw new Error('This file is too large to show here.')
  } else {
    if (!LINKED_CODE_IMAGE_EXTENSIONS_BLOCK.has(extension)) throw new Error('This kind of file cannot be read here.')
    if (size > LINKED_CODE_MAX_REMOTE_IMAGE_BYTES_BLOCK) throw new Error('That file cannot be read here.')
  }
}

/** A file's bytes as text, refused when it is binary or holds something that looks like a key. */
export function linkedCodeCheckedTextBlock(bytes: Uint8Array): string {
  if (bytes.includes(0)) throw new Error('This file is not text.')
  const text = new TextDecoder().decode(bytes)
  if (LINKED_CODE_SECRET_CONTENT_BLOCK.test(text)) throw new Error('This file looks like it holds a key, so it is not shown.')
  return text
}
