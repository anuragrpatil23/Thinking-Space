import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react'
import { Palette } from 'lucide-react'
import { useDrawingBehindBlock } from '@/components/lego_blocks/hooks/shared/useDrawingBehindBlock'
import { useLetPicturesGoBlock } from '@/components/lego_blocks/hooks/units/useLetPicturesGoBlock'
import { useExcalidrawMapBlock } from '@/components/lego_blocks/hooks/shared/useExcalidrawMapBlock'
import { useDrawingBelowToolsBlock } from '@/components/lego_blocks/hooks/shared/useDrawingBelowToolsBlock'
import { useExcalidrawOpeningViewBlock } from '@/components/lego_blocks/hooks/shared/useExcalidrawOpeningViewBlock'
import { useExcalidrawPensBlock } from '@/components/lego_blocks/hooks/shared/useExcalidrawPensBlock'
import { useExcalidrawSceneChangesBlock } from '@/components/lego_blocks/hooks/shared/useExcalidrawSceneChangesBlock'
import {
  useExcalidrawViewportSamplerBlock,
  type ExcalidrawViewportSamplersBlock,
} from '@/components/lego_blocks/hooks/shared/useExcalidrawViewportSamplerBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import ExcalidrawMiniMapBlock, { MINIMAP_SIZE } from '@/components/lego_blocks/integrations/ExcalidrawMiniMapBlock'
import ExcalidrawPenPaletteBlock from '@/components/lego_blocks/integrations/ExcalidrawPenPaletteBlock'
import { ExcalidrawViewToolsBlock } from '@/components/lego_blocks/integrations/ExcalidrawViewToolsBlock'
import { DocumentFailedBlock } from '@/components/lego_blocks/units/DocumentStateBlock'
import { useUIThemeBlock } from '@/components/lego_blocks/units/UIThemeBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { cn } from '@/lib/utils'
import { parseExcalidrawScene, type ParsedExcalidrawScene } from '@/services/lego_blocks/integrations/excalidrawFileBlock'
import {
  buildExcalidrawInitialDataBlock,
  createExcalidrawCanvasApiBlock,
  type ExcalidrawCanvasApiBlock,
} from '@/services/lego_blocks/integrations/excalidrawIntegrationBlock'
import {
  analyzeScene,
  EMPTY_SCENE_ANALYSIS,
  LARGE_SCENE_ELEMENT_THRESHOLD,
  parseSceneWithCache,
  type SceneAnalysis,
} from '@/services/lego_blocks/integrations/excalidrawSceneAnalysisBlock'
import {
  COMPACT_VIEW_MIN_ZOOM,
  isObjectLike,
  nowMs,
  readActiveToolType,
  scheduleDeferredWork,
  sceneKeepsOwnViewBlock,
} from '@/services/lego_blocks/integrations/excalidrawViewportBlock'
import {
  isThinkingSpaceWikilinkHrefBlock,
  parseThinkingSpaceWikilinkHrefBlock,
} from '@/services/lego_blocks/units/obsidianWikilinkBlock'
import { resolveWikilinkTargetOrch } from '@/services/orchestrators/obsidianLinkOrch'

declare global {
  interface Window {
    EXCALIDRAW_ASSET_PATH?: string | string[]
  }
}

const ExcalidrawCanvas = lazy(async () => {
  window.EXCALIDRAW_ASSET_PATH ??= import.meta.env.BASE_URL || '/'
  await import('@excalidraw/excalidraw/index.css')
  const mod = await import('@excalidraw/excalidraw')
  return { default: mod.Excalidraw }
})

type CanvasPropsBlock = ComponentProps<typeof ExcalidrawCanvas>

const EDITING_UI_BLOCK: CanvasPropsBlock['UIOptions'] = {
  canvasActions: { loadScene: false, saveToActiveFile: false, toggleTheme: false },
}
const READING_UI_BLOCK: CanvasPropsBlock['UIOptions'] = {
  canvasActions: {
    clearCanvas: false,
    export: false,
    loadScene: false,
    saveAsImage: false,
    saveToActiveFile: false,
    changeViewBackgroundColor: false,
    toggleTheme: false,
  },
}

interface ExcalidrawDocumentBlockProps {
  content: string
  editable?: boolean
  onSceneChange?: (scene: ParsedExcalidrawScene) => void
  onApiChange?: (api: ExcalidrawCanvasApiBlock | null) => void
  filePath?: string
  onOpenPath?: (path: string) => void
  /** Publishes a reader for the canvas viewport in world coordinates, so
   *  reading attention can record *where* on the canvas it went. Called with
   *  null on unmount. See canvasAttentionBlock. */
  onViewportSamplerChange?: (sampler: ExcalidrawViewportSamplersBlock | null) => void
  /** Where Find stands while the drawing is read: the header's row. */
  toolsHost?: HTMLElement | null
  className?: string
}

