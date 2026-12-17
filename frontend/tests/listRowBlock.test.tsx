// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ListRowBlock } from '@/components/lego_blocks/units/ui/ListBlock'
import { useSessionStateBlock } from '@/components/lego_blocks/hooks/shared/useSessionStateBlock'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
afterEach(() => { document.body.innerHTML = ''; sessionStorage.clear() })

const draw = (node: React.ReactNode) => {
  const root = createRoot(document.body.appendChild(document.createElement('div')))
  act(() => root.render(node))
  return root
}

describe('a list row', () => {
  it('says it folds only when it does', () => {
    const onClick = vi.fn()
    draw(<><ListRowBlock title="folds" expanded={false} onClick={onClick} /><ListRowBlock title="opens" onClick={onClick} /></>)
    const [folds, opens] = [...document.querySelectorAll('button')]
    expect(folds.getAttribute('aria-expanded')).toBe('false')
    expect(opens.hasAttribute('aria-expanded')).toBe(false)
    act(() => folds.click())
    expect(onClick).toHaveBeenCalledOnce()
  })
})

describe('session state', () => {
  it('is kept even when it is set after its component is gone', () => {
    let set: (value: (current: string) => string) => void = () => undefined
    const Box = () => { const [, setDraft] = useSessionStateBlock('draft', ''); set = setDraft; return null }
    const root = draw(<Box />)
    act(() => set(() => ''))
    act(() => root.unmount())
    set(current => current || 'what failed to send')
    expect(sessionStorage.getItem('draft')).toBe('"what failed to send"')
  })
})
