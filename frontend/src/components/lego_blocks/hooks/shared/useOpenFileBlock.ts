// What is known of the text file that is open: its text as read, what is typed
// over it, which version on disk that was, and how its last read and save went.
//
// Loading (useDocumentLoadBlock) and saving both set these, which is why they
// stand here and in neither. Nothing here acts by itself.

import { useState } from 'react'

import type { MarkdownDocumentConflictError } from '@/services/orchestrators/markdownDocumentsOrch'

export function useOpenFileBlock() {
  /** The text the file holds, as far as this page knows. Null until it is read. */
  const [content, setContent] = useState<string | null>(null)
  /** The text in the editor. Empty for a drawing, whose changes are on its canvas. */
  const [draft, setDraft] = useState('')
  const [baseMtime, setBaseMtime] = useState<number | null>(null)
  const [baseCtime, setBaseCtime] = useState<number | null>(null)
  const [baseHash, setBaseHash] = useState<string | null>(null)
  const [sizeBytes, setSizeBytes] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [autoSaving, setAutoSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  /** Set while the file holds another text than the one that was opened: nothing is saved until the person chooses. */
  const [conflict, setConflict] = useState<MarkdownDocumentConflictError | null>(null)
  /** For the hover on the status line. */
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null)

  return {
    content, setContent, draft, setDraft, baseMtime, setBaseMtime, baseCtime, setBaseCtime, baseHash, setBaseHash, sizeBytes, setSizeBytes,
    loading, setLoading, error, setError, saving, setSaving, autoSaving, setAutoSaving,
    saveError, setSaveError, conflict, setConflict, lastSavedAt, setLastSavedAt,
  }
}

export type OpenFileBlock = ReturnType<typeof useOpenFileBlock>
