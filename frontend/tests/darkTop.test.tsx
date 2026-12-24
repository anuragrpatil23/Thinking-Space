// @vitest-environment jsdom
// The clock, the bars and the keyboard are dark only while a dark page is in front: places stay loaded behind it.
import { cleanup, render } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, expect, it } from 'vitest'
import { useDarkTopBlock } from '@/components/lego_blocks/hooks/shared/useDarkTopBlock'
import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import { getTopChromeAppearanceBlock } from '@/services/lego_blocks/units/topChromeAppearanceBlock'

function Page({ dark }: { dark: boolean }) { useDarkTopBlock(dark); return null }
const places = (front: 'home' | 'note' | 'reels', night = true) => (
  <StrictMode>
    <RouteActivityProviderBlock active={front === 'home'}><Page dark={night} /></RouteActivityProviderBlock>
    <RouteActivityProviderBlock active={front === 'note'}><Page dark={false} /></RouteActivityProviderBlock>
    <RouteActivityProviderBlock active={front === 'reels'}><Page dark /></RouteActivityProviderBlock>
  </StrictMode>
)
const isDark = () => getTopChromeAppearanceBlock().dark
afterEach(cleanup)

it('follows the page in front, both ways, and nothing is left when they go', () => {
  const { rerender, unmount } = render(places('home'))
  expect(isDark()).toBe(true)
  rerender(places('note'))
  expect(isDark()).toBe(false)
  rerender(places('reels'))
  expect(isDark()).toBe(true)
  rerender(places('home'))
  expect(isDark()).toBe(true)
  rerender(places('home', false)) // the morning comes
  expect(isDark()).toBe(false)
  rerender(places('reels'))
  unmount()
  expect(isDark()).toBe(false)
})
