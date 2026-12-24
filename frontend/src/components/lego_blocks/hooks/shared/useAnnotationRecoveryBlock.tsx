// The strokes of a drawing that never reached its file, offered back when the drawing is opened.
// See docs/contracts/DURABILITY.md.

import { useEffect, useState, type JSX, type RefObject } from 'react'

import type { ExcalidrawCanvasApiBlock } from '@/services/lego_blocks/integrations/excalidrawIntegrationBlock'
import { readAllDraftsBlock, resolveDraftBlock } from '@/services/lego_blocks/integrations/noteDraftJournalStoreBlock'
import {
  applyExcalidrawDeltaBlock,
  isExcalidrawDeltaInFileBlock,
  type ExcalidrawElementLikeBlock,
  type ExcalidrawSceneDeltaBlock,
} from '@/services/lego_blocks/units/excalidrawSceneDeltaBlock'
import { parseExcalidrawSceneRawBlock } from '@/services/lego_blocks/units/excalidrawSceneReadBlock'
import { readMarkdownDocument } from '@/services/orchestrators/markdownDocumentsOrch'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { BannerBlock } from '@/components/lego_blocks/units/ui/StateBlock'

async function elementsInFileBlock(path: string): Promise<ExcalidrawElementLikeBlock[] | null> {
  const file = await readMarkdownDocument(path, { includeHash: false }).catch(() => null)
  return file && (parseExcalidrawSceneRawBlock(file.content)?.elements as ExcalidrawElementLikeBlock[] | undefined ?? null)
}

export function useAnnotationRecoveryBlock({ path, isExcalidrawDoc, apiRef, onRestored, onFailed }: {
  path: string
  isExcalidrawDoc: boolean
  apiRef: RefObject<ExcalidrawCanvasApiBlock | null>
  /** Its draft goes when a save has its strokes in the file. */
  onRestored: (draftId: string) => void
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
        const delta = JSON.parse(mine.content) as ExcalidrawSceneDeltaBlock
        // The app ended after the save and before the draft was forgotten: nothing to put back.
        const inFile = await elementsInFileBlock(path)
        if (inFile && isExcalidrawDeltaInFileBlock(inFile, delta)) { void resolveDraftBlock(mine.id); return }
        if (!cancelled) setRecoverableAnnotations({ id: mine.id, delta, updatedAt: mine.updatedAt })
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
    onRestored(recovery.id)
  }

  const discardAnnotations = () => {
    const recovery = recoverableAnnotations
    if (!recovery) return
    setRecoverableAnnotations(null)
    void resolveDraftBlock(recovery.id)
  }

  return recoverableAnnotations ? (
    <BannerBlock tone="warn" title="Unsaved annotations recovered">
      {recoverableAnnotations.delta.changed.length} element
      {recoverableAnnotations.delta.changed.length === 1 ? '' : 's'} from a session that ended
      before saving.{recoverableAnnotations.delta.removed === undefined && ' Restoring may bring back something you deleted.'}
      <div className="mt-2 flex gap-2">
        <Button type="button" size="sm" onClick={restoreAnnotations}>Restore them</Button>
        <Button type="button" variant="outline" destructive size="sm" onClick={discardAnnotations}>Discard</Button>
      </div>
    </BannerBlock>
  ) : null
}
