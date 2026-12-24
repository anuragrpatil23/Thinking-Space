import { StreamLanguage, type StreamParser } from '@codemirror/language'

import {
  LEAN_DECLARERS_BLOCK, LEAN_HOLES_BLOCK, LEAN_KEYWORDS_BLOCK, LEAN_LITERALS_BLOCK, LEAN_TACTICS_BLOCK,
} from '@/services/lego_blocks/units/leanTokensBlock'

// Lean 4 highlighting for the editor and the code-file view: a CM6 stream
// tokenizer. ```lean fences in rendered markdown use leanHighlightJsBlock.
// No Lean grammar package is worth a dependency, and a reader needs tokens,
// not elaboration: a goal view would mean running the Lean server, which is
// out of scope (nothing in a vault or code folder is ever launched).

const KEYWORD_SET_BLOCK = new Set(LEAN_KEYWORDS_BLOCK)
const TACTIC_SET_BLOCK = new Set(LEAN_TACTICS_BLOCK)
const LITERAL_SET_BLOCK = new Set(LEAN_LITERALS_BLOCK)
const HOLE_SET_BLOCK = new Set(LEAN_HOLES_BLOCK)

// Lean identifiers take any letter except λ Π Σ (which are syntax), subscripts,
// and the trailing marks ' ! ?. Dots join namespaces: `Nat.succ_le_iff`.
const IDENT_BLOCK = /^(?![λΠΣ])[\p{L}_][\p{L}\p{N}_'!?₀-₉ₐ-ₜ]*(?:\.(?![λΠΣ])[\p{L}_][\p{L}\p{N}_'!?₀-₉ₐ-ₜ]*)*/u
const OPERATOR_BLOCK = /^(?::=|->|<-|<->|=>|[→←↔↦∀∃∧∨¬≤≥≠≈≡∘×∈∉⊆⊂∪∩∑∏⁻¹•⬝▸⟨⟩⟪⟫‹›∣∤λΠΣ]|[+\-*/%^=<>|&$#~:]+)/u

interface LeanStreamStateBlock {
  /** Open `/- -/` comments; Lean block comments nest. */
  commentDepth: number
  /** The last keyword was a declarer, so the next name gets the definition style. */
  expectName: boolean
}

function readBlockCommentBlock(stream: Parameters<StreamParser<LeanStreamStateBlock>['token']>[0], state: LeanStreamStateBlock): string {
  while (!stream.eol()) {
    if (stream.match('/-')) state.commentDepth++
    else if (stream.match('-/')) {
      state.commentDepth--
      if (state.commentDepth === 0) break
    } else stream.next()
  }
  return 'comment'
}

export const leanStreamParserBlock: StreamParser<LeanStreamStateBlock> = {
  name: 'lean',
  startState: () => ({ commentDepth: 0, expectName: false }),
  copyState: (s) => ({ ...s }),
  token(stream, state) {
    if (state.commentDepth > 0) return readBlockCommentBlock(stream, state)
    if (stream.eatSpace()) return null

    if (stream.match('--')) {
      stream.skipToEnd()
      return 'comment'
    }
    if (stream.match('/-')) {
      state.commentDepth = 1
      return readBlockCommentBlock(stream, state)
    }
    if (stream.match(/^"(?:[^"\\]|\\.)*"?/)) return 'string'
    if (stream.match(/^'(?:\\.|[^'\\])'/)) return 'string'
    if (stream.match(/^(?:0x[0-9a-fA-F]+|0b[01]+|\d+(?:\.\d+)?(?:e[+-]?\d+)?)/)) return 'number'
    if (stream.match(/^@\[[^\]]*\]/)) return 'meta'
    if (stream.match(/^#[a-z_]+/)) return 'meta' // #eval, #check, #print

    const ident = stream.match(IDENT_BLOCK) as RegExpMatchArray | null
    if (ident) {
      const word = ident[0]
      if (KEYWORD_SET_BLOCK.has(word)) {
        state.expectName = LEAN_DECLARERS_BLOCK.has(word)
        return 'keyword'
      }
      const wasExpecting = state.expectName
      state.expectName = false
      if (wasExpecting) return 'def'
      if (HOLE_SET_BLOCK.has(word)) return 'invalid'
      if (LITERAL_SET_BLOCK.has(word)) return 'atom'
      if (TACTIC_SET_BLOCK.has(word)) return 'builtin'
      if (/^\p{Lu}/u.test(word)) return 'type'
      return 'variable'
    }
    state.expectName = false
    if (stream.match(OPERATOR_BLOCK)) return 'operator'
    stream.next()
    return null
  },
  languageData: {
    commentTokens: { line: '--', block: { open: '/-', close: '-/' } },
  },
}

export const leanLanguageBlock = StreamLanguage.define(leanStreamParserBlock)
