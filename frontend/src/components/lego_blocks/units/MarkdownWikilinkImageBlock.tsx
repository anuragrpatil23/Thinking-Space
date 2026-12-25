import { useEffect, useState } from 'react'
import { onVaultAssetsListedOrch, resolveMarkdownLinkFileOrch, resolveWikilinkAssetTargetOrch } from '@/services/orchestrators/obsidianLinkOrch'
import { isThinkingSpaceWikilinkHrefBlock, parseThinkingSpaceWikilinkHrefBlock } from '@/services/lego_blocks/units/obsidianWikilinkBlock'
import { classifyMarkdownLinkTargetBlock } from '@/services/lego_blocks/units/markdownLinkTargetBlock'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { readImageDocumentOrch } from '@/services/orchestrators/imageDocumentsOrch'

/** Whether a picture is a file of the vault, `![[a.png]]` or `![](Images/a.png)`, and not one of the internet. */
function isVaultPicture(src: string | undefined): src is string {
  return isThinkingSpaceWikilinkHrefBlock(src) || classifyMarkdownLinkTargetBlock(src).kind === 'vault'
}

/** A picture in a note: one of the vault is read from its file, any other is left to the browser. */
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
    if (!isVaultPicture(src)) {
      setImageUrl(null)
      setError(null)
      return
    }

    const wikilink = parseThinkingSpaceWikilinkHrefBlock(src)
    const link = classifyMarkdownLinkTargetBlock(src)
    const target = wikilink?.target ?? (link.kind === 'vault' ? link.path : '')
    if (!target) {
      setImageUrl(null)
      setError('Invalid embedded image target.')
      return
    }

    let cancelled = false
    let objectUrl: string | null = null
    let stopWaiting: (() => void) | null = null
    setImageUrl(null)
    setError(null)

    const load = async () => {
      try {
        const resolvedPath = wikilink
          ? await resolveWikilinkAssetTargetOrch({ currentPath, target })
          : await resolveMarkdownLinkFileOrch({ currentPath, path: target })
        if (!resolvedPath) {
          if (cancelled) return
          setError(`Embedded file not found: ${wikilink ? `[[${target}]]` : target}`)
          // Before the first sync has listed the files, or for a picture still to come: look again when the list changes.
          stopWaiting ??= onVaultAssetsListedOrch(() => { void load() })
          return
        }
        stopWaiting?.()
        const doc = await readImageDocumentOrch(resolvedPath)
        if (cancelled || objectUrl) return
        // Already a Uint8Array — `Uint8Array.from` takes the element-wise path
        // and doubles peak memory, which matters on iOS for large photos.
        const blob = new Blob([doc.bytes as BlobPart], { type: doc.mime })
        objectUrl = URL.createObjectURL(blob)
        setError(null)
        setImageUrl(objectUrl)
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load embedded image.')
        }
      }
    }

    void load()

    return () => {
      cancelled = true
      stopWaiting?.()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [currentPath, src])

  if (!isVaultPicture(src)) {
    return <img src={src} alt={alt ?? ''} />
  }

  if (error) {
    return <StateLineBlock kind="failed" inline>{error}</StateLineBlock>
  }

  if (!imageUrl) {
    return <StateLineBlock kind="waiting" inline>Opening the picture</StateLineBlock>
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
