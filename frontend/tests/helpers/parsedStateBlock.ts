import { EditorState, type EditorStateConfig } from '@codemirror/state'
import { ensureSyntaxTree } from '@codemirror/language'

/**
 * An editor state whose whole text is parsed. The first parse stops after 20 ms,
 * which a busy Mac uses up, and `ensureSyntaxTree` finishes it without telling the
 * state it was given: only the next state takes the finished tree.
 */
export function parsedStateBlock(config: EditorStateConfig): EditorState {
  const state = EditorState.create(config)
  if (!ensureSyntaxTree(state, state.doc.length, 5000)) throw new Error('The text was not parsed to its end.')
  return state.update({}).state
}
