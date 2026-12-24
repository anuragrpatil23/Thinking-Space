import { useEffect, useMemo, useState } from 'react'
import { Image as ImageIcon } from 'lucide-react'
import { DocumentFailedBlock } from '@/components/lego_blocks/units/DocumentStateBlock'
import { EmptyStateBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { usePictureZoomBlock } from '@/components/lego_blocks/hooks/shared/usePictureZoomBlock'
import { useReadyPictureBlock } from '@/components/lego_blocks/hooks/shared/useReadyPictureBlock'
import { PictureStageBlock, PictureZoomControlBlock, StagedPictureBlock } from '@/components/lego_blocks/units/ui/PictureStageBlock'
import { cn } from '@/lib/utils'
import {
  isHeicImagePathBlock,
} from '@/services/lego_blocks/units/imageDocumentPathBlock'
import { readImageDocumentOrch } from '@/services/orchestrators/imageDocumentsOrch'

interface ImageDocumentBlockProps {
  path: string
  className?: string
}

export default function ImageDocumentBlock({ path, className }: ImageDocumentBlockProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [convertedFromHeic, setConvertedFromHeic] = useState(false)
  const isHeicImage = useMemo(() => isHeicImagePathBlock(path), [path])

  useEffect(() => {
    let cancelled = false
    let objectUrl: string | null = null

    const loadImage = async () => {
      setLoading(true)
      setError(null)
      setImageUrl(null)
      setConvertedFromHeic(false)

      try {
        const doc = await readImageDocumentOrch(path)
        const normalizedBytes = Uint8Array.from(doc.bytes)
        let blob = new Blob([normalizedBytes], { type: doc.mime })

        if (isHeicImage) {
          const { default: heic2any } = await import('heic2any')
          const converted = await heic2any({
            blob,
            toType: 'image/png',
          })
          blob = Array.isArray(converted) ? converted[0] : converted
          setConvertedFromHeic(true)
        }

        objectUrl = URL.createObjectURL(blob)
        if (!cancelled) setImageUrl(objectUrl)
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load image.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void loadImage()

    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [isHeicImage, path])

  return (
    <div className={cn('flex h-full min-h-0 flex-col', className)}>
      <div className="flex min-h-0 flex-1 flex-col rounded-control bg-muted/60 p-3">
        {loading && (
          <LoadingStateBlock shape="pane" label="Opening the picture" />
        )}

        {!loading && error && (
          <DocumentFailedBlock what="This picture" message={error} />
        )}

        {!loading && !error && imageUrl && (
          <ZoomedPictureBlock address={imageUrl} alt={path.split('/').pop() || 'image'} isLines={/\.svg$/i.test(path)} />
        )}

        {!loading && !error && !imageUrl && (
          <EmptyStateBlock fill icon={ImageIcon} title="Nothing in this picture" description="The file is empty." />
        )}
      </div>

      {convertedFromHeic && (
        <div className="mt-2 text-label leading-4 text-muted-foreground">
          HEIC/HEIF converted to PNG for preview.
        </div>
      )}
    </div>
  )
}

function ZoomedPictureBlock({ address, alt, isLines }: { address: string; alt: string; isLines: boolean }) {
  const { ready, problem } = useReadyPictureBlock(address, () => Promise.resolve(address), isLines)
  const zoom = usePictureZoomBlock()
  if (problem) return <DocumentFailedBlock what="This picture" message={problem} />
  return (
    // Its keys work once it is clicked or reached with Tab.
    <div role="group" aria-label={alt} tabIndex={0} onKeyDown={zoom.onKey} className="relative flex min-h-0 flex-1 flex-col rounded-control outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <PictureStageBlock zoom={zoom} className="flex-1">{ready && <StagedPictureBlock picture={ready} alt={alt} />}</PictureStageBlock>
      <PictureZoomControlBlock zoom={zoom} className="absolute bottom-2 right-2 rounded-press bg-glass/85 px-1 shadow-float" />
    </div>
  )
}
