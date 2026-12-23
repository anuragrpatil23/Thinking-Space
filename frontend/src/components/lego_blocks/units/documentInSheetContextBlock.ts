import { createContext } from 'react'

/** True round a document that lies over a page in the sheet at the right (MarkdownViewerOrch), not in the Explorer. */
export const DocumentInSheetContext = createContext(false)
