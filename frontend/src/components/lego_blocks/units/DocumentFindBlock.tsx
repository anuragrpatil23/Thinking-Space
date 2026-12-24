import { useEffect, useRef, useState } from 'react'
import NoteFindBarBlock from '@/components/lego_blocks/units/NoteFindBarBlock'
import type { DocumentFindControlBlock } from '@/components/lego_blocks/hooks/shared/useDocumentFindBlock'
import {
  findNeedleBlock,
  startDocumentFindBlock,
  type DocumentFindSpotBlock,
  type DocumentFindStateBlock,
} from '@/services/lego_blocks/units/documentFindBlock'

/** What a format gives to be searched: its parts (pages, chapters), read one at a time. */
export interface DocumentFindSourceBlock {
  parts: () => number
  /** The part being read when the search starts, from 0. */
  startPart: () => number
  read: (part: number, needle: string) => Promise<{ count: number; hasText: boolean }>
  /** Goes to a spot and lights it, and every other one in sight. */
  show: (spot: DocumentFindSpotBlock, needle: string) => void
  /** Puts out every light. */
  clear: () => void
}

const TYPING_PAUSE_MS_BLOCK = 200

/* The find bar of the PDF and EPUB readers. The search lives here and not in
   the reader, whose hundreds of pages would be rendered again for every few
   pages read. */
export default function DocumentFindBlock({ control, source, top }: {
  control: DocumentFindControlBlock
  source: DocumentFindSourceBlock
  top: string
}) {
  const [typed, setTyped] = useState('')
  const [state, setState] = useState<DocumentFindStateBlock | null>(null)
  const needle = findNeedleBlock(typed)
  const sourceRef = useRef(source)
  sourceRef.current = source
  /* Every word is looked for from where the reader was, not from the last find. */
  const [startPart] = useState(() => source.startPart())
  const { stepRef } = control

  useEffect(() => {
    setState(null)
    if (!needle) return
    let run: ReturnType<typeof startDocumentFindBlock> | null = null
    const timer = window.setTimeout(() => {
      run = startDocumentFindBlock({
        parts: sourceRef.current.parts(),
        startPart,
        read: (part) => sourceRef.current.read(part, needle),
        onChange: setState,
        onShow: (spot) => sourceRef.current.show(spot, needle),
      })
      stepRef.current = run.step
    }, TYPING_PAUSE_MS_BLOCK)
    return () => {
      window.clearTimeout(timer)
      run?.stop()
      stepRef.current = null
      sourceRef.current.clear()
    }
  }, [needle, startPart, stepRef])

  const nothingToRead = state?.done && !state.hasText
  return (
    <div className="pointer-events-none absolute inset-x-2 z-30 flex flex-col items-end gap-1.5" style={{ top }}>
      <NoteFindBarBlock
        value={typed}
        onChange={setTyped}
        /* Until something is found, "…"; then the count grows as pages are read. */
        count={state && (state.done || state.total > 0) ? state.total : null}
        current={state?.position ?? -1}
        onStep={(direction) => stepRef.current?.(direction)}
        onClose={control.close}
        focusKey={control.asked}
        placeholder="Find in document"
        className="pointer-events-auto max-w-full"
      />
      {nothingToRead && (
        <p role="status" className="ltm-popover pointer-events-auto max-w-72 rounded-control px-3 py-2 text-label leading-4 text-muted-foreground">
          There are no words to find in this document. Its pages are pictures, as in a scan.
        </p>
      )}
    </div>
  )
}
