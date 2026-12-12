import { lazy, type ComponentType, type LazyExoticComponent } from 'react'

/** `React.lazy`, plus `preload()`.
 *
 *  Plain `lazy` shows its fallback on the first render even when the code is
 *  already here, because it only learns of the module a tick later: one blank
 *  frame, and a child that is not there yet for the code that opened it. This
 *  one hands a module that `preload()` has finished loading straight to React,
 *  so a surface warmed up in advance appears in the same frame as a static
 *  import would. Not finished, or never asked for: it behaves as `lazy`. */
export function preloadableLazyBlock<T extends ComponentType<any>>(
  load: () => Promise<{ default: T }>,
): LazyExoticComponent<T> & { preload: () => void } {
  let loaded: { default: T } | null = null
  let loading: Promise<{ default: T }> | null = null

  const start = () => {
    loading ??= load().then(
      (module) => (loaded = module),
      (error) => {
        // Let the real render try again instead of inheriting a failed warm-up.
        loading = null
        throw error
      },
    )
    return loading
  }

  const component = lazy(() => {
    const ready = loaded
    if (!ready) return start()
    // React accepts any thenable here; one that answers at once never suspends.
    return { then: (resolve: (module: { default: T }) => void) => resolve(ready) } as unknown as Promise<{ default: T }>
  })

  return Object.assign(component, {
    preload: () => {
      start().catch(() => {})
    },
  })
}