/** An Excalidraw drawing, read or edited. */
export default function ExcalidrawDocumentBlock(props: ExcalidrawDocumentBlockProps) {
  const { content } = props
  const { scene, parseMs } = useMemo(() => {
    const started = nowMs()
    const parsed = parseSceneWithCache(content, parseExcalidrawScene)
    return { scene: parsed, parseMs: nowMs() - started }
  }, [content])
  if (!scene) return <DocumentFailedBlock message="This drawing could not be read. Edit the file as text, or open it in Obsidian." />
  return <DrawingCanvasBlock {...props} scene={scene} parseMs={parseMs} />
}

/* Where the shapes are, worked out once the browser has nothing better to do.
   Not on iOS, which has no use for it (useExcalidrawOpeningViewBlock). */
function useSceneAnalysisBlock(scene: ParsedExcalidrawScene, off: boolean): SceneAnalysis {
  const [analysis, setAnalysis] = useState<SceneAnalysis>(EMPTY_SCENE_ANALYSIS)
  useEffect(() => {
    setAnalysis(EMPTY_SCENE_ANALYSIS)
    if (off || scene.elements.length === 0) return
    return scheduleDeferredWork(() => setAnalysis(analyzeScene(scene)))
  }, [off, scene])
  return analysis
}

function openDrawingLinkBlock(link: string, filePath?: string, onOpenPath?: (path: string) => void): void {
  if (link.startsWith('http://') || link.startsWith('https://')) {
    window.open(link, '_blank', 'noopener,noreferrer')
    return
  }
  if (!isThinkingSpaceWikilinkHrefBlock(link) || !onOpenPath || !filePath) return
  const parsed = parseThinkingSpaceWikilinkHrefBlock(link)
  if (!parsed) return
  void resolveWikilinkTargetOrch({ currentPath: filePath, target: parsed.target })
    .then(({ path }) => { if (path) onOpenPath(path) })
    .catch(() => undefined)
}

