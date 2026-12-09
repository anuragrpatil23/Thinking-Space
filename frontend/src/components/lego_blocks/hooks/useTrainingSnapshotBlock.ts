import { useEffect, useRef, useState } from 'react'
import type { TrainingSnapshotBlock } from '@/services/lego_blocks/units/trainingRunFormatBlock'

/**
 * The snapshot for one step, loaded only when it is shown. While the next one
 * loads, the last one stays on screen, so scrubbing never blanks the picture.
 * A few are kept (each is about 1 MB of numbers), the next one is fetched
 * ahead, and the first is kept for good, since the picture compares the
 * backward pulse against it.
 */
export function useTrainingSnapshotBlock(steps: number[], index: number, load: (step: number) => Promise<TrainingSnapshotBlock>, keep = 4) {
  const cache = useRef(new Map<number, Promise<TrainingSnapshotBlock>>())
  const order = useRef<number[]>([])
  const [shown, setShown] = useState<TrainingSnapshotBlock | null>(null)
  const [first, setFirst] = useState<TrainingSnapshotBlock | null>(null)
  const [error, setError] = useState<string | null>(null)

  const get = (step: number) => {
    let found = cache.current.get(step)
    if (!found) {
      found = load(step)
      found.catch(() => cache.current.delete(step))
      cache.current.set(step, found)
    }
    order.current = [...order.current.filter(s => s !== step), step]
    while (order.current.length > keep + 1) {
      const drop = order.current.shift()!
      if (drop !== steps[0]) cache.current.delete(drop)
    }
    return found
  }

  // A different run is a different cache.
  useEffect(() => { cache.current.clear(); order.current = []; setShown(null); setFirst(null) }, [load])

  useEffect(() => {
    if (!steps.length) return
    let live = true
    get(steps[0]).then(s => { if (live) setFirst(s) }).catch(() => {})
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, steps])

  useEffect(() => {
    const step = steps[index]
    if (step === undefined) return
    let live = true
    setError(null)
    get(step)
      .then(s => {
        if (!live) return
        setShown(s)
        const next = steps[index + 1]
        if (next !== undefined) get(next).catch(() => {})
      })
      .catch(e => { if (live) setError(String(e?.message ?? e)) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, steps, index])

  return { snapshot: shown, first, ready: shown?.step === steps[index], error }
}
