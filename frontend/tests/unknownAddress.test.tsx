// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, expect, it } from 'vitest'
import { UnknownAddressBlock } from '@/components/lego_blocks/units/UnknownAddressBlock'
import { registerMovedAddressBlock, resetMovedAddressesBlock } from '@/services/lego_blocks/units/movedAddressesBlock'

afterEach(() => { cleanup(); resetMovedAddressesBlock() })
const Here = () => { const at = useLocation(); return <p data-testid="at">{at.pathname + at.search}</p> }
const open = (address: string) => {
  render(<MemoryRouter initialEntries={[address]}><Routes><Route path="/" element={<Here />} /><Route path="/tab/new" element={<Here />} /><Route path="*" element={<UnknownAddressBlock />} /></Routes></MemoryRouter>)
  return screen.getByTestId('at').textContent
}

it('opens Home for a page that is gone', () => {
  expect(open('/thinking-organizer?projectRoot=a')).toBe('/')
})

it('opens a page that moved where it is now, with what was asked of it', () => {
  registerMovedAddressBlock('/old', '/tab/new')
  expect(open('/old?x=1')).toBe('/tab/new?x=1')
})
