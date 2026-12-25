// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { EmptyStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { TabPageBlock } from '@/components/lego_blocks/units/ui/TabPageBlock'

afterEach(cleanup)

const add = { key: 'add', label: 'Add laptop', primary: true, onClick: vi.fn() }
const help = { key: 'help', label: 'Import', onClick: vi.fn() }
const page = (isEmpty: boolean) => <TabPageBlock title="Best" actions={[add, help]}>{isEmpty ? <EmptyStateBlock title="No laptops yet" action={add} /> : <p>One</p>}</TabPageBlock>

it('an empty page offers a thing once, in the middle; the header has it again with the first record', () => {
  const { rerender } = render(page(true))
  expect(screen.getAllByRole('button', { name: 'Add laptop' })).toHaveLength(1)
  expect(screen.getByRole('button', { name: 'Add laptop' }).closest('header')).toBeNull()
  expect(screen.getByRole('button', { name: 'Import' }).closest('header')).not.toBeNull()
  rerender(page(false))
  expect(screen.getByRole('button', { name: 'Add laptop' }).closest('header')).not.toBeNull()
})
