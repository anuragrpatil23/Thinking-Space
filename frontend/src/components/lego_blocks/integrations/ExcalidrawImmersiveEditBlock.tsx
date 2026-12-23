import { Button } from '@/components/lego_blocks/units/ui/button'
import { type Dispatch, type SetStateAction } from 'react'
import { Minimize2 } from 'lucide-react'
import { SaveStatusBlock } from '@/components/lego_blocks/units/SaveStatusBlock'
import { type SaveStatusKindBlock } from '@/services/lego_blocks/units/saveLocationBlock'
import { type ParsedExcalidrawScene } from '@/services/lego_blocks/units/excalidrawSceneReadBlock'
import { type ExcalidrawCanvasApiBlock } from '@/services/lego_blocks/integrations/excalidrawIntegrationBlock'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/lego_blocks/units/ui/tooltip'
import { type CanvasSamplersBlock } from '@/components/lego_blocks/hooks/shared/useReadingAttentionBlock'
import { ExcalidrawDocumentBlock } from '@/components/lego_blocks/integrations/ExcalidrawDocumentLoaderBlock'

/** An Excalidraw drawing edited full screen. Moved out of MarkdownDocumentBlock.tsx unchanged (2026-12-18). */
export default function ExcalidrawImmersiveEditBlock({
  annotationRecoveryBlock,
  excalidrawEditorContent,
  filename,
  finishEditing,
  handleCanvasViewportSampler,
  handleExcalidrawApiChange,
  handleExcalidrawSceneChange,
  isElectronSurface,
  isIosSurface,
  lastSavedAt,
  openLinkedPath,
  path,
  saveStatus,
  saving,
  setExcalidrawImmersive,
}: {
  annotationRecoveryBlock: JSX.Element | null
  excalidrawEditorContent: string
  filename: string
  finishEditing: () => Promise<void>
  handleCanvasViewportSampler: (samplers: CanvasSamplersBlock | null) => void
  handleExcalidrawApiChange: (api: ExcalidrawCanvasApiBlock | null) => void
  handleExcalidrawSceneChange: (scene: ParsedExcalidrawScene) => void
  isElectronSurface: boolean
  isIosSurface: boolean
  lastSavedAt: number | null
  openLinkedPath: ((path: string) => void) | undefined
  path: string
  saveStatus: SaveStatusKindBlock
  saving: boolean
  setExcalidrawImmersive: Dispatch<SetStateAction<boolean>>
}) {
  return (
    <>
    <div className="fixed inset-0 z-[70] flex flex-col bg-background">
      <div
        className="relative z-20 flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/40 bg-background/95 px-3 py-2 backdrop-blur"
        style={{
          paddingTop: isElectronSurface ? '2.25rem' : isIosSurface ? 'calc(var(--ltm-safe-top, 0px) + 0.5rem)' : '0.5rem',
          ...isElectronSurface && { WebkitAppRegion: 'drag' } as React.CSSProperties,
        }}
      >
        <div className="min-w-0 flex flex-1 items-center gap-2">
          <span className="truncate text-sm font-medium text-foreground" title={filename}>
            {filename}
          </span>
        </div>
        <TooltipProvider delayDuration={200}>
          <div className="flex shrink-0 items-center gap-1" style={isElectronSurface ? { WebkitAppRegion: 'no-drag' } as React.CSSProperties : undefined}>
            <SaveStatusBlock status={saveStatus} savedAt={lastSavedAt} />

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setExcalidrawImmersive(false)}
                  className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  aria-label="Exit focus mode"
                >
                  <Minimize2 className="h-4 w-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Exit focus mode</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="accent"
                  size="sm"
                  onClick={() => { void finishEditing() }}
                  disabled={saving}
                >
                  Done
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Save and stop editing</TooltipContent>
            </Tooltip>
          </div>
        </TooltipProvider>
      </div>
      {annotationRecoveryBlock && (
        <div className="shrink-0 px-3 pb-2">{annotationRecoveryBlock}</div>
      )}
      <div className="min-h-0 flex-1">
        <ExcalidrawDocumentBlock
          content={excalidrawEditorContent}
          editable
          onSceneChange={handleExcalidrawSceneChange}
          onApiChange={handleExcalidrawApiChange}
          filePath={path}
          onOpenPath={openLinkedPath}
          onViewportSamplerChange={handleCanvasViewportSampler}
          className="h-full"
        />
      </div>
    </div>
    </>
  )
}
