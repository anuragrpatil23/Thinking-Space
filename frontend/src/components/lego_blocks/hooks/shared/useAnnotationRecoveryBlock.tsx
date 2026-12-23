// The strokes of a drawing that never reached its file, offered back when the drawing is opened.
// See docs/contracts/DURABILITY.md.

import { useEffect, useState, type JSX, type RefObject } from 'react'

import type { ExcalidrawCanvasApiBlock } from '@/services/lego_blocks/integrations/excalidrawIntegrationBlock'
import { readAllDraftsBlock, resolveDraftBlock } from '@/services/lego_blocks/integrations/noteDraftJournalStoreBlock'
import {
  applyExcalidrawDeltaBlock,
  type ExcalidrawElementLikeBlock,
  type ExcalidrawSceneDeltaBlock,
} from '@/services/lego_blocks/units/excalidrawSceneDeltaBlock'

export function useAnnotationRecoveryBlock({ path, isExcalidrawDoc, apiRef, onRestored, onFailed }: {
  path: string
  isExcalidrawDoc: boolean
  apiRef: RefObject<ExcalidrawCanvasApiBlock | null>
  onRestored: () => void
  onFailed: (message: string) => void
}): JSX.Element | null {
  // Annotations from a session that ended badly. Looked for once per document,
  // and only offered — never applied on its own. Silently mutating someone's
  // drawing on open would be its own kind of loss.
  const [recoverableAnnotations, setRecoverableAnnotations] = useState<
    { id: string; delta: ExcalidrawSceneDeltaBlock; updatedAt: string } | null
  >(null)

  useEffect(() => {
    if (!isExcalidrawDoc) { setRecoverableAnnotations(null); return }
    let cancelled = false
    void (async () => {
      const drafts = await readAllDraftsBlock().catch(() => [])
      if (cancelled) return
      const mine = drafts
        .filter(d => d.kind === 'excalidraw-delta' && d.targetPath === path)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
      if (!mine) { setRecoverableAnnotations(null); return }
      try {
        setRecoverableAnnotations({
          id: mine.id,
          delta: JSON.parse(mine.content) as ExcalidrawSceneDeltaBlock,
          updatedAt: mine.updatedAt,
        })
      } catch {
        // Unparseable delta — nothing to offer, and nothing to be gained by
        // putting a broken banner in front of the drawing.
        setRecoverableAnnotations(null)
      }
    })()
    return () => { cancelled = true }
  }, [isExcalidrawDoc, path])

  const restoreAnnotations = () => {
    const recovery = recoverableAnnotations
    const api = apiRef.current
    if (!recovery || !api) return
    const baseline = api.getSceneElementsBlock() as unknown as ExcalidrawElementLikeBlock[]
    const restored = applyExcalidrawDeltaBlock(baseline, recovery.delta)
    if (!api.replaceSceneElementsBlock(restored)) {
      onFailed('Could not restore the annotations into this canvas.')
      return
    }
    setRecoverableAnnotations(null)
    onRestored()
  }

  const discardAnnotations = () => {
    const recovery = recoverableAnnotations
    if (!recovery) return
    setRecoverableAnnotations(null)
    void resolveDraftBlock(recovery.id)
  }

  return recoverableAnnotations ? (
    <div className="rounded-lg border border-warning-vivid/30 bg-warning-vivid/10 px-3 py-2 text-sm text-warning-strong">
      <div className="font-medium">Unsaved annotations recovered</div>
      <div className="mt-0.5 text-xs opacity-80">
        {recoverableAnnotations.delta.changed.length} element
        {recoverableAnnotations.delta.changed.length === 1 ? '' : 's'} from a session that ended
        before saving.
      </div>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={restoreAnnotations}
          className="rounded-md bg-warning-solid px-2.5 py-1 text-xs font-medium text-white hover:bg-warning-solid/90"
        >
          Restore them
        </button>
        <button
          type="button"
          onClick={discardAnnotations}
          className="rounded-md px-2.5 py-1 text-xs font-medium hover:bg-warning-vivid/20"
        >
          Discard
        </button>
      </div>
    </div>
  ) : null
}
