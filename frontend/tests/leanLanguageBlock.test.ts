import { describe, expect, it } from 'vitest'
import { StringStream } from '@codemirror/language'
import { createLowlight } from 'lowlight'
import { leanStreamParserBlock } from '@/components/lego_blocks/units/leanLanguageBlock'
import { leanHighlightJsLanguageBlock } from '@/components/lego_blocks/units/leanHighlightJsBlock'
import {
  resolveEditorLanguageBlock,
  resolveFencedCodeLanguageBlock,
} from '@/components/lego_blocks/units/editorLanguageBlock'

/** [text, style] pairs for each line, state carried across lines like CM6 does. */
function tokenize(source: string): Array<[string, string | null]> {
  const state = leanStreamParserBlock.startState!(2)
  const out: Array<[string, string | null]> = []
  for (const line of source.split('\n')) {
    const stream = new StringStream(line, 2, 2)
    while (!stream.eol()) {
      const style = leanStreamParserBlock.token(stream, state)
      const text = stream.current()
      if (text.trim()) out.push([text, style])
      stream.start = stream.pos
    }
  }
  return out
}

const styleOf = (tokens: Array<[string, string | null]>, text: string) =>
  tokens.find(([t]) => t === text)?.[1]

describe('lean stream tokenizer', () => {
  const tokens = tokenize([
    'import Mathlib.Data.Nat.Basic',
    '/- outer /- nested -/ still comment -/',
    '@[simp] theorem add_zero\' (n : Nat) : n + 0 = n := by',
    '  simp -- done',
    'def h₁ : Prop := sorry',
    '#eval "hi"',
  ].join('\n'))

  it('styles declarations, keywords, tactics and holes', () => {
    expect(styleOf(tokens, 'import')).toBe('keyword')
    expect(styleOf(tokens, 'theorem')).toBe('keyword')
    expect(styleOf(tokens, "add_zero'")).toBe('def')
    expect(styleOf(tokens, 'h₁')).toBe('def')
    expect(styleOf(tokens, 'simp')).toBe('builtin')
    expect(styleOf(tokens, 'sorry')).toBe('invalid')
    expect(styleOf(tokens, 'Prop')).toBe('atom')
    expect(styleOf(tokens, 'Nat')).toBe('type')
    expect(styleOf(tokens, 'Mathlib.Data.Nat.Basic')).toBe('type')
  })

  it('treats nested block comments as one comment', () => {
    expect(tokens.some(([t, s]) => t.includes('still comment') && s === 'comment')).toBe(true)
    expect(styleOf(tokens, 'still')).toBeUndefined()
  })

  it('styles line comments, attributes, commands, strings, numbers and operators', () => {
    expect(styleOf(tokens, '-- done')).toBe('comment')
    expect(styleOf(tokens, '@[simp]')).toBe('meta')
    expect(styleOf(tokens, '#eval')).toBe('meta')
    expect(styleOf(tokens, '"hi"')).toBe('string')
    expect(styleOf(tokens, '0')).toBe('number')
    expect(styleOf(tokens, ':=')).toBe('operator')
  })

  it('carries an open block comment across lines', () => {
    const multi = tokenize('/- start\ntheorem inside\n-/ theorem outside')
    expect(styleOf(multi, 'theorem inside')).toBe('comment')
    expect(styleOf(multi, 'theorem')).toBe('keyword')
  })

  it('keeps λ out of identifiers', () => {
    expect(styleOf(tokenize('λx'), 'λ')).toBe('operator')
  })
})

describe('lean wiring', () => {
  it('opens .lean files as code with the lean grammar', () => {
    const lang = resolveEditorLanguageBlock('proofs/Basic.lean')
    expect(lang.kind).toBe('code')
    expect(lang.id).toBe('lean')
  })

  it('highlights ```lean and ```lean4 fences in the editor', () => {
    expect(resolveFencedCodeLanguageBlock('lean')).not.toBeNull()
    expect(resolveFencedCodeLanguageBlock('lean4')).toBe(resolveFencedCodeLanguageBlock('lean'))
  })

  it('highlights ```lean fences in rendered markdown', () => {
    const lowlight = createLowlight({ lean: leanHighlightJsLanguageBlock })
    const html = JSON.stringify(lowlight.highlight('lean', 'theorem foo : True := by simp -- x\n/- a /- b -/ c -/'))
    expect(html).toContain('hljs-keyword')
    expect(html).toContain('hljs-title')
    expect(html).toContain('hljs-built_in')
    expect(html).toContain('hljs-comment')
  })
})
