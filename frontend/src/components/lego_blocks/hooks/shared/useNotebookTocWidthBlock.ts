import { useCallback, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react'

const TOC_MIN_WIDTH = 160
const TOC_MAX_WIDTH = 480
const TOC_DEFAULT_WIDTH = 224
const fit = (width: number) => Math.max(TOC_MIN_WIDTH, Math.min(TOC_MAX_WIDTH, width))

/** The width of a notebook's contents, dragged by the divider beside them, or stepped with its arrow keys. */
export function useNotebookTocWidthBlock() {
  const [width, setWidth] = useState(TOC_DEFAULT_WIDTH)
  const isDraggingDivider = useRef(false)
  const dividerStartX = useRef(0)
  const dividerStartWidth = useRef(0)

  const startResize = useCallback((e: ReactMouseEvent) => {
    e.preventDefault()
    isDraggingDivider.current = true
    dividerStartX.current = e.clientX
    dividerStartWidth.current = width

    function onMouseMove(ev: MouseEvent) {
      if (!isDraggingDivider.current) return
      const delta = ev.clientX - dividerStartX.current
      setWidth(fit(dividerStartWidth.current + delta))
    }

    function onMouseUp() {
      isDraggingDivider.current = false
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseup', onMouseUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }

    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    document.addEventListener('mousemove', onMouseMove)
    document.addEventListener('mouseup', onMouseUp)
  }, [width])

  const onKeyDown = useCallback((event: ReactKeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const step = event.shiftKey ? 32 : 16
    setWidth(now => fit(now + (event.key === 'ArrowLeft' ? -step : step)))
  }, [])

  return { width, divider: { onMouseDown: startResize, onKeyDown, 'aria-valuenow': width, 'aria-valuemin': TOC_MIN_WIDTH, 'aria-valuemax': TOC_MAX_WIDTH } }
}
