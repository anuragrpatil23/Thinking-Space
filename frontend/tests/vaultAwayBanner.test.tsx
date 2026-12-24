// @vitest-environment jsdom
// The vault's folder is gone: said once, over every page, and the app goes on by itself when it is back.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import VaultAwayBannerBlock from '@/components/lego_blocks/integrations/VaultAwayBannerBlock'
import { DocumentProblemBlock } from '@/components/lego_blocks/units/DocumentStateBlock'
import { getVaultFS, resetVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { setVaultGoneBlock } from '@/services/lego_blocks/units/vaultGoneBlock'

let place = '/old'
let kept = '/old'
beforeEach(() => {
  place = '/old'
  kept = '/old'
  Object.defineProperty(window, 'electronAPI', { configurable: true, value: {
    isElectron: true,
    vaultRootGetPersisted: () => kept,
    // Main answers a moment later: whoever asks for the place before that gets the old one
    vaultRootSetPersisted: async (next: string) => { await Promise.resolve(); kept = next },
    selectVaultFolder: async () => '/new',
    exists: async (root: string) => root === place,
    write: async () => {},
  } })
  resetVaultFSInstance()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  act(() => setVaultGoneBlock(null))
  Reflect.deleteProperty(window, 'electronAPI')
})

const show = () => {
  const onBack = vi.fn()
  render(<><DocumentProblemBlock message="ENOENT: no such file or directory" /><VaultAwayBannerBlock syncError={undefined} onRetry={() => {}} onBack={onBack} /></>)
  return onBack
}
const save = () => act(async () => { await getVaultFS().write('a.md', 'x').catch(() => {}) })

it('is said once, and is over when the folder is back', async () => {
  vi.useFakeTimers()
  const onBack = show()
  place = ''
  await save()
  expect(screen.getAllByRole('alert')).toHaveLength(1)
  expect(screen.getByRole('alert').textContent).toContain('/old')
  place = '/old'
  await act(async () => { await vi.advanceTimersByTimeAsync(3_100) })
  expect(screen.queryByText('Your folder is not where it was')).toBeNull()
  expect(onBack).toHaveBeenCalledTimes(1)
})

it('goes on in the place the person chose', async () => {
  const onBack = show()
  place = '/new'
  await save()
  await act(async () => { screen.getByRole('button', { name: 'Choose folder…' }).click() })
  await waitFor(() => expect(onBack).toHaveBeenCalledTimes(1))
  await expect(getVaultFS().write('a.md', 'x')).resolves.toBeUndefined()
})
