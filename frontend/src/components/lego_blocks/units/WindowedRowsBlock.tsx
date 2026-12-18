import { cloneElement, isValidElement, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react'

/**
 * A long run of sibling rows, drawn only near what can be seen.
 *
 * The rows are cut into blocks of CHUNK. Blocks within OVERSCAN_PX of the visible part of the
 * nearest scrolling box are drawn; the rest become one empty spacer each run, as tall as the rows
 * it stands for (measured once drawn, estimated from the average row before that). The rows stay
 * direct siblings with no wrapper, so CSS that pairs neighbouring rows (the explorer's stepped
 * selection blocks) sees exactly what it saw before. A block holding one of `keepPaths` (a row's
 * `data-path`: the selected row, the one being renamed or dropped on) is always drawn, so focus,
 * rename and drop never lose their row. Under WINDOWED_ROWS_MIN rows everything is drawn as is.
 *
 * Why blocks and not single rows: a spacer swap per block, not per row, keeps scrolling to a few
 * React commits a second, and a block of 100 rows is ~3,000 px, so one is always ready past the edge.
 */
const CHUNK = 100
export const WINDOWED_ROWS_MIN = 400
const OVERSCAN_PX = 1200
const FIRST_ROW_ESTIMATE_PX = 30

type Props = { rows: ReactNode[]; keepPaths: ReadonlyArray<string | null | undefined> }

const keyOf = (row: ReactNode) => (isValidElement(row) ? String(row.key) : '')
const pathOf = (row: ReactNode) => {
  const path = isValidElement(row) ? (row.props as Record<string, unknown>)['data-path'] : null
  return typeof path === 'string' ? path : null
}

function scrollRootOf(el: HTMLElement): HTMLElement | null {
  for (let node = el.parentElement; node; node = node.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node
  }
  return null
}

export function WindowedRowsBlock({ rows, keepPaths }: Props) {
  const windowed = rows.length >= WINDOWED_ROWS_MIN
  const chunkCount = Math.ceil(rows.length / CHUNK)
  const [range, setRange] = useState<readonly [number, number]>([0, 0])
  const heightsRef = useRef(new Map<string, number>())
  const rowPxRef = useRef(FIRST_ROW_ESTIMATE_PX)
  const boxRef = useRef<HTMLElement | null>(null)
  const updateRef = useRef<() => void>(() => {})

  const chunkId = (i: number) => {
    const end = Math.min(rows.length, (i + 1) * CHUNK)
    return `${keyOf(rows[i * CHUNK])}|${keyOf(rows[end - 1])}|${end - i * CHUNK}`
  }
  const heightOf = (i: number) => heightsRef.current.get(chunkId(i)) ?? Math.min(CHUNK, rows.length - i * CHUNK) * rowPxRef.current

  const keepKey = keepPaths.filter(Boolean).join('\n')
  const keepChunks = useMemo(() => {
    const kept = new Set<number>()
    if (!windowed || !keepKey) return kept
    const wanted = new Set(keepKey.split('\n'))
    rows.forEach((row, i) => {
      const path = pathOf(row)
      if (path && wanted.has(path)) kept.add(Math.floor(i / CHUNK))
    })
    return kept
  }, [rows, keepKey, windowed])

  /** Measure the drawn blocks, then pick the blocks near the view. */
  updateRef.current = () => {
    const box = boxRef.current
    if (!windowed || !box?.isConnected) return
    const boxTop = box.getBoundingClientRect().top
    const anchors = [...box.querySelectorAll<HTMLElement>(':scope > [data-windowed-chunk], :scope > [data-windowed-gap]')]
    let measuredPx = 0
    let measuredRows = 0
    anchors.forEach((el, k) => {
      const chunk = el.dataset.windowedChunk
      if (chunk === undefined) return
      const i = Number(chunk)
      const next = anchors[k + 1]
      const nextStart = next ? Number(next.dataset.windowedChunk ?? next.dataset.windowedGap) : chunkCount
      if (nextStart !== i + 1) return // a row that dropped the marker: do not guess
      const bottom = next ? next.getBoundingClientRect().top : box.getBoundingClientRect().bottom
      const px = bottom - el.getBoundingClientRect().top
      if (px <= 0) return
      heightsRef.current.set(chunkId(i), px)
      measuredPx += px
      measuredRows += Math.min(CHUNK, rows.length - i * CHUNK)
    })
    if (measuredRows > 0) rowPxRef.current = measuredPx / measuredRows
    if (heightsRef.current.size > 4000) heightsRef.current.clear()

    const root = scrollRootOf(box)
    const viewTop = root ? root.getBoundingClientRect().top : 0
    const viewHeight = root ? root.clientHeight : window.innerHeight
    const from = viewTop - boxTop - OVERSCAN_PX
    const to = from + viewHeight + 2 * OVERSCAN_PX
    let first = chunkCount - 1
    let last = 0
    for (let i = 0, top = 0; i < chunkCount; i++) {
      const bottom = top + heightOf(i)
      if (bottom > from && top < to) {
        first = Math.min(first, i)
        last = i
      }
      top = bottom
    }
    if (first > last) first = last
    if (first !== range[0] || last !== range[1]) setRange([first, last])
  }

  useLayoutEffect(() => {
    updateRef.current()
  })

  useEffect(() => {
    const box = boxRef.current
    if (!windowed || !box) return
    const root = scrollRootOf(box)
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        updateRef.current()
      })
    }
    const target: HTMLElement | Window = root ?? window
    target.addEventListener('scroll', onScroll, { passive: true })
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(onScroll)
    resize?.observe(root ?? document.documentElement)
    return () => {
      target.removeEventListener('scroll', onScroll)
      resize?.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [windowed])

  if (!windowed) return <>{rows}</>

  const out: ReactNode[] = []
  let gapStart = -1
  let gapPx = 0
  const flushGap = () => {
    if (gapStart < 0) return
    out.push(
      <div
        key={`windowed-gap-${gapStart}`}
        aria-hidden="true"
        data-windowed-gap={gapStart}
        style={{ height: gapPx }}
        ref={(node) => { if (node?.parentElement) boxRef.current = node.parentElement }}
      />,
    )
    gapStart = -1
    gapPx = 0
  }
  for (let i = 0; i < chunkCount; i++) {
    const drawn = (i >= range[0] && i <= range[1]) || keepChunks.has(i)
    if (!drawn) {
      if (gapStart < 0) gapStart = i
      gapPx += heightOf(i)
      continue
    }
    flushGap()
    const slice = rows.slice(i * CHUNK, (i + 1) * CHUNK)
    const head = slice[0]
    out.push(isValidElement(head) ? cloneElement(head as ReactElement<Record<string, unknown>>, { 'data-windowed-chunk': i }) : head, ...slice.slice(1))
  }
  flushGap()
  return <>{out}</>
}
