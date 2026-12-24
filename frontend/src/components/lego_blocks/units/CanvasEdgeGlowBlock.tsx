import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'

import type { CanvasEdge } from '@/components/lego_blocks/hooks/shared/useInfiniteCanvasBlock'

export interface CanvasEdgeGlowHandle {
  /** Lights one edge for a moment. */
  flash: (edge: CanvasEdge) => void
}

const GLOW_MS = 160

const EDGE_CSS = `
  [data-canvas-edge] {
    position: absolute;
    pointer-events: none;
    opacity: 0;
    z-index: 5;
    mix-blend-mode: var(--canvas-edge-blend, screen);
    filter: blur(4px);
    border-radius: var(--ltm-page-corners, 0);
    /* Gone once faded out: see-through, a blended glow still has the whole canvas drawn into
       a picture of its own for as long as anything on it moves (weak-computers.md). */
    display: none;
    transition: opacity 420ms ease-out, display 420ms allow-discrete;
  }
  [data-canvas-edge][data-active="true"] {
    display: block;
    opacity: 1;
    transition: opacity 90ms ease-out;
  }
  @starting-style {
    [data-canvas-edge][data-active="true"] { opacity: 0; }
  }

  [data-canvas-edge="top"], [data-canvas-edge="bottom"] {
    left: 0; right: 0; height: 70px;
    background: linear-gradient(90deg,
      rgba(125,211,252,0.65) 0%,
      rgba(94,234,212,0.7)   25%,
      rgba(134,239,172,0.7)  50%,
      rgba(94,234,212,0.7)   75%,
      rgba(125,211,252,0.65) 100%);
    background-size: 220% 100%;
    animation: canvas-aurora-h 9s linear infinite;
  }
  [data-canvas-edge="top"] {
    top: 0;
    -webkit-mask-image: linear-gradient(to bottom, black 0%, transparent 100%);
    mask-image: linear-gradient(to bottom, black 0%, transparent 100%);
  }
  [data-canvas-edge="bottom"] {
    bottom: 0;
    -webkit-mask-image: linear-gradient(to top, black 0%, transparent 100%);
    mask-image: linear-gradient(to top, black 0%, transparent 100%);
  }

  [data-canvas-edge="left"], [data-canvas-edge="right"] {
    top: 0; bottom: 0; width: 70px;
    background: linear-gradient(180deg,
      rgba(125,211,252,0.65) 0%,
      rgba(94,234,212,0.7)   25%,
      rgba(134,239,172,0.7)  50%,
      rgba(94,234,212,0.7)   75%,
      rgba(125,211,252,0.65) 100%);
    background-size: 100% 220%;
    animation: canvas-aurora-v 9s linear infinite;
  }
  [data-canvas-edge="left"] {
    left: 0;
    -webkit-mask-image: linear-gradient(to right, black 0%, transparent 100%);
    mask-image: linear-gradient(to right, black 0%, transparent 100%);
  }
  [data-canvas-edge="right"] {
    right: 0;
    -webkit-mask-image: linear-gradient(to left, black 0%, transparent 100%);
    mask-image: linear-gradient(to left, black 0%, transparent 100%);
  }

  @keyframes canvas-aurora-h {
    from { background-position:   0% 0%; }
    to   { background-position: 220% 0%; }
  }
  @keyframes canvas-aurora-v {
    from { background-position: 0%   0%; }
    to   { background-position: 0% 220%; }
  }
`

/** The light at a canvas's edge when a move runs into it. Written to the page itself: a move must not draw the canvas again. */
const CanvasEdgeGlowBlock = forwardRef<CanvasEdgeGlowHandle>(function CanvasEdgeGlowBlock(_props, ref) {
  const edges = useRef<Record<CanvasEdge, HTMLDivElement | null>>({ top: null, right: null, bottom: null, left: null })
  const timers = useRef<Record<CanvasEdge, ReturnType<typeof setTimeout> | null>>({ top: null, right: null, bottom: null, left: null })

  useImperativeHandle(ref, () => ({
    flash: (edge) => {
      const el = edges.current[edge]
      if (!el) return
      el.dataset.active = 'true'
      const existing = timers.current[edge]
      if (existing) clearTimeout(existing)
      timers.current[edge] = setTimeout(() => {
        el.dataset.active = 'false'
        timers.current[edge] = null
      }, GLOW_MS)
    },
  }), [])

  useEffect(() => {
    const running = timers.current
    return () => { for (const timer of Object.values(running)) if (timer) clearTimeout(timer) }
  }, [])

  return (
    <>
      <style>{EDGE_CSS}</style>
      <div data-canvas-edge="top" data-active="false" aria-hidden ref={el => { edges.current.top = el }} />
      <div data-canvas-edge="right" data-active="false" aria-hidden ref={el => { edges.current.right = el }} />
      <div data-canvas-edge="bottom" data-active="false" aria-hidden ref={el => { edges.current.bottom = el }} />
      <div data-canvas-edge="left" data-active="false" aria-hidden ref={el => { edges.current.left = el }} />
    </>
  )
})

export default CanvasEdgeGlowBlock
