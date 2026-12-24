import type { Extension } from '@codemirror/state'
import type { Language } from '@codemirror/language'
import { insertNewlineContinueMarkupCommand, markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { Prec } from '@codemirror/state'
import { keymap } from '@codemirror/view'
import {
  javascript,
  javascriptLanguage,
  jsxLanguage,
  tsxLanguage,
  typescriptLanguage,
} from '@codemirror/lang-javascript'
import { html, htmlLanguage } from '@codemirror/lang-html'
import { css, cssLanguage } from '@codemirror/lang-css'
import { python, pythonLanguage } from '@codemirror/lang-python'
import { json, jsonLanguage } from '@codemirror/lang-json'
import { yaml, yamlLanguage } from '@codemirror/lang-yaml'
import { leanLanguageBlock } from './leanLanguageBlock'
import { editorLanguageKindBlock, type EditorLanguageKindBlock } from './editorLanguageKindBlock'

// File-type detection for the shared CM6 editor: one engine, per-language
// grammar. Markdown files get the markdown grammar plus the live-preview
// decorations (gated by kind === 'markdown' at the wiring site); code files
// get real syntax highlighting and no markdown decorations; unknown text
// stays plain. First layer of the file-type → profile → preference cascade.

/** Fence-info word -> grammar, for code blocks *inside* markdown notes.
 *
 *  `markdown()` with no options parses a fenced block as one flat `FencedCode`
 *  token — the ```` ```python ```` label is read by nobody. These are the same
 *  grammar packs the whole-file cases below already use, so wiring them in here
 *  costs no extra bundle: the packs are in the editor chunk either way.
 *
 *  Deliberately NOT `@codemirror/language-data`, which would give ~150
 *  languages behind a lazy loader. That trades a synchronous, already-paid-for
 *  set for a dynamic import inside the typing path, and the seven languages
 *  here cover what actually gets pasted into these notes. A ```` ```rust ````
 *  block stays plain — that is the honest ceiling without a new dependency. */
const FENCED_CODE_LANGUAGES_BLOCK: Record<string, Language> = {
  javascript: javascriptLanguage,
  js: javascriptLanguage,
  mjs: javascriptLanguage,
  cjs: javascriptLanguage,
  node: javascriptLanguage,
  jsx: jsxLanguage,
  typescript: typescriptLanguage,
  ts: typescriptLanguage,
  tsx: tsxLanguage,
  python: pythonLanguage,
  py: pythonLanguage,
  json: jsonLanguage,
  jsonc: jsonLanguage,
  yaml: yamlLanguage,
  yml: yamlLanguage,
  html: htmlLanguage,
  htm: htmlLanguage,
  xml: htmlLanguage,
  css: cssLanguage,
  lean: leanLanguageBlock,
  lean4: leanLanguageBlock,
}

/** CM6 hands us the whole info string, which can carry more than a name —
 *  ```` ```ts title="x" ```` is common. Only the first word names the language. */
export function resolveFencedCodeLanguageBlock(info: string): Language | null {
  const name = info.trim().split(/\s+/)[0]?.toLowerCase() ?? ''
  if (!name) return null
  return FENCED_CODE_LANGUAGES_BLOCK[name] ?? null
}

export interface EditorLanguageBlock {
  kind: EditorLanguageKindBlock
  /** Stable identity for memoization — same id, same extension set. */
  id: string
  extension: Extension
}

/** Enter on an empty item leaves the list. The package's own Enter does so from the third item on,
 *  and on the second one puts a blank line in the list instead. */
const CONTINUE_LIST_BLOCK = Prec.high(keymap.of([{ key: 'Enter', run: insertNewlineContinueMarkupCommand({ nonTightLists: false }) }]))

/** Struck words, tables and bare addresses are read as the reading view reads them; H~2~O, x^2^ and :smile: are not, there either. */
const NOT_IN_NOTES_BLOCK = { remove: ['Subscript', 'Superscript', 'Emoji'] }

function grammarForBlock(id: string, ext: string): Extension {
  switch (id) {
    case 'markdown':
      return [CONTINUE_LIST_BLOCK, markdown({ base: markdownLanguage, extensions: NOT_IN_NOTES_BLOCK, codeLanguages: resolveFencedCodeLanguageBlock })]
    case 'javascript':
      return javascript({ jsx: ext === 'jsx' })
    case 'typescript':
      return javascript({ typescript: true, jsx: ext === 'tsx' })
    case 'python':
      return python()
    case 'json':
      return json()
    case 'yaml':
      return yaml()
    case 'html':
      return html()
    case 'css':
      return css()
    case 'lean':
      return leanLanguageBlock
    default:
      return []
  }
}

export function resolveEditorLanguageBlock(path: string | null | undefined): EditorLanguageBlock {
  const { kind, id, ext } = editorLanguageKindBlock(path)
  return { kind, id, extension: grammarForBlock(id, ext) }
}
