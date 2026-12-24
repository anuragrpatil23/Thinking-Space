import { keptFileBlock } from '@/services/lego_blocks/integrations/keptFileBlock'

/**
 * canvasProjectBindingBlock — persists which project a canvas surface is
 * currently bound to. Lives in a sibling settings file
 * (`.thinking-space/canvas-bindings.json`) instead of being baked into each
 * canvas JSON, so the canvas storage schema stays focused on tile layout and
 * different surfaces can share or rebind projects without re-versioning canvas
 * files.
 *
 * Format: `{ version, bindings: { [surfaceId]: projectId } }`.
 */

export const CANVAS_BINDINGS_PATH_BLOCK = '.thinking-space/canvas-bindings.json'
export const CANVAS_BINDINGS_DIR_BLOCK = '.thinking-space'
export const CANVAS_BINDINGS_VERSION_BLOCK = 1
export const CANVAS_BINDINGS_CHANGE_EVENT_BLOCK = 'thinking-space:canvas-bindings-changed'

interface CanvasBindingsFileBlock {
  version: number
  bindings: Record<string, string>
}

function normalizeBindingsFileBlock(value: unknown): CanvasBindingsFileBlock {
  const empty: CanvasBindingsFileBlock = { version: CANVAS_BINDINGS_VERSION_BLOCK, bindings: {} }
  if (!value || typeof value !== 'object') return empty
  const candidate = value as Partial<CanvasBindingsFileBlock>
  if (candidate.version !== CANVAS_BINDINGS_VERSION_BLOCK) return empty
  if (!candidate.bindings || typeof candidate.bindings !== 'object') return empty
  const cleaned: Record<string, string> = {}
  for (const [surfaceId, projectId] of Object.entries(candidate.bindings)) {
    if (typeof surfaceId === 'string' && typeof projectId === 'string' && projectId.length > 0) {
      cleaned[surfaceId] = projectId
    }
  }
  return { version: CANVAS_BINDINGS_VERSION_BLOCK, bindings: cleaned }
}

const file = keptFileBlock(CANVAS_BINDINGS_PATH_BLOCK, normalizeBindingsFileBlock, (raw) => {
  if ((raw as Partial<CanvasBindingsFileBlock> | null)?.version !== CANVAS_BINDINGS_VERSION_BLOCK) throw new Error(`"${CANVAS_BINDINGS_PATH_BLOCK}" is from another version of the app.`)
  return raw
})

export async function readCanvasProjectBindingBlock(surfaceId: string): Promise<string | null> {
  return (await file.load().catch(() => null))?.bindings[surfaceId] ?? null
}

export async function setCanvasProjectBindingBlock(surfaceId: string, projectId: string | null): Promise<void> {
  await file.change((now) => {
    const { [surfaceId]: _before, ...others } = now?.bindings ?? {}
    return { version: CANVAS_BINDINGS_VERSION_BLOCK, bindings: projectId ? { ...others, [surfaceId]: projectId } : others }
  })
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(CANVAS_BINDINGS_CHANGE_EVENT_BLOCK))
}
