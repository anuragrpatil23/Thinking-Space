import { useCallback, useRef } from 'react'
import { useDocumentStageBlock } from '@/components/lego_blocks/hooks/shared/useDocumentStageBlock'
import { usePhoneFilesPlaceBlock } from '@/components/lego_blocks/hooks/shared/usePhoneFilesPlaceBlock'

/** The document stage and the iPhone's place in the files, which need each other: a file slides in over the folders gone into, and while it covers them Back is the file's. */
export function usePhoneFilesStageBlock({ onPhone, routeOverride }: { onPhone: boolean; routeOverride?: string }) {
  const stepsRef = useRef<() => string[]>(() => [])
  const stage = useDocumentStageBlock({ onPhone, phoneSteps: useCallback(() => stepsRef.current(), []), routeOverride })
  const documentOpen = Boolean(stage.file || stage.notebook || stage.ruledNotebook)
  const phonePlace = usePhoneFilesPlaceBlock(onPhone, documentOpen)
  stepsRef.current = phonePlace.steps
  return { stage, documentOpen, phonePlace }
}
