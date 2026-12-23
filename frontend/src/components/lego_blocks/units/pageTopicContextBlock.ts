import { createContext } from 'react'

/**
 * What opens a topic a live page asks for by name (pageTopicRequestBlock).
 * Only the Textbooks tab gives one: round its own live pages, and to the sheet
 * a file it opens is shown in. Without it no page is heard (SECURITY.md).
 */
export const PageTopicContext = createContext<((name: string) => void) | undefined>(undefined)
