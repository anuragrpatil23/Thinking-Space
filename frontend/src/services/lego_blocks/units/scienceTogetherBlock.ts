// Charts of one page that are read together: a place pointed at in one is shown
// in all, and a stretch zoomed into in one is the stretch of all.

export interface ScienceTogetherStateBlock {
  /** The place pointed at along the bottom, and the chart it is pointed at in. */
  readonly at: number | null
  readonly by: string | null
  /** The stretch in view; null: each chart's whole. */
  readonly view: readonly [number, number] | null
}

export interface ScienceTogetherBlock {
  read: () => ScienceTogetherStateBlock
  subscribe: (listener: () => void) => () => void
  point: (by: string, at: number | null) => void
  zoom: (view: readonly [number, number] | null) => void
}

const REST: ScienceTogetherStateBlock = { at: null, by: null, view: null }

/** One for each set of charts with the same bottom axis: `useState(createScienceTogetherBlock)[0]`. */
export function createScienceTogetherBlock(): ScienceTogetherBlock {
  let state = REST
  const listeners = new Set<() => void>()
  const set = (next: ScienceTogetherStateBlock) => { state = next; for (const listener of [...listeners]) listener() }
  return {
    read: () => state,
    subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener) } },
    point: (by, at) => {
      // The chart that is left says so after the next one was entered: only its own pointing is taken away
      if (at === null ? state.by !== by : state.by === by && state.at === at) return
      set({ ...state, at, by: at === null ? null : by })
    },
    zoom: (view) => { if (view !== state.view) set({ ...state, view }) },
  }
}

export const readNoScienceTogetherBlock = () => REST
export const subscribeNoScienceTogetherBlock = () => () => {}
