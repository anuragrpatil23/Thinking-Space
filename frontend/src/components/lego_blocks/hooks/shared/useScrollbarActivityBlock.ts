import { useEffect, type RefObject } from 'react'

/** Marks the shell while anything in it scrolls, so the scrollbars show then and fade after (styles/shell.css). */
export function useScrollbarActivityBlock(shellRef: RefObject<HTMLElement>) {
  useEffect(() => {
    const shell = shellRef.current
    if (!shell) return

    let timer: number | null = null
    const clearScrollbarActivityTimeout = () => {
      if (timer === null) return
      window.clearTimeout(timer)
      timer = null
    }

    const markScrollActivity = () => {
      shell.classList.add('ltm-scrollbar-scrolling')
      clearScrollbarActivityTimeout()
      timer = window.setTimeout(() => {
        shell.classList.remove('ltm-scrollbar-scrolling')
        timer = null
      }, 340)
    }

    shell.addEventListener('scroll', markScrollActivity, { capture: true, passive: true })
    return () => {
      clearScrollbarActivityTimeout()
      shell.classList.remove('ltm-scrollbar-scrolling')
      shell.removeEventListener('scroll', markScrollActivity, true)
    }
  }, [shellRef])
}
