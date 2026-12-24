// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { isNativeChromeImmersedBlock } from '@/services/lego_blocks/units/nativeChromeImmersionBlock'

const place = (inFront: boolean, ...titles: string[]) => (
  <RouteActivityProviderBlock active={inFront}>
    {titles.map(title => <DialogBlock key={title} title={title} onClose={() => {}} />)}
  </RouteActivityProviderBlock>
)

it('the bars go while a dialog is open, until the last one is closed', () => {
  const { rerender, unmount } = render(place(true, 'Rename', 'Sure?'))
  expect(isNativeChromeImmersedBlock()).toBe(true)
  rerender(place(true, 'Rename'))
  expect(isNativeChromeImmersedBlock()).toBe(true)
  rerender(place(true))
  expect(isNativeChromeImmersedBlock()).toBe(false)
  unmount()
})

it('a dialog left open in a place behind another does not take that one’s bars', () => {
  const { rerender, unmount } = render(place(true, 'Rename'))
  rerender(place(false, 'Rename'))
  expect(isNativeChromeImmersedBlock()).toBe(false)
  rerender(place(true, 'Rename'))
  expect(isNativeChromeImmersedBlock()).toBe(true)
  unmount()
  expect(isNativeChromeImmersedBlock()).toBe(false)
})