function DrawingCanvasBlock({
  content, scene, parseMs, editable = false, onSceneChange, onApiChange, filePath, onOpenPath, onViewportSamplerChange, toolsHost, className,
}: ExcalidrawDocumentBlockProps & { scene: ParsedExcalidrawScene; parseMs: number }) {
  const { layout } = useUILayoutBlock()
  const isIos = layout.surface === 'capacitor-ios'
  const isCompact = layout.mode === 'phone'
  /* Follows the app, so the canvas is not a white sheet in a dark shell. The
     serialized scene leaves it out, so this never changes a file.

     NEVER dark on iOS: Excalidraw's dark mode is a CSS filter over live
     canvases, and the memory it takes there gets the whole app killed the
     moment a scene opens (docs/contracts/IOS-MEMORY.md). */
  const { resolvedColorMode } = useUIThemeBlock()
  const theme = resolvedColorMode === 'dark' && !isIos ? 'dark' : 'light'

  const [api, setApi] = useState<ExcalidrawCanvasApiBlock | null>(null)
  useEffect(() => {
    if (!onApiChange) return
    onApiChange(api)
    return () => onApiChange(null)
  }, [api, onApiChange])

  const containerRef = useRef<HTMLDivElement | null>(null)
  useLetPicturesGoBlock(containerRef)
  useDrawingBehindBlock({ api, containerRef })
  const [size, setSize] = useState({ width: 1, height: 1 })
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const update = () => {
      const next = { width: Math.max(container.clientWidth, 1), height: Math.max(container.clientHeight, 1) }
      setSize((prev) => (prev.width === next.width && prev.height === next.height ? prev : next))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  const large = scene.elements.length >= LARGE_SCENE_ELEMENT_THRESHOLD
  /* A save of the drawing being edited brings new content for the same canvas. */
  const documentKey = editable && filePath != null ? `${filePath}::editable` : content
  const analysis = useSceneAnalysisBlock(scene, isIos)
  const tellSceneChange = useExcalidrawSceneChangesBlock({ api, content, onSceneChange, large, isIos })
  const pens = useExcalidrawPensBlock({ api, editable, content, filePath })
  const map = useExcalidrawMapBlock({ api, scene, size, editable, large, isIos })
  const opening = useExcalidrawOpeningViewBlock({ api, scene, documentKey, analysis, size, editable, compact: isCompact, isIos })
  const keepBelowTools = useDrawingBelowToolsBlock({ api, containerRef, documentKey, on: editable && isIos })
  useExcalidrawViewportSamplerBlock(api, size, onViewportSamplerChange)

  const initialData = useMemo(() => buildExcalidrawInitialDataBlock(scene, editable), [editable, scene])
  const [showProperties, setShowProperties] = useState(!isIos)

  const onLinkOpen = useCallback((element: { link?: string | null }, event: { preventDefault: () => void }) => {
    if (!element.link) return
    event.preventDefault()
    openDrawingLinkBlock(element.link, filePath, onOpenPath)
  }, [filePath, onOpenPath])

  /* Runs for every move of the pointer and the view. */
  const onChange = (elements: readonly unknown[], state: unknown, pictures: unknown) => {
    const appState = (state ?? {}) as Record<string, unknown>
    /* Nothing at all during a stroke on iOS: any work here is lag under the Pencil. */
    if (isIos && readActiveToolType(appState) === 'freedraw'
      && (isObjectLike(appState.newElement) || isObjectLike(appState.draggingElement))) return
    if (editable) {
      if (elements.length > 0) opening.onShapes()
      keepBelowTools(elements)
      pens.onAppState(appState)
      map.onShapes(elements)
    }
    tellSceneChange({ elements, appState, files: (pictures ?? {}) as Record<string, unknown> })
  }

  return (
    <div
      ref={containerRef}
      className={cn('ltm-drawing relative h-full min-h-0 overflow-hidden', className)}
      style={{
        '--sat': 'var(--ltm-safe-top,0px)',
        '--sal': 'var(--ltm-safe-left,0px)',
      } as React.CSSProperties}
    >
      {/* Its zoom, "?" and, in reading, its menu button are drawn by ExcalidrawViewToolsBlock instead. */}
      <style>{`.excalidraw .zoom-actions,.excalidraw .help-icon${editable ? '' : ',.excalidraw .main-menu-trigger,.excalidraw .App-bottom-bar'}{display:none!important}.ltm-drawing:has(.excalidraw .sidebar)>[data-zoom-corner]{right:calc(var(--right-sidebar-width,302px) + 1rem)}`}</style>
      {editable && !showProperties && (
        <style>{'.excalidraw .App-menu__left{display:none!important}'}</style>
      )}
      <Suspense fallback={<LoadingStateBlock shape="pane" label="Opening the drawing" />}>
        <ExcalidrawCanvas
          key={documentKey}
          theme={theme}
          /* New functions on every render, on purpose: Excalidraw reports its scene
             after each render of its own, and the save counts on hearing it once
             after it wrote the file (useExcalidrawSceneChangesBlock). */
          excalidrawAPI={(raw: unknown) => setApi(createExcalidrawCanvasApiBlock(raw))}
          onChange={onChange}
          initialData={initialData as CanvasPropsBlock['initialData']}
          viewModeEnabled={!editable}
          autoFocus={editable}
          handleKeyboardGlobally={editable}
          onLinkOpen={onLinkOpen}
          UIOptions={editable ? EDITING_UI_BLOCK : READING_UI_BLOCK}
        />
      </Suspense>

      {editable && <ExcalidrawPenPaletteBlock {...pens.palette} />}

      {editable && (
        <Button
          type="button" square variant="outline" on={showProperties} size={isCompact ? 'md' : 'lg'}
          onClick={() => setShowProperties((shown) => !shown)}
          className={cn('absolute z-20', isCompact ? '[@media(pointer:coarse)]:min-h-8 [@media(pointer:coarse)]:min-w-8' : '[@media(pointer:coarse)]:min-h-9 [@media(pointer:coarse)]:min-w-9')}
          style={isCompact /* a phone: Excalidraw's menu is in the bottom bar, so this sits beside it, not over the second tool */
            ? { bottom: 'calc(var(--sab, 0px) + var(--editor-container-padding, 1rem) + 0.375rem)', left: 'calc(var(--sal, 0px) + 1.375rem + 2rem + 0.5rem)' }
            : { top: 'calc(var(--sat, 0px) + var(--editor-container-padding, 1rem))', left: 'calc(var(--sal, 0px) + var(--editor-container-padding, 1rem) + var(--lg-button-size, 2.25rem) + 0.375rem)' }}
          title={showProperties ? 'Hide properties panel' : 'Show properties panel'}
          aria-label={showProperties ? 'Hide properties panel' : 'Show properties panel'}
        >
          <Palette />
        </Button>
      )}

      {editable && large && !isIos && (
        <div className="pointer-events-none absolute left-3 top-3 z-20 rounded-lg border border-border/70 bg-background px-2 py-1 text-label leading-4 text-muted-foreground shadow-sm">
          Large scene mode: {scene.elements.length} elements · parse {Math.round(parseMs)}ms · analyze {Math.round(analysis.durationMs)}ms
        </div>
      )}

      <ExcalidrawViewToolsBlock
        key={filePath}
        api={api} bounds={map.bounds} elements={map.elements} size={size} container={containerRef}
        editable={editable} compact={isCompact} toolsHost={toolsHost}
        minFitZoom={isCompact ? COMPACT_VIEW_MIN_ZOOM : 0.1} keepsOwnView={sceneKeepsOwnViewBlock(scene.appState)}
        mapSize={MINIMAP_SIZE} onFit={map.showView}
        map={map.bounds && (!isCompact || isIos) && (
          <ExcalidrawMiniMapBlock bounds={map.bounds} elements={map.elements} scrollState={map.view} excalidrawApi={api} containerSize={size} />
        )}
      />
    </div>
  )
}
