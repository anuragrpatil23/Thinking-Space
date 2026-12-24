import type { LanguageFn } from 'highlight.js'
import { LEAN_KEYWORDS_BLOCK, LEAN_LITERALS_BLOCK, LEAN_TACTICS_BLOCK } from './leanTokensBlock'

// Read-side twin of leanLanguageBlock: ```lean fences in rendered markdown.
// Kept apart from it so the viewer chunk never imports CodeMirror.

/** highlight.js grammar for ```lean fences in rendered markdown. */
export const leanHighlightJsLanguageBlock: LanguageFn = (hljs) => {
  const blockComment = hljs.COMMENT(/\/-/, /-\//, { contains: ['self'] })
  return {
    name: 'Lean',
    aliases: ['lean4'],
    keywords: {
      keyword: LEAN_KEYWORDS_BLOCK.join(' '),
      built_in: LEAN_TACTICS_BLOCK.filter((t) => /^[\w]+$/.test(t)).join(' '),
      literal: LEAN_LITERALS_BLOCK.join(' '),
    },
    contains: [
      hljs.COMMENT(/--/, /$/),
      blockComment,
      hljs.QUOTE_STRING_MODE,
      { className: 'number', begin: /\b(?:0x[0-9a-fA-F]+|0b[01]+|\d+(?:\.\d+)?)\b/ },
      { className: 'meta', begin: /@\[/, end: /\]/ },
      { className: 'meta', begin: /#[a-z_]+/ },
      { className: 'deletion', begin: /\b(?:sorry|admit)\b/ },
      {
        begin: [/\b(?:theorem|lemma|def|abbrev|instance|structure|class|inductive|axiom|opaque)/, /\s+/, /[^\s:({[]+/],
        beginScope: { 1: 'keyword', 3: 'title' },
      },
      { className: 'operator', begin: /[→←↔↦∀∃∧∨¬≤≥≠≈≡∘×∈∉⊆⊂∪∩∑∏⟨⟩λ]|:=/ },
    ],
  }
}
