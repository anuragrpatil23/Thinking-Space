import { useEffect, useRef, useState } from 'react'
import MoonSceneBlock from '@/components/lego_blocks/units/MoonSceneBlock'
import SpeechBubbleBlock from '@/components/lego_blocks/units/MoonSpeechBubbleBlock'

const SCENE_W = 520
const SCENE_H = 240

/** The moon scene in a page's flow, centred and scaled down to a narrow screen. It is drawn at a fixed size for the
 *  board; its floating quote is off here, since it would stand out over the top of the page. */
export default function MoonSceneFitBlock({ says }: {
  /** What the creature says, in its bubble. */
  says?: string
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const update = () => setScale(Math.min(1, el.clientWidth / SCENE_W))
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={ref} aria-hidden={says ? undefined : true} className={`flex w-full justify-center${says ? '' : ' overflow-hidden'}`} style={{ height: SCENE_H * scale }}>
      <div className="relative shrink-0" style={{ width: SCENE_W, height: SCENE_H, transform: `scale(${scale})`, transformOrigin: 'top center' }}>
        <MoonSceneBlock x={0} y={0} showQuote={false} />
        {says && (
          // Never drawn smaller than its own size: on a phone its words could not be read.
          <div className="absolute z-10" style={{ left: 322, bottom: 118, transform: `scale(${Math.max(1.35, 1 / scale)})`, transformOrigin: 'bottom left' }}>
            <SpeechBubbleBlock text={says} />
          </div>
        )}
      </div>
    </div>
  )
}
