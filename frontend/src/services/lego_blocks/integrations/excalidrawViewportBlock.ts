import type { ExcalidrawCanvasApiBlock } from '@/services/lego_blocks/integrations/excalidrawIntegrationBlock'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const COMPACT_VIEW_MIN_ZOOM = 0.22
export const VIEW_ANALYSIS_TIMEOUT_MS = 180

// ---------------------------------------------------------------------------
// Utility functions
// ---------------------------------------------------------------------------

export function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now()
}

export function isObjectLike(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object'
}

export function scheduleDeferredWork(callback: () => void): () => void {
  if (typeof window !== 'undefined' && typeof (window as any).requestIdleCallback === 'function') {
    const idleId = (window as any).requestIdleCallback(() => callback(), { timeout: VIEW_ANALYSIS_TIMEOUT_MS })
    return () => (window as any).cancelIdleCallback?.(idleId)
  }

  const timeoutId = window.setTimeout(callback, 16)
  return () => window.clearTimeout(timeoutId)
}

// ---------------------------------------------------------------------------
// AppState readers
// ---------------------------------------------------------------------------

export function readActiveToolType(appState: Record<string, unknown>): string | null {
  const activeTool = appState.activeTool
  if (!activeTool || typeof activeTool !== 'object') return null
  const type = (activeTool as { type?: unknown }).type
  return typeof type === 'string' ? type : null
}

export function readZoomFromAppState(appState: Record<string, unknown>): number | null {
  const zoomValue = (appState.zoom as { value?: unknown } | undefined)?.value
  if (typeof zoomValue === 'number' && Number.isFinite(zoomValue)) return zoomValue
  if (typeof appState.zoom === 'number' && Number.isFinite(appState.zoom)) return appState.zoom
  return null
}

/** Whether the drawing says where it was left. Reading one fills in a view the
 *  file does not have, and saves have written that one: the origin at 100% is
 *  nobody's view, and may show nothing (a mindmap has its root far from it). */
export function sceneKeepsOwnViewBlock(appState: Record<string, unknown> | undefined): boolean {
  if (typeof appState?.scrollX !== 'number') return false
  return appState.scrollX !== 0 || (appState.scrollY ?? 0) !== 0 || (readZoomFromAppState(appState) ?? 1) !== 1
}

// ---------------------------------------------------------------------------
// Viewport math
// ---------------------------------------------------------------------------

export function resolveViewportWorldSize(params: {
  excalidrawApi: ExcalidrawCanvasApiBlock | null
  zoom: number
  fallbackWidth: number
  fallbackHeight: number
}): { viewportWorldW: number; viewportWorldH: number } {
  const { excalidrawApi, zoom, fallbackWidth, fallbackHeight } = params
  const safeZoom = Math.max(zoom, 0.01)
  const appState = excalidrawApi?.getAppStateBlock?.() ?? {}
  const width = typeof appState.width === 'number' && Number.isFinite(appState.width) && appState.width > 0
    ? appState.width
    : fallbackWidth
  const height = typeof appState.height === 'number' && Number.isFinite(appState.height) && appState.height > 0
    ? appState.height
    : fallbackHeight
  return {
    viewportWorldW: width / safeZoom,
    viewportWorldH: height / safeZoom,
  }
}
