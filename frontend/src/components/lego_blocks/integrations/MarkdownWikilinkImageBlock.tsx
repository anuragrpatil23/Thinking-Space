import { useEffect, useState } from 'react'
import { resolveWikilinkAssetTargetOrch } from '@/services/orchestrators/obsidianLinkOrch'
import { isThinkingSpaceWikilinkHrefBlock, parseThinkingSpaceWikilinkHrefBlock } from '@/services/lego_blocks/integrations/obsidianWikilinkBlock'
import { readImageDocumentOrch } from '@/services/orchestrators/imageDocumentsOrch'

/** An image embedded with a wikilink, loaded from the vault. Moved out of MarkdownDocumentBlock.tsx unchanged (2026-12-18). */
interface MarkdownWikilinkImageBlockProps {
  src: string | undefined
  alt: string | undefined
  currentPath: string
}

export function MarkdownWikilinkImageBlock({
  src,
  alt,
  currentPath,
}: MarkdownWikilinkImageBlockProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!src || !isThinkingSpaceWikilinkHrefBlock(src)) {
      setImageUrl(null)
      setError(null)
      return
    }

    const parsed = parseThinkingSpaceWikilinkHrefBlock(src)
    if (!parsed?.target) {
      setImageUrl(null)
      setError('Invalid embedded image target.')
      return
    }

    let cancelled = false
    let objectUrl: string | null = null

    const load = async () => {
      setImageUrl(null)
      setError(null)
      try {
        const resolvedPath = await resolveWikilinkAssetTargetOrch({
          currentPath,
          target: parsed.target,
        })
        if (!resolvedPath) {
          if (!cancelled) setError(`Embedded file not found: [[${parsed.target}]]`)
          return
        }
        const doc = await readImageDocumentOrch(resolvedPath)
        // Already a Uint8Array — `Uint8Array.from` takes the element-wise path
        // and doubles peak memory, which matters on iOS for large photos.
        const blob = new Blob([doc.bytes as BlobPart], { type: doc.mime })
        objectUrl = URL.createObjectURL(blob)
        if (!cancelled) setImageUrl(objectUrl)
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load embedded image.')
        }
      }
    }

    void load()

    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [currentPath, src])

  if (!src || !isThinkingSpaceWikilinkHrefBlock(src)) {
    return <img src={src} alt={alt ?? ''} />
  }

  if (error) {
    return (
      <span className="inline-flex rounded border border-destructive-vivid/40 bg-destructive-vivid/10 px-2 py-1 text-xs text-destructive-strong">
        {error}
      </span>
    )
  }

  if (!imageUrl) {
    return (
      <span className="inline-flex rounded border border-border/50 bg-muted/20 px-2 py-1 text-xs text-muted-foreground">
        Loading image...
      </span>
    )
  }

  return (
    <img
      src={imageUrl}
      alt={alt ?? ''}
      className="max-w-full rounded-md border border-border/40"
      loading="lazy"
    />
  )
}
