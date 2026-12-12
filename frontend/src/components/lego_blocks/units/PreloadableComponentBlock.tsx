// A code-split component that can be fetched ahead of time. Unlike a bare
// `lazy()`, one whose code has already arrived renders at once: `lazy()` always
// shows the Suspense fallback for a moment on its first mount, even when the
// chunk was loaded long ago, and on a page that is a visible blink.
//
// Render it inside a `<Suspense>`, as any lazy component.
import { lazy, useState, type ComponentType } from 'react'

export type PreloadableComponentBlock<P> = ComponentType<P> & {
  /** Fetch the code now. Safe to call many times; a failed fetch is retried by the next call. */
  preload: () => Promise<unknown>
}

export function preloadableComponentBlock<P extends object>(
  load: () => Promise<{ default: ComponentType<P> }>,
): PreloadableComponentBlock<P> {
  let loaded: ComponentType<P> | null = null
  let pending: Promise<{ default: ComponentType<P> }> | null = null

  const preload = () => {
    pending ??= load().then(
      (module) => {
        loaded = module.default
        return module
      },
      (error) => {
        pending = null
        throw error
      },
    )
    return pending
  }

  const LazyComponent = lazy(preload) as unknown as ComponentType<P>

  function Preloadable(props: P) {
    // Chosen once per mount: swapping the type later would remount the page.
    const [Component] = useState<ComponentType<P>>(() => loaded ?? LazyComponent)
    return <Component {...props} />
  }

  return Object.assign(Preloadable, { preload })
}

/** Fetch each one in turn while the app is idle, so none of them competes with
 *  the first screen. Returns the function that stops it. */
export function preloadWhenIdleBlock(components: { preload: () => Promise<unknown> }[]): () => void {
  const queue = [...components]
  let stopped = false
  let cancel: () => void = () => {}

  const next = () => {
    const component = queue.shift()
    if (stopped || !component) return
    // A failed preload is not an error here: opening the page tries again.
    void component.preload().catch(() => {}).then(schedule)
  }

  const schedule = () => {
    if (stopped || queue.length === 0) return
    if (typeof window.requestIdleCallback === 'function') {
      const handle = window.requestIdleCallback(next, { timeout: 2_000 })
      cancel = () => window.cancelIdleCallback(handle)
    } else {
      // WebKit (iOS) has no requestIdleCallback.
      const handle = window.setTimeout(next, 200)
      cancel = () => window.clearTimeout(handle)
    }
  }

  schedule()
  return () => {
    stopped = true
    cancel()
  }
}
