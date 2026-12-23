import { EditorState, Transaction, type Extension } from '@codemirror/state'
import { ExternalChange } from '@uiw/react-codemirror'
import { smallestChangeBlock } from '@/components/lego_blocks/units/smallestChangeBlock'

/** `@uiw/react-codemirror` gives a new `value` (the file changed elsewhere, a draft came back)
 *  by replacing the whole text, which throws the cursor to an end of the note and scrolls it.
 *  Only what differs is replaced, so the cursor stays on its word. */
export const keepPlaceOnNewValueBlock: Extension = EditorState.transactionFilter.of((tr) => {
  const { doc } = tr.startState
  if (!tr.annotation(ExternalChange) || !tr.docChanged || doc.length === 0) return tr
  const change = smallestChangeBlock(doc.toString(), tr.newDoc.toString())
  return {
    changes: change,
    effects: tr.effects,
    scrollIntoView: tr.scrollIntoView,
    annotations: [ExternalChange.of(true), Transaction.addToHistory.of(tr.annotation(Transaction.addToHistory) ?? true)],
  }
})
