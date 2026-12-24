// What the header's details say about an open document: its dates, size and counts.

import { useEffect, useState } from 'react'

import {
  formatBytes,
  formatUnixTimestampForMeta,
  scheduleDeferredWork,
  type MarkdownMeta,
} from '@/components/lego_blocks/units/MarkdownDocumentContentBlock'
import { resolveFrontmatterDatesBlock } from '@/services/lego_blocks/units/frontmatterDatesBlock'

export function useDocumentMetaBlock({ content, baseCtime, baseMtime, sizeBytes }: {
  content: string | null
  baseCtime: number | null
  baseMtime: number | null
  sizeBytes: number
}) {
  const [meta, setMeta] = useState<MarkdownMeta | null>(null)
  const [showMeta, setShowMeta] = useState(false)

  useEffect(() => {
    if (content === null) {
      setMeta(null)
      return
    }

    // Prefer YAML frontmatter dates (e.g. obsidian `created_at`/`updated_at`) over
    // fs stats — on iCloud/cloud-mirrored vaults birthtime and mtime are often equal.
    const resolved = resolveFrontmatterDatesBlock(content, {
      ctimeSeconds: baseCtime,
      mtimeSeconds: baseMtime,
    })
    const createdLabel = resolved.created ? resolved.created.toLocaleString() : formatUnixTimestampForMeta(baseCtime)
    const updatedLabel = resolved.updated ? resolved.updated.toLocaleString() : formatUnixTimestampForMeta(baseMtime)

    setMeta({
      lines: null,
      words: null,
      headings: null,
      size: formatBytes(sizeBytes),
      createdAt: createdLabel,
      updatedAt: updatedLabel,
    })

    if (!showMeta) return

    let cancelled = false
    const cancelDeferred = scheduleDeferredWork(() => {
      if (cancelled) return
      setMeta({
        lines: content.split('\n').length,
        words: content.split(/\s+/).filter(Boolean).length,
        headings: (content.match(/^#{1,6}\s/gm) || []).length,
        size: formatBytes(sizeBytes),
        createdAt: createdLabel,
        updatedAt: updatedLabel,
      })
    })

    return () => {
      cancelled = true
      cancelDeferred()
    }
  }, [baseCtime, baseMtime, content, showMeta, sizeBytes])

  return { meta, showMeta, setShowMeta }
}
