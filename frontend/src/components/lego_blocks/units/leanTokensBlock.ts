// Lean 4 word lists, shared by the CM6 tokenizer (leanLanguageBlock) and the
// highlight.js grammar (leanHighlightJsBlock) so both surfaces agree. Pure data:
// importing it pulls in neither engine.

export const LEAN_KEYWORDS_BLOCK = [
  'theorem', 'lemma', 'def', 'example', 'abbrev', 'instance', 'structure', 'class',
  'inductive', 'coinductive', 'where', 'extends', 'deriving', 'namespace', 'section', 'end',
  'open', 'import', 'variable', 'universe', 'axiom', 'axioms', 'noncomputable', 'private',
  'protected', 'partial', 'unsafe', 'mutual', 'set_option', 'attribute', 'macro', 'syntax',
  'macro_rules', 'notation', 'infix', 'infixl', 'infixr', 'prefix', 'postfix', 'elab',
  'if', 'then', 'else', 'match', 'with', 'fun', 'let', 'have', 'show', 'from', 'by', 'do',
  'return', 'for', 'in', 'at', 'calc', 'suffices', 'obtain', 'using', 'termination_by',
  'decreasing_by', 'local', 'scoped', 'export', 'opaque', 'theory', 'omit', 'include',
]

export const LEAN_TACTICS_BLOCK = [
  'intro', 'intros', 'rintro', 'exact', 'apply', 'refine', 'rw', 'rewrite', 'rwa', 'simp',
  'simp_all', 'simpa', 'dsimp', 'omega', 'linarith', 'nlinarith', 'norm_num', 'ring', 'ring_nf',
  'field_simp', 'decide', 'rfl', 'constructor', 'cases', 'rcases', 'induction', 'case',
  'contradiction', 'exfalso', 'trivial', 'assumption', 'aesop', 'tauto', 'use', 'exists',
  'left', 'right', 'specialize', 'unfold', 'change', 'conv', 'ext', 'funext', 'congr',
  'positivity', 'gcongr', 'push_neg', 'by_contra', 'by_cases', 'split_ifs', 'split', 'first',
  'repeat', 'try', 'all_goals', 'any_goals', 'next', 'focus', 'done', 'exact?', 'apply?',
  'subst', 'symm', 'trans', 'calc', 'norm_cast', 'push_cast', 'exact_mod_cast', 'infer_instance',
]

export const LEAN_LITERALS_BLOCK = ['True', 'False', 'true', 'false', 'Prop', 'Type', 'Sort']
export const LEAN_HOLES_BLOCK = ['sorry', 'admit']

/** Keywords after which the next name is the thing being declared. */
export const LEAN_DECLARERS_BLOCK = new Set([
  'theorem', 'lemma', 'def', 'abbrev', 'instance', 'structure', 'class', 'inductive',
  'coinductive', 'axiom', 'opaque', 'namespace', 'section', 'end',
])
