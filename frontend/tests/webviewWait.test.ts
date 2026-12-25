import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { expect, it, vi } from 'vitest'
import { webviewWaitBlock } from '@/services/lego_blocks/units/webviewWaitBlock'

// A page that was closed while the app waited for a scroll or a key in it stayed in memory, header and all: Electron never lets go of
// the unanswered question. Twenty-four pages opened held 1,900 elements.

setFlagsFromString('--expose_gc')
const gc = runInNewContext('gc') as () => void
/** The tests' library is older than this. */
const WeakRefOf = (globalThis as unknown as { WeakRef: new (held: object) => { deref(): object | undefined } }).WeakRef

/** The pages' questions, kept as Electron keeps them. */
const kept: Array<{ answer: (value: unknown) => void; promise: Promise<unknown> }> = []
const page = () => ({ executeJavaScript: () => { let answer = (_: unknown) => {}; const promise = new Promise<unknown>(resolve => { answer = resolve }); kept.push({ answer, promise }); return promise } })

it('gives the answers one after another, and none once nobody waits', async () => {
  const wait = webviewWaitBlock(page())
  const first = wait.ask('scroll')
  kept[kept.length - 1].answer(true)
  expect(await first).toBe(true)
  const heard = vi.fn()
  void wait.ask('scroll').then(heard)
  wait.stop()
  kept[kept.length - 1].answer(false)
  await new Promise(resolve => setTimeout(resolve, 5))
  expect(heard).not.toHaveBeenCalled()
  const failing = webviewWaitBlock({ executeJavaScript: () => Promise.reject(new Error('gone')) })
  await expect(failing.ask('scroll')).rejects.toThrow('gone')
  expect(() => webviewWaitBlock({ executeJavaScript: () => { throw new Error('not loaded yet') } }).ask('scroll')).toThrow('not loaded yet')
})

it('an unanswered question holds neither the page nor who asked', async () => {
  const gone: Array<{ deref(): object | undefined }> = []
  const open = () => {
    const webview = page()
    const wait = webviewWaitBlock(webview)
    void (async () => { await wait.ask('scroll'); expect(webview).toBeDefined() })()
    gone.push(new WeakRefOf(webview))
    wait.stop()
  }
  for (let i = 0; i < 5; i++) open()
  await new Promise(resolve => setTimeout(resolve, 20))
  gc()
  expect(gone.filter(each => each.deref())).toEqual([])
  expect(kept.length).toBeGreaterThanOrEqual(5)
})
