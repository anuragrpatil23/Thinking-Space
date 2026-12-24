// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import VaultUnreadableBannerBlock from '@/components/lego_blocks/integrations/VaultUnreadableBannerBlock'
import { ErrorStateBlock, StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'

afterEach(cleanup)

it('says once that the folder is gone, and tries the pages again when it is back', async () => {
  const page = vi.fn(), line = vi.fn(), other = vi.fn()
  const shown = (gone: boolean) => (
    <>
      {gone && <VaultUnreadableBannerBlock error="ENOENT: no such file or directory, scandir '/vault'" action={{ label: 'Try again', onClick: () => {} }} />}
      <ErrorStateBlock title="The list could not be read" description="ENOENT: no such file or directory, open 'a.md'" onRetry={page} />
      <StateLineBlock kind="failed" action={{ label: 'Try again', onClick: line }}>ENOENT: no such file or directory, open 'b.md'</StateLineBlock>
      <ErrorStateBlock title="Another trouble" description="The disk is full." onRetry={other} />
    </>
  )
  const { rerender } = render(shown(true))
  await act(async () => {})
  expect(screen.getAllByText(/It is not there/)).toHaveLength(1)
  expect(screen.queryByText('The list could not be read')).toBeNull()
  expect(screen.getByText('Another trouble')).toBeTruthy()
  expect(page).not.toHaveBeenCalled()
  rerender(shown(false))
  await act(async () => {})
  expect([page, line, other].map(retry => retry.mock.calls.length)).toEqual([1, 1, 0])
})
