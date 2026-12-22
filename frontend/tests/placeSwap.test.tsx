// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, renderHook } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useNavigate, type NavigateFunction } from 'react-router-dom'
import KeptPlacesBlock from '@/components/lego_blocks/units/KeptPlacesBlock'
import { usePlaceScrollBlock, usePushedPageScrollBlock } from '@/components/lego_blocks/hooks/units/usePlaceScrollBlock'

// A switch between places is an instant swap, made in one place for every tab (KeptLayerBlock,
// switching-places.md). Found 2026-12-22 in the Mac app: leaving F9 on its Feed, with an article's
// web page open, for Home showed both at once for a moment, see-through over each other. And on
// the iPhone a place opened after a long Home kept Home's scroll, 890pt down, and looked blank.

let shellNavigate: NavigateFunction
function Shell() {
  shellNavigate = useNavigate()
  return null
}

const ROUTES = (
  <Routes>
    <Route path="/" element={<div data-page="home">Home</div>} />
    <Route path="/tab/:id" element={<div data-page="f9">Feed<iframe title="article" src="about:blank" /></div>} />
    <Route path="/tools" element={<div data-page="tools">Tools</div>} />
  </Routes>
)

const shown = (el: Element | null) => {
  for (let at = el; at; at = at.parentElement) {
    const style = (at as HTMLElement).style
    if (style?.visibility === 'hidden' || style?.opacity === '0' || (at as HTMLElement).inert) return false
  }
  return Boolean(el)
}

describe('a place switch is an instant swap', () => {
  afterEach(cleanup)

  it('F9 with a web view open, then Home: never a moment with both on screen', () => {
    render(
      <MemoryRouter initialEntries={['/tab/f9']}>
        <Shell />
        <KeptPlacesBlock budget={2} alwaysKept={new Set(['/tab/f9'])} homeIsCanvas routes={ROUTES} showRoutes />
      </MemoryRouter>,
    )
    const page = (name: string) => document.querySelector(`[data-page="${name}"]`)
    expect(shown(page('f9'))).toBe(true)
    // Every DOM change is looked at as it lands, so a state between two commits would be caught too.
    const both: string[] = []
    const observer = new MutationObserver(() => { if (shown(page('f9')) && shown(page('home'))) both.push('both shown') })
    observer.observe(document.body, { subtree: true, childList: true, attributes: true })
    act(() => { void shellNavigate('/') })
    act(() => { void shellNavigate('/tab/f9') })
    act(() => { void shellNavigate('/tools') })
    observer.disconnect()
    expect(both).toEqual([])
    expect(shown(page('tools'))).toBe(true)
    expect(shown(page('f9'))).toBe(false)
    // The web view inside the hidden place: unseen whatever it says itself, inert, and clipped.
    const layer = document.querySelector('iframe')!.closest('[data-ltm-kept-place]') as HTMLElement
    expect(layer.style).toMatchObject({ visibility: 'hidden', opacity: '0', overflow: 'hidden' })
    expect(layer.inert).toBe(true)
    act(() => { void shellNavigate('/tab/f9') })
    expect(layer.inert).toBe(false)
    expect(layer.style.cssText).toBe('')
  })
})

describe('each place keeps its own scroll', () => {
  function scroller() {
    const el = document.createElement('div')
    let top = 0
    Object.defineProperty(el, 'scrollTop', { get: () => top, set: (v: number) => { top = v } })
    return { el, scrollTo: (v: number) => { top = v; el.dispatchEvent(new Event('scroll')) } }
  }

  it('a place comes back where it was left, and a new place starts at the top', () => {
    const { el, scrollTo } = scroller()
    const ref = { current: el }
    const { rerender } = renderHook(({ place, keeps }) => usePlaceScrollBlock(ref, place, keeps), { initialProps: { place: '/', keeps: true } })
    scrollTo(890) // Home, scrolled down to its Feed tile
    rerender({ place: '/tab/f9', keeps: true })
    expect(el.scrollTop).toBe(0) // F9's Feed opens at its top, not 890pt down
    scrollTo(120)
    rerender({ place: '/', keeps: true })
    expect(el.scrollTop).toBe(890)
    rerender({ place: '/tab/f9', keeps: true })
    expect(el.scrollTop).toBe(120)
    rerender({ place: '/tools', keeps: false })
    expect(el.scrollTop).toBe(0)
    scrollTo(300)
    rerender({ place: '/', keeps: true })
    rerender({ place: '/tools', keeps: false })
    expect(el.scrollTop).toBe(0) // drawn new: no memory of the last time
  })
})

describe('a page pushed inside a place opens at its top', () => {
  afterEach(() => document.querySelector('main.ltm-app-main')?.remove())

  // Found 2026-12-22 in the iPhone Simulator: Settings' list scrolled, then Accounts (or F9's
  // page) pushed from it opened as far down as the list had been, its title under the clock.
  it('the list is left where it was, the page starts at 0, and Back gives the list its place', () => {
    const main = document.createElement('main')
    main.className = 'ltm-app-main'
    let top = 0
    Object.defineProperty(main, 'scrollTop', { get: () => top, set: (v: number) => { top = v } })
    document.body.append(main)
    const { rerender } = renderHook(({ pushed, active }) => usePushedPageScrollBlock(pushed, active), { initialProps: { pushed: false, active: true } })
    top = 60 // the list, scrolled
    rerender({ pushed: true, active: true }) // Accounts pushed
    expect(top).toBe(0)
    top = 200 // the page, read down
    rerender({ pushed: false, active: true }) // Back
    expect(top).toBe(60)
    rerender({ pushed: true, active: false }) // behind another place: not its scroller to touch
    expect(top).toBe(60)
  })
})
