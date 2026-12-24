import { useCallback, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'

const TOC_MIN_WIDTH = 160
const TOC_MAX_WIDTH = 480
const TOC_DEFAULT_WIDTH = 224

/** The width of a notebook's contents, dragged by the divider beside them. */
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
      const next = Math.max(TOC_MIN_WIDTH, Math.min(TOC_MAX_WIDTH, dividerStartWidth.current + delta))
      setWidth(next)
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

  return { width, startResize }
}
