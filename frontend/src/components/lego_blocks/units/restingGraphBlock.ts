// force-graph asks for a picture at every refresh of the screen for as long as it is there, and looks
// under the pointer each time: some 5% of a processor with 5,000 notes and nobody touching it
// (2026-12-24). Here its loop runs while something happens, and a moment longer.

/** Longer than any easing of the graph (600 ms) and than its look-up of what is under the pointer (800 ms). */
export const GRAPH_RESTS_AFTER_MS = 2000

interface LoopBlock { pauseAnimation(): unknown; resumeAnimation(): unknown }

/**
 * Lets the graph's loop rest when nothing happens. `wake` goes with every change made to the graph from
 * code (a colour, a filter, a size, the camera); the pointer and the wheel over `container` wake it by
 * themselves. While `shown` says no it stays still.
 */
export function restingGraphBlock(graph: LoopBlock, container: HTMLElement, shown: () => boolean) {
  let timer = 0
  const sleep = () => { window.clearTimeout(timer); graph.pauseAnimation() }
  const wake = () => {
    if (!shown()) return
    window.clearTimeout(timer)
    graph.resumeAnimation()
    timer = window.setTimeout(sleep, GRAPH_RESTS_AFTER_MS)
  }
  const signs = ['pointermove', 'pointerdown', 'pointerup', 'pointerleave', 'wheel'] as const
  for (const sign of signs) container.addEventListener(sign, wake, { passive: true, capture: true })
  if (shown()) wake()
  else sleep()
  return {
    wake,
    sleep,
    end() { sleep(); for (const sign of signs) container.removeEventListener(sign, wake, { capture: true }) },
  }
}
