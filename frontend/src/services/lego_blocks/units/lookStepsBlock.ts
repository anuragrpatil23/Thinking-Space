// The look build's steps (VITE_LTM_LOOK_START=1, which no ship sets): what a script would do with a
// finger, for a Simulator nobody can tap. `ltm-look-steps` in localStorage is a JSON list, run in
// order once the app has drawn; what the shell's main looked like after each is written to
// `ltm-look-result`, read back from the app's web storage after it is stopped
// (docs/workflows/verify-a-change.md, "The iPhone Simulator").
//   [{ "wait": 4000 }, { "scroll": 890 }, { "wait": 800 }, { "go": "/tab/f9?subtab=feed" }, { "wait": 2000 }]
// `scroll` scrolls the shell's main, the one scroller every place shares; `go` changes the
// address as a tile or link does (the hash router follows it); `click` taps the element on
// screen reading exactly that text; `back` is the back gesture.

type LookStepBlock = { wait?: number; scroll?: number; go?: string; click?: string; back?: boolean }

function lookStateBlock() {
  const main = document.querySelector<HTMLElement>('main.ltm-app-main')
  const style = main ? getComputedStyle(main) : null
  const title = [...document.querySelectorAll('main h1')].find(h => !h.closest("[aria-hidden='true']"))
  return {
    route: window.location.hash,
    scrollTop: main ? Math.round(main.scrollTop) : null,
    paddingTop: style?.paddingTop ?? null,
    snap: style?.scrollSnapType ?? null,
    titleTop: title ? Math.round(title.getBoundingClientRect().top) : null,
    shown: [...document.querySelectorAll('[data-ltm-kept-place]')].filter(el => el.getAttribute('aria-hidden') !== 'true').map(el => el.getAttribute('data-ltm-kept-place')),
  }
}

export async function runLookStepsBlock(): Promise<void> {
  const raw = localStorage.getItem('ltm-look-steps')
  if (!raw) return
  const steps = JSON.parse(raw) as LookStepBlock[]
  const result: unknown[] = []
  for (const step of steps) {
    if (step.wait) await new Promise(resolve => setTimeout(resolve, step.wait))
    if (step.scroll !== undefined) {
      const main = document.querySelector<HTMLElement>('main.ltm-app-main')
      if (main) main.scrollTop = step.scroll
    }
    if (step.go) window.location.hash = `#${step.go}`
    if (step.click) {
      // The innermost element on screen whose text is exactly this, as a finger would find it.
      const wanted = step.click
      const hit = [...document.querySelectorAll<HTMLElement>('button, a, [role="button"], [role="link"], li, div, span')]
        .filter(el => el.textContent?.trim() === wanted && !el.closest("[aria-hidden='true']") && el.getBoundingClientRect().height > 0)
        .pop()
      ;(hit?.closest<HTMLElement>('button, a, [role="button"], [role="link"]') ?? hit)?.click()
    }
    // Back as the native shell gives it: the page pushed inside a tab first, else the history.
    if (step.back) {
      const { hasNativeBackHandlerBlock, invokeNativeBackHandlerBlock } = await import('@/components/lego_blocks/hooks/shared/useNativeBackHandlerBlock')
      if (!hasNativeBackHandlerBlock() || !invokeNativeBackHandlerBlock()) window.history.back()
    }
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    result.push({ step, ...lookStateBlock() })
    localStorage.setItem('ltm-look-result', JSON.stringify(result))
  }
}
