// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { purgeStaticWebSecretsBlock } from '@/services/lego_blocks/units/storageKeyBlock'

it('what an old Google sign-in left is taken away at the start, unread, and nothing else is', () => {
  const old = ['ltm-google-drive-auth', 'ltm-google-drive-oauth-client-id', 'ltm-google-drive-account-email']
  for (const key of [...old, 'ltm-app-theme']) localStorage.setItem(key, 'x')
  const read = vi.spyOn(Storage.prototype, 'getItem')
  purgeStaticWebSecretsBlock()
  expect(read).not.toHaveBeenCalled()
  read.mockRestore()
  expect(old.map(key => localStorage.getItem(key))).toEqual([null, null, null])
  expect(localStorage.getItem('ltm-app-theme')).toBe('x')
})
