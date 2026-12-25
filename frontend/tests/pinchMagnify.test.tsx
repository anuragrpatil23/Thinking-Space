// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SettingsAppearanceSectionBlock from '@/components/lego_blocks/integrations/SettingsAppearanceSectionBlock'
import { backToNormalSizeBlock, startPinchMagnifyBlock } from '@/services/lego_blocks/units/pinchMagnifyBlock'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let asked: boolean[]
let seen: EventTarget & { scale: number }
const magnify = (scale: number) => { seen.scale = scale; seen.dispatchEvent(new Event('resize')) }
const isMarked = () => document.documentElement.hasAttribute('data-magnified')

beforeEach(() => {
  localStorage.clear()
  asked = []
  seen = Object.assign(new EventTarget(), { scale: 1 })
  vi.stubGlobal('visualViewport', seen)
  vi.stubGlobal('electronAPI', { appPinchZoomSet: (on: boolean) => { asked.push(on) } })
})
afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = ''; document.documentElement.removeAttribute('data-magnified') })

function drawSettings() {
  const box = document.body.appendChild(document.createElement('div'))
  const root = createRoot(box)
  act(() => root.render(<SettingsAppearanceSectionBlock colorModeId="light" themeId="classic" explorerSelectedColor="system" selectionColor="#3366ff" onExplorerSelectedColorChange={() => {}} setColorModeId={() => {}} setThemeId={() => {}} />))
  return { knob: () => box.querySelector<HTMLButtonElement>('[aria-label="Pinch to magnify"]'), leave: () => act(() => root.unmount()) }
}

describe('two fingers magnify the window', () => {
  it('is off until the switch in Settings is turned on, and stays as it was left', () => {
    startPinchMagnifyBlock()
    expect(asked).toEqual([false])
    const page = drawSettings()
    expect(page.knob()!.getAttribute('aria-checked')).toBe('false')
    act(() => page.knob()!.click())
    expect(asked).toEqual([false, true])
    page.leave()
    const again = drawSettings()
    expect(again.knob()!.getAttribute('aria-checked')).toBe('true')
    act(() => again.knob()!.click())
    expect(asked[asked.length - 1]).toBe(false)
    again.leave()
  })

  it('has no switch where the window cannot do it', () => {
    vi.stubGlobal('electronAPI', undefined)
    const page = drawSettings()
    expect(page.knob()).toBeNull()
    page.leave()
  })

  it('another page brings a magnified window back, and leaves one at normal size alone', () => {
    localStorage.setItem('ltm-pinch-magnify', 'on')
    backToNormalSizeBlock()
    expect(asked).toEqual([])
    magnify(2)
    backToNormalSizeBlock()
    expect(asked).toEqual([false, true])
  })

  it('marks the page only while it is magnified, and follows another window', () => {
    startPinchMagnifyBlock()
    magnify(1.6)
    expect(isMarked()).toBe(true)
    magnify(1)
    expect(isMarked()).toBe(false)
    localStorage.setItem('ltm-pinch-magnify', 'on')
    window.dispatchEvent(new StorageEvent('storage', { key: 'ltm-pinch-magnify' }))
    expect(asked[asked.length - 1]).toBe(true)
  })
})
