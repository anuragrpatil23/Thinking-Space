import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { replaceMadeFileBlock } from '@/services/lego_blocks/integrations/replaceMadeFileBlock'
import {
  buildMindmapSceneFromMarkdownBlock,
  serializeMindmapSceneToMarkdownBlock,
  suggestMindmapOutputPathBlock,
} from '@/services/lego_blocks/integrations/mindmapBuilderBlock'
import { DEFAULT_MINDMAP_BUILD_OPTIONS, type MindmapBuildOptions } from '@/services/lego_blocks/units/mindmapOptionsBlock'
import type { ParsedExcalidrawScene } from '@/services/lego_blocks/integrations/excalidrawFileBlock'

export type { MindmapBuildOptions }

export interface MindmapPreviewData {
  inputPath: string
  scene: ParsedExcalidrawScene
  sceneMarkdown: string
  sourceLines: number
  headingCount: number
  nodeCount: number
  connectionCount: number
  timingMs: {
    read: number
    build: number
    serialize: number
    total: number
  }
}

export interface MindmapSaveResult {
  outputPath: string
  nodeCount: number
  headingCount: number
  message: string
  timingMs: {
    previewTotal: number
    write: number
    total: number
  }
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now()
}

export function getDefaultMindmapBuildOptionsOrch(): MindmapBuildOptions {
  return { ...DEFAULT_MINDMAP_BUILD_OPTIONS }
}

export async function buildMindmapPreviewOrch(
  inputPath: string,
  options: MindmapBuildOptions,
): Promise<MindmapPreviewData> {
  const started = nowMs()
  const fs = getVaultFS()
  const readStarted = nowMs()
  const content = await fs.read(inputPath)
  const readMs = nowMs() - readStarted
  const buildStarted = nowMs()
  const built = buildMindmapSceneFromMarkdownBlock(content, inputPath, options)
  const buildMs = nowMs() - buildStarted
  const serializeStarted = nowMs()
  const sceneMarkdown = serializeMindmapSceneToMarkdownBlock(built.scene)
  const serializeMs = nowMs() - serializeStarted

  return {
    inputPath,
    scene: built.scene,
    sceneMarkdown,
    sourceLines: built.stats.sourceLineCount,
    headingCount: built.stats.headingCount,
    nodeCount: built.stats.nodeCount,
    connectionCount: built.stats.connectionCount,
    timingMs: {
      read: readMs,
      build: buildMs,
      serialize: serializeMs,
      total: nowMs() - started,
    },
  }
}

export function buildMindmapPreviewFromContentOrch(params: {
  inputPath: string
  content: string
  options: MindmapBuildOptions
}): MindmapPreviewData {
  const started = nowMs()
  const buildStarted = nowMs()
  const built = buildMindmapSceneFromMarkdownBlock(params.content, params.inputPath, params.options)
  const buildMs = nowMs() - buildStarted
  const serializeStarted = nowMs()
  const sceneMarkdown = serializeMindmapSceneToMarkdownBlock(built.scene)
  const serializeMs = nowMs() - serializeStarted

  return {
    inputPath: params.inputPath,
    scene: built.scene,
    sceneMarkdown,
    sourceLines: built.stats.sourceLineCount,
    headingCount: built.stats.headingCount,
    nodeCount: built.stats.nodeCount,
    connectionCount: built.stats.connectionCount,
    timingMs: {
      read: 0,
      build: buildMs,
      serialize: serializeMs,
      total: nowMs() - started,
    },
  }
}

export async function saveMindmapSceneOrch(params: {
  inputPath: string
  options: MindmapBuildOptions
  outputPath?: string
}): Promise<MindmapSaveResult> {
  const started = nowMs()
  const outputPath = params.outputPath?.trim() || suggestMindmapOutputPathBlock(params.inputPath)
  const preview = await buildMindmapPreviewOrch(params.inputPath, params.options)

  const fs = getVaultFS()
  const writeStarted = nowMs()
  await replaceMadeFileBlock(fs, outputPath, preview.sceneMarkdown)
  const writeMs = nowMs() - writeStarted

  return {
    outputPath,
    nodeCount: preview.nodeCount,
    headingCount: preview.headingCount,
    message: `Saved mindmap to ${outputPath}`,
    timingMs: {
      previewTotal: preview.timingMs.total,
      write: writeMs,
      total: nowMs() - started,
    },
  }
}

export async function saveMindmapSceneFromContentOrch(params: {
  inputPath: string
  content: string
  options: MindmapBuildOptions
  outputPath?: string
}): Promise<MindmapSaveResult> {
  const started = nowMs()
  const outputPath = params.outputPath?.trim() || suggestMindmapOutputPathBlock(params.inputPath)
  const preview = buildMindmapPreviewFromContentOrch({
    inputPath: params.inputPath,
    content: params.content,
    options: params.options,
  })

  const fs = getVaultFS()
  const writeStarted = nowMs()
  await replaceMadeFileBlock(fs, outputPath, preview.sceneMarkdown)
  const writeMs = nowMs() - writeStarted

  return {
    outputPath,
    nodeCount: preview.nodeCount,
    headingCount: preview.headingCount,
    message: `Saved mindmap to ${outputPath}`,
    timingMs: {
      previewTotal: preview.timingMs.total,
      write: writeMs,
      total: nowMs() - started,
    },
  }
}
