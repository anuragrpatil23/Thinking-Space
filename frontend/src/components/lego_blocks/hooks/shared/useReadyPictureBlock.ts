import { useEffect, useRef, useState } from 'react'
import { pictureRealSizeBlock, type PictureSizeBlock } from '@/services/lego_blocks/units/pictureZoomBlock'

export interface ReadyPictureBlock extends PictureSizeBlock { address: string }

/** A picture read and decoded, with its real size, so that it is drawn right the first time. The last one stays until the next is ready. */
export function useReadyPictureBlock(pictureKey: string, read: () => Promise<string>, isLines?: boolean): { ready?: ReadyPictureBlock; problem?: string } {
  const [state, setState] = useState<{ ready?: ReadyPictureBlock; problem?: string }>({})
  const reader = useRef(read)
  reader.current = read
  useEffect(() => {
    let isCurrent = true
    const load = async () => {
      const address = await reader.current()
      const image = new Image()
      image.src = address
      // Safari also refuses to decode some very large pictures that it can draw.
      await image.decode?.().catch(() => { if (!image.naturalWidth) throw new Error('This picture cannot be shown.') })
      const size = pictureRealSizeBlock({ width: image.naturalWidth, height: image.naturalHeight }, window.devicePixelRatio || 1, isLines ?? address.startsWith('data:image/svg'))
      return { ready: { address, ...size } }
    }
    load()
      .catch((cause: unknown) => ({ problem: cause instanceof Error ? cause.message : String(cause) }))
      .then((next) => { if (isCurrent) setState(next) })
    return () => { isCurrent = false }
  }, [pictureKey, isLines])
  return state
}
