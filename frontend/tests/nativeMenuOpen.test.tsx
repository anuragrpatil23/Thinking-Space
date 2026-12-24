// @vitest-environment jsdom
// A menu of the page is closed by a touch on the iPhone's and iPad's own bars, which the page does not hear.
import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useNativeMenuOpenBlock } from '@/components/lego_blocks/hooks/shared/useNativeMenuOpenBlock'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'

const shell = vi.hoisted(() => ({ told: [] as boolean[], press: null as (() => void) | null }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({ isCapacitorNative: () => true }))
vi.mock('@/services/lego_blocks/units/topChromeNativeBridgeBlock', () => ({
  setMenuOpenBlock: async (open: boolean) => { shell.told.push(open) },
  addTopChromeListenerBlock: async (name: string, act: () => void) => { if (name === 'topChromePressOutside') shell.press = act; return { remove: async () => { shell.press = null } } },
}))

function Page({ asks = false }: { asks?: boolean }) {
  useNativeMenuOpenBlock(true)
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)}>row</button>
      {open && !asks && <PopoverBlock anchor={{ x: 10, y: 10 }} role="menu" onClose={() => setOpen(false)}><button>Rename</button></PopoverBlock>}
      {open && asks && <DialogBlock title="Sure?" onClose={() => setOpen(false)}>words</DialogBlock>}
    </>
  )
}

beforeEach(() => { shell.told = [] })
afterEach(cleanup)

it('the shell is told at the start and when a menu is open, and its press closes it', () => {
  render(<Page />)
  expect(shell.told).toEqual([false])
  fireEvent.click(screen.getByText('row'))
  expect(shell.told).toEqual([false, true])
  act(() => shell.press!())
  expect(screen.queryByText('Rename')).toBeNull()
  expect(shell.told).toEqual([false, true, false])
})

it('a question that covers the page is not closed from the bars', () => {
  render(<Page asks />)
  fireEvent.click(screen.getByText('row'))
  act(() => shell.press!())
  expect(screen.getByText('words')).toBeTruthy()
  expect(shell.told).toEqual([false])
})
