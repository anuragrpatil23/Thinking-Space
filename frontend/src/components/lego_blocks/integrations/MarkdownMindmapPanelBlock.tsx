import { Suspense, useCallback, useEffect, useState, type ReactNode } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { Save, Workflow, X } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { useMindmapPreviewBlock } from '@/components/lego_blocks/hooks/shared/useMindmapPreviewBlock'
import { preloadableLazyBlock } from '@/components/lego_blocks/units/preloadableLazyBlock'
import InlineEditorBlock, { preloadInlineEditorBlock } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import type { MindmapPreviewData } from '@/services/orchestrators/mindmapBuilderOrch'
import { BannerBlock, EmptyStateBlock, LoadingStateBlock, StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import MarkdownMindmapSettingsBlock from './MarkdownMindmapSettingsBlock'

// The panel sits closed inside every note and every editor, so the canvas it
// draws with loads when it is opened.
const ExcalidrawDocumentBlock = preloadableLazyBlock(() => import('@/components/lego_blocks/integrations/ExcalidrawDocumentBlock'))

interface MarkdownMindmapPanelBlockProps {
  inputPath: string
  content: string
  open: boolean
}

/** The mindmap over a note: its settings, where it is saved, and the drawing, which can fill the window. */
export default function MarkdownMindmapPanelBlock({ inputPath, content, open }: MarkdownMindmapPanelBlockProps) {
  const trimmedPath = inputPath.trim()
  const path = /\.md$/i.test(trimmedPath) && !/\.excalidraw\.md$/i.test(trimmedPath) ? trimmedPath : null
  const isShown = open && path !== null
  const { options, setOptions, outputPath, setOutputPath, preview, isLoading, isSaving, error, message, save } = useMindmapPreviewBlock({ path, content, open })
  const [isPoppedOut, setIsPoppedOut] = useState(false)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const closePopOut = useCallback(() => setIsPoppedOut(false), [])

  useEffect(() => { preloadInlineEditorBlock() }, [])
  useEffect(() => {
    if (isShown) void ExcalidrawDocumentBlock.preload()
    else setIsPoppedOut(false)
  }, [isShown])

  if (!isShown) return null

  const statsLine = preview
    ? `${preview.sourceLines} lines • ${preview.headingCount} headings • ${preview.nodeCount} nodes • ${preview.connectionCount} links • build ${Math.round(preview.timingMs.build)} ms`
    : null
  const canvas = <MindmapCanvas preview={preview} isLoading={isLoading} />

  return (
    <>
      <div className="space-y-3 border-b border-border/30 bg-muted/[0.08] px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-reading leading-5 font-medium text-foreground">Mindmap Preview</div>
        </div>

        <div className="grid gap-2 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
          <Button
            type="button"
            onClick={() => setIsSettingsOpen(prev => !prev)}
            variant="outline"
          >
            <APP_ICONS.options />
            {isSettingsOpen ? 'Hide settings' : 'Show settings'}
          </Button>
          <InlineEditorBlock
            value={outputPath}
            onChange={setOutputPath}
            markdown={false}
            placeholder="Mindmap output path"
            ariaLabel="Mindmap output path"
            className="flex h-8 w-full min-w-0 items-center overflow-hidden rounded-md border border-border/60 bg-background px-3 text-label leading-4 text-foreground focus-within:border-ring"
          />
          <Button
            type="button"
            onClick={() => { void save() }}
            disabled={!isSaving && (isLoading || !outputPath.trim())}
            variant="outline" busy={isSaving}
          ><Save />Save mindmap</Button>
        </div>

        {isSettingsOpen && <MarkdownMindmapSettingsBlock options={options} setOptions={setOptions} />}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-label leading-4 text-muted-foreground">
            {statsLine ?? 'Build a preview, then pop out for a larger view.'}
          </div>
          <Button
            type="button"
            onClick={() => setIsPoppedOut(true)}
            disabled={!preview && !isLoading}
            variant="outline"
          >
            <APP_ICONS.expand />
            Pop out
          </Button>
        </div>

        <div className="relative h-[42vh] min-h-[280px] overflow-hidden rounded-md border border-border/60 bg-background">
          {canvas}
        </div>

        {error && (
          <BannerBlock tone="bad" title={error} />
        )}
        {message && (
          <BannerBlock tone="good" title={message} />
        )}
      </div>

      {isPoppedOut && <MindmapPopOut statsLine={statsLine} onClose={closePopOut}>{canvas}</MindmapPopOut>}
    </>
  )
}

function MindmapCanvas({ preview, isLoading }: { preview: MindmapPreviewData | null; isLoading: boolean }) {
  return (
    <>
      {preview && (
        <Suspense
          fallback={<LoadingStateBlock shape="pane" label="Drawing the mindmap" />}
        >
          <ExcalidrawDocumentBlock
            content={preview.sceneMarkdown}
            className="h-full"
          />
        </Suspense>
      )}
      {isLoading && (
        <div className={`absolute inset-0 flex items-center justify-center ${preview ? 'bg-background/50 backdrop-blur-[1px]' : ''}`}>
          {preview
            ? <StateLineBlock kind="waiting" inline>Drawing the mindmap again</StateLineBlock>
            : <LoadingStateBlock shape="pane" label="Drawing the mindmap" />}
        </div>
      )}
      {!isLoading && !preview && (
        <EmptyStateBlock fill compact icon={Workflow} title="No mindmap yet" description="It is drawn from the note's headings and lists." />
      )}
    </>
  )
}

/** The drawing over the whole window. Escape closes it. */
function MindmapPopOut({ statsLine, onClose, children }: { statsLine: string | null; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose])
  return (
    <div className="fixed inset-2 z-[70] sm:inset-4">
      <div
        className="absolute inset-0 rounded-xl bg-black/45 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <div className="relative flex h-full flex-col overflow-hidden rounded-xl border border-border/70 bg-background shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-border/60 px-3 py-2">
          <div className="min-w-0">
            <div className="truncate text-reading leading-5 font-medium text-foreground">Mindmap Preview (Pop-out)</div>
            <div className="truncate text-label leading-4 text-muted-foreground">{statsLine ?? 'Previewing current markdown content'}</div>
          </div>
          <Button
            type="button"
            onClick={onClose}
            variant="outline"
          >
            <X />
            Close
          </Button>
        </div>
        <div className="min-h-0 flex-1 p-2">
          <div className="relative h-full overflow-hidden rounded-md border border-border/60 bg-background">
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
