import { useCallback, useEffect, useRef, useState } from 'react'
import { suggestMindmapOutputPathBlock } from '@/services/lego_blocks/integrations/mindmapBuilderBlock'
import {
  buildMindmapPreviewFromContentOrch,
  getDefaultMindmapBuildOptionsOrch,
  saveMindmapSceneFromContentOrch,
  type MindmapBuildOptions,
  type MindmapPreviewData,
} from '@/services/orchestrators/mindmapBuilderOrch'

/** A note's mindmap: drawn again as the note or the options change, and saved as a drawing of its own.
 *  `path` is null for a file that has none. */
export function useMindmapPreviewBlock({ path, content, open }: { path: string | null; content: string; open: boolean }) {
  const [options, setOptions] = useState<MindmapBuildOptions>(() => getDefaultMindmapBuildOptionsOrch())
  // The options the preview is drawn with: a moment behind, so typing a number does not draw at each digit
  const [settledOptions, setSettledOptions] = useState<MindmapBuildOptions>(() => getDefaultMindmapBuildOptionsOrch())
  const [outputPath, setOutputPath] = useState('')
  const [preview, setPreview] = useState<MindmapPreviewData | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const lastPathRef = useRef<string | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setSettledOptions(options), 120)
    return () => window.clearTimeout(timer)
  }, [options])

  useEffect(() => {
    if (lastPathRef.current === path) return
    lastPathRef.current = path
    setOutputPath(path === null ? '' : suggestMindmapOutputPathBlock(path))
    setPreview(null)
    setError(null)
    setMessage(null)
  }, [path])

  useEffect(() => {
    if (!open || path === null) {
      setIsLoading(false)
      return
    }
    let cancelled = false
    setIsLoading(true)
    setError(null)
    const timer = window.setTimeout(() => {
      try {
        const next = buildMindmapPreviewFromContentOrch({ inputPath: path, content, options: settledOptions })
        if (cancelled) return
        setPreview(next)
      } catch (err) {
        if (cancelled) return
        setPreview(null)
        setError(err instanceof Error ? err.message : 'Failed to build mindmap preview')
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }, 10)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [content, settledOptions, path, open])

  const save = useCallback(async () => {
    if (path === null || !outputPath.trim()) return

    setIsSaving(true)
    setError(null)
    setMessage(null)
    try {
      const result = await saveMindmapSceneFromContentOrch({ inputPath: path, content, options, outputPath })
      setOutputPath(result.outputPath)
      setMessage(
        `${result.message} (${Math.round(result.timingMs.total)} ms total; write ${Math.round(result.timingMs.write)} ms)`,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save mindmap')
    } finally {
      setIsSaving(false)
    }
  }, [content, options, outputPath, path])

  return { options, setOptions, outputPath, setOutputPath, preview, isLoading, isSaving, error, message, save }
}
