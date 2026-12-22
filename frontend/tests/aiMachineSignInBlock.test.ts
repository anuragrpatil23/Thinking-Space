import { describe, expect, it, vi } from 'vitest'
import { machineSignInBlock } from '../electron/src/lego_blocks/aiMachineSignInBlock'

vi.mock('electron', () => ({ app: { getPath: () => '/tmp' } }))

const signIn = (accessToken: string, minutes: number, refreshToken = 'refresh') =>
  ({ accessToken, refreshToken, expiresAt: new Date(Date.now() + minutes * 60_000).toISOString() })

describe('a sign-in another program keeps on this Mac', () => {
  it('is read once while it lasts, also when asked twice at once', async () => {
    const read = vi.fn(async () => signIn('one', 60))
    const refresh = vi.fn()
    const get = machineSignInBlock(read, refresh)
    const [a, b] = await Promise.all([get(), get()])
    expect([a?.accessToken, b?.accessToken, (await get())?.accessToken]).toEqual(['one', 'one', 'one'])
    expect(read).toHaveBeenCalledTimes(1)
    expect(refresh).not.toHaveBeenCalled()
  })

  it('is refreshed in main when it has run out', async () => {
    const refresh = vi.fn(async () => signIn('two', 60))
    expect((await machineSignInBlock(async () => signIn('one', -1), refresh)())?.accessToken).toBe('two')
    expect(refresh).toHaveBeenCalledWith('refresh')
  })

  it('is no sign-in when it ran out and cannot be refreshed', async () => {
    expect(await machineSignInBlock(async () => signIn('one', -1, ''), vi.fn())()).toBeNull()
    expect(await machineSignInBlock(async () => signIn('one', -1), async () => { throw new Error('HTTP 400') })()).toBeNull()
  })
})
