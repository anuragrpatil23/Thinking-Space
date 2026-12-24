import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getUILayoutStateOrch, subscribeUILayoutOrch, type UILayoutState } from '@/services/orchestrators/uiLayoutOrch'

export interface UILayoutContextValue {
  layout: UILayoutState
  refreshLayout: () => void
}

const defaultLayoutState = getUILayoutStateOrch()

export const UILayoutContext = createContext<UILayoutContextValue>({
  layout: defaultLayoutState,
  refreshLayout: () => {},
})

/**
 * The layout is measured again at every resize and every time the focus moves, and nearly
 * always comes out the same. The same object then stays: a new one draws the whole app again.
 */
const keepSame = (next: UILayoutState) => (current: UILayoutState): UILayoutState => (
  JSON.stringify(next) === JSON.stringify(current) ? current : next
)

export function UILayoutProviderBlock({ children }: { children: ReactNode }) {
  const [layout, setLayout] = useState<UILayoutState>(defaultLayoutState)

  const refreshLayout = useCallback(() => {
    setLayout(keepSame(getUILayoutStateOrch()))
  }, [])

  useEffect(() => subscribeUILayoutOrch(next => setLayout(keepSame(next))), [])

  const value = useMemo(
    () => ({
      layout,
      refreshLayout,
    }),
    [layout, refreshLayout],
  )

  return (
    <UILayoutContext.Provider value={value}>
      {children}
    </UILayoutContext.Provider>
  )
}
