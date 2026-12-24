// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { useRef } from 'react'
import { useSteppedMotionBlock } from '@/components/lego_blocks/hooks/shared/useSteppedMotionBlock'
import { isSlowMotionBlock } from '@/services/lego_blocks/units/motionPaceBlock'
import { pictureRateBlock } from '@/services/lego_blocks/units/pictureRateBlock'
import Starfield from '@/components/lego_blocks/units/StarfieldBlock'
import { SaveStatusBlock } from '@/components/lego_blocks/units/SaveStatusBlock'
import { KeptLayerBlock } from '@/components/lego_blocks/units/KeptLayerBlock'
import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'

// Endless animations nobody needs at full speed. Measured 2026-12-23 on the real app: Home, untouched,
// took over half a processor, and an unseen spinner in New Note a tenth of one from every place.

beforeEach(() => { vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date', 'performance'] }) })
afterEach(() => { cleanup(); vi.useRealTimers() })

/** A movement from one keyframe to the next and back to back, `ms` long, now half way. */
const moving = (ms: number, ...values: Array<Partial<ComputedKeyframe>>) => ({
  getKeyframes: () => values.map((value, i) => ({ computedOffset: i / (values.length - 1), ...value })),
  getComputedTiming: () => ({ progress: 0.4, duration: ms }),
})
const drift = moving(3200, { transform: 'translateY(0px)' }, { transform: 'translateY(-7px)' }, { transform: 'translateY(0px)' })
const hop = moving(1400, { transform: 'none' }, { transform: 'translateY(-18px)' }, { transform: 'none' })

function held(effect?: unknown) {
  const animation = { effect, playState: 'running', currentTime: 0 as number | null, moves: 0, pause() { this.playState = 'paused' } }
  let at = 0
  Object.defineProperty(animation, 'currentTime', { get: () => at, set: (value: number) => { at = value; animation.moves++ } })
  return animation
}
function Scene({ animation }: { animation: unknown }) {
  const ref = useRef<HTMLDivElement | null>(null)
  useSteppedMotionBlock(ref)
  return <div ref={(el) => { ref.current = el; if (el) el.getAnimations = () => [animation as Animation] }} />
}

it('holds the animations and moves them on at most 30 times a second, at their own speed', () => {
  const animation = held()
  render(<Scene animation={animation} />)
  expect(animation.playState).toBe('paused')
  animation.moves = 0
  act(() => { vi.advanceTimersByTime(3000) })
  expect(animation.moves).toBeGreaterThan(20)
  expect(animation.moves).toBeLessThanOrEqual(91)
  expect(animation.currentTime).toBeGreaterThan(2800)
  expect(animation.currentTime).toBeLessThanOrEqual(3000)
})

it('shows half as many pictures while all of it drifts, at the same speed, and all of them for a hop', () => {
  for (const [effect, least, most] of [[drift, 40, 50], [hop, 80, 91]] as const) {
    const animation = held(effect)
    const { unmount } = render(<Scene animation={animation} />)
    animation.moves = 0
    act(() => { vi.advanceTimersByTime(3000) })
    expect(animation.moves).toBeGreaterThanOrEqual(least)
    expect(animation.moves).toBeLessThanOrEqual(most)
    expect(animation.currentTime).toBeGreaterThan(2800)
    unmount()
  }
})

it('knows slow from quick: a fade, a wave and what it cannot read are quick', () => {
  const slow = (effect: unknown) => isSlowMotionBlock([{ effect } as Animation])
  expect(slow(drift)).toBe(true)
  expect(slow(moving(18_000, { opacity: '1' }, { opacity: '1' }))).toBe(true)
  expect(slow(moving(500, { opacity: '0' }, { opacity: '1' }))).toBe(false)
  expect(slow(moving(600, { transform: 'rotate(-20deg)' }, { transform: 'rotate(20deg)' }))).toBe(false)
  expect(slow(moving(9000, { transform: 'scaleX(1)' }, { transform: 'scaleX(-1)' }))).toBe(false)
  expect(isSlowMotionBlock([{ effect: drift }, { effect: hop }] as unknown as Animation[])).toBe(false)
})

it('does nothing while its place is hidden', () => {
  const animation = held()
  const { rerender } = render(<RouteActivityProviderBlock active><Scene animation={animation} /></RouteActivityProviderBlock>)
  rerender(<RouteActivityProviderBlock active={false}><Scene animation={animation} /></RouteActivityProviderBlock>)
  animation.moves = 0
  act(() => { vi.advanceTimersByTime(5000) })
  expect(animation.moves).toBe(0)
})

it('rests when nobody has touched the app for a minute, and goes on at the next move', () => {
  const animation = held()
  render(<Scene animation={animation} />)
  act(() => { vi.advanceTimersByTime(61_000) })
  animation.moves = 0
  act(() => { vi.advanceTimersByTime(30_000) })
  expect(animation.moves).toBe(0)
  act(() => { window.dispatchEvent(new Event('pointermove')) })
  act(() => { vi.advanceTimersByTime(1000) })
  expect(animation.moves).toBeGreaterThan(5)
})

it('the shooting star rests with the moon: none while nobody touches the app, and again after a move', () => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never)
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  const frame = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1)
  const { container } = render(<Starfield />)
  const [sky, ...more] = container.querySelectorAll('canvas')
  expect(more, 'the stars themselves are no canvas: one that stands there is a layer for good').toEqual([])
  expect(container.querySelectorAll('circle').length).toBeGreaterThanOrEqual(60)
  const land = () => { const fly = frame.mock.lastCall?.[0]; for (let i = 0; fly && i < 91; i++) fly(0) }
  expect(sky.style.display, 'the canvas of a star in flight is there for no longer').toBe('none')
  act(() => { vi.advanceTimersByTime(61_000) })
  land()
  frame.mockClear()
  act(() => { vi.advanceTimersByTime(600_000) })
  expect(frame).not.toHaveBeenCalled()
  act(() => { window.dispatchEvent(new Event('pointermove')) })
  act(() => { vi.advanceTimersByTime(60_000) })
  expect(frame).toHaveBeenCalled()
  expect(sky.style.display).toBe('')
  land()
  expect(sky.style.display).toBe('none')
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('asks less of a weak machine, and of one that does not keep up', () => {
  const pace = pictureRateBlock({ cores: 8 })
  for (let i = 0; i < 100; i++) pace.tick(i % 5 === 0 ? 90 : 34)
  expect(pace.rate).toBe(30) // now and then late is any machine
  for (let i = 0; i < 8; i++) pace.tick(90)
  expect(pace.rate).toBe(10)
  expect(pace.restAfterMs).toBeLessThan(pictureRateBlock({ cores: 8 }).restAfterMs)
})

it('the save mark turns only while it says it is saving', () => {
  const turning = (el: HTMLElement) => el.querySelectorAll('.animate-spin').length
  for (const status of ['idle', 'saved', 'failed'] as const) {
    const { container, unmount } = render(<SaveStatusBlock status={status} reserveWhenIdle />)
    expect(turning(container), status).toBe(0)
    unmount()
  }
  expect(turning(render(<SaveStatusBlock status="saving" />).container)).toBe(1)
})

it('a place kept behind another is marked so that the stylesheet holds its animations', () => {
  const layer = () => document.querySelector('[data-ltm-kept-place="x"]')!
  const { rerender } = render(<KeptLayerBlock active layerKey="x" className="">page</KeptLayerBlock>)
  expect(layer().hasAttribute('data-ltm-place-hidden')).toBe(false)
  rerender(<KeptLayerBlock active={false} layerKey="x" className="">page</KeptLayerBlock>)
  expect(layer().hasAttribute('data-ltm-place-hidden')).toBe(true)
  const css = readFileSync(resolve(__dirname, '../src/themes/motion.css'), 'utf8')
  expect(css).toMatch(/\[data-ltm-place-hidden\] \*[^{]*\{ animation-play-state: paused !important; \}/)
})

it('Reduce Motion ends every transition with no time at all, for 1ms on every element makes each change of each one a transition', () => {
  const css = readFileSync(resolve(__dirname, '../src/themes/motion.css'), 'utf8')
  const everywhere = [...css.matchAll(/^\s*\*[^{]*\{([^}]*)\}/gm)].map((rule) => rule[1])
  expect(everywhere.length).toBeGreaterThan(0)
  for (const rule of everywhere) expect(rule).toMatch(/transition-duration: 0s !important; transition-delay: 0s !important;/)
})

it('the canvas’s edge glows run only while one shows', () => {
  const read = (file: string) => readFileSync(resolve(__dirname, '../src', file), 'utf8')
  expect(read('themes/motion.css')).toMatch(/\[data-canvas-edge\]\[data-active='false'\] \{ animation-play-state: paused !important; \}/)
  const edges = read('components/lego_blocks/units/CanvasEdgeGlowBlock.tsx').match(/<div [^>]*data-canvas-edge="[^>]*>/g) ?? []
  expect(edges).toHaveLength(4)
  for (const edge of edges) expect(edge).toContain('data-active="false"')
})
