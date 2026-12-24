// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { UnknownAddressBlock } from '@/components/lego_blocks/units/UnknownAddressBlock'
import { registerMovedAddressBlock, resetMovedAddressesBlock } from '@/services/lego_blocks/units/movedAddressesBlock'

const said = vi.hoisted(() => [] as string[])
vi.mock('@/services/lego_blocks/units/tabNoticeBlock', () => ({ showTabNoticeBlock: ({ text }: { text: string }) => said.push(text) }))

afterEach(() => { cleanup(); said.length = 0; resetMovedAddressesBlock() })
const Here = () => { const at = useLocation(); return <p data-testid="at">{at.pathname + at.search}</p> }
const open = (address: string) => {
  render(<MemoryRouter initialEntries={[address]}><Routes><Route path="/" element={<Here />} /><Route path="/tab/new" element={<Here />} /><Route path="*" element={<UnknownAddressBlock />} /></Routes></MemoryRouter>)
  return screen.getByTestId('at').textContent
}

it('opens Home for a page that is gone, and says so once', () => {
  expect(open('/thinking-organizer?projectRoot=a')).toBe('/')
  expect(said).toEqual(['That page isn’t here any more, so Home opened instead.'])
})

it('opens a page that moved where it is now, with what was asked of it', () => {
  registerMovedAddressBlock('/old', '/tab/new')
  expect(open('/old?x=1')).toBe('/tab/new?x=1')
  expect(said).toEqual([])
})
