// What a file is to the editor, from its name alone. Split from
// `editorLanguageBlock`, which carries every grammar, so the reader can ask "is
// this code?" without loading CodeMirror to show a note.

export type EditorLanguageKindBlock = 'markdown' | 'code' | 'plain'

const CODE_LANGUAGE_IDS_BLOCK = new Map([
  ['js', 'javascript'],
  ['mjs', 'javascript'],
  ['cjs', 'javascript'],
  ['jsx', 'javascript'],
  ['ts', 'typescript'],
  ['mts', 'typescript'],
  ['cts', 'typescript'],
  ['tsx', 'typescript'],
  ['py', 'python'],
  ['json', 'json'],
  ['yml', 'yaml'],
  ['yaml', 'yaml'],
  ['html', 'html'],
  ['htm', 'html'],
  ['css', 'css'],
  ['lean', 'lean'],
  // Recognized as code (monospace, no markdown decorations) but no grammar
  // pack shipped for them yet — plain highlighting.
  ['sh', 'plain-code-sh'],
  ['bash', 'plain-code-bash'],
  ['zsh', 'plain-code-zsh'],
  ['toml', 'plain-code-toml'],
  ['sql', 'plain-code-sql'],
])

function extensionOfPathBlock(path: string): string {
  const filename = path.slice(path.lastIndexOf('/') + 1)
  const dot = filename.lastIndexOf('.')
  if (dot <= 0) return ''
  return filename.slice(dot + 1).toLowerCase()
}

export function editorLanguageKindBlock(path: string | null | undefined): {
  kind: EditorLanguageKindBlock
  /** Stable identity for memoization — same id, same extension set. */
  id: string
  /** Lowercase file extension, '' when there is none. */
  ext: string
} {
  const ext = extensionOfPathBlock(path ?? '')
  if (ext === 'md' || ext === 'markdown' || ext === '') return { kind: 'markdown', id: 'markdown', ext }
  const codeId = CODE_LANGUAGE_IDS_BLOCK.get(ext)
  if (codeId) return { kind: 'code', id: codeId, ext }
  return { kind: 'plain', id: 'plain', ext }
}
