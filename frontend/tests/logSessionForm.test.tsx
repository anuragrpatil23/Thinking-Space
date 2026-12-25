// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import ManualSessionEditModalBlock from '@/components/lego_blocks/integrations/ManualSessionEditModalBlock'
import { EmptyStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'

const store = vi.hoisted(() => ({ append: vi.fn(async () => true) }))
vi.mock('@/services/lego_blocks/integrations/manualSessionBlock', () => ({ appendManualSession: store.append, editManualSession: vi.fn(), deleteManualSession: vi.fn() }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', async original => ({ ...await original<object>(), getVaultFS: () => ({}) }))
afterEach(cleanup)

it('says what it is for, complains only after a try at saving, and stops once it is put right', async () => {
  const saved = vi.fn()
  render(<ManualSessionEditModalBlock knownProjects={[]} defaultDateIso="2026-03-04" onClose={() => {}} onSaved={saved} />)
  const press = () => act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Log session' })) })
  expect(screen.getByText(/without an AI/)).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
  await press()
  expect(screen.getByRole('alert').textContent).toMatch(/project/)
  expect(store.append).not.toHaveBeenCalled()
  fireEvent.change(screen.getByPlaceholderText('e.g. Painting'), { target: { value: 'Painting' } })
  expect(screen.queryByRole('alert')).toBeNull()
  await press()
  expect(store.append).toHaveBeenCalledTimes(1)
  expect(saved).toHaveBeenCalled()
})

it('an empty state can offer something without making it the main button', () => {
  const look = (quiet?: boolean) => {
    render(<EmptyStateBlock title="Nothing yet" action={{ label: 'Log session', onClick: () => {}, quiet }} />)
    const { className } = screen.getByRole('button')
    cleanup()
    return className
  }
  expect(look(true)).not.toBe(look())
})
