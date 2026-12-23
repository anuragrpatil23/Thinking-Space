// Quitting waits for everything that is still being saved in the window, not
// for the first that answers. docs/contracts/DURABILITY.md.

import { beforeEach, expect, it, vi } from 'vitest'

type Listener = (event: unknown, data: unknown) => void
type Api = { onFlushBeforeQuit: (handler: (done: () => void) => void) => () => void }
const fake = vi.hoisted(() => ({ api: null as unknown, listeners: new Map<string, Set<unknown>>(), sent: [] as string[] }))
const electron = vi.hoisted(() => () => {
  const ipcRenderer = {
    on: (channel: string, listener: unknown) => { fake.listeners.set(channel, (fake.listeners.get(channel) ?? new Set()).add(listener)) },
    removeListener: (channel: string, listener: unknown) => { fake.listeners.get(channel)?.delete(listener) },
    send: (channel: string) => { fake.sent.push(channel) },
    invoke: async () => undefined,
  }
  const contextBridge = { exposeInMainWorld: (name: string, api: unknown) => { if (name === 'electronAPI') fake.api = api } }
  const all = { ipcRenderer, contextBridge, webUtils: {}, webFrame: {} }
  return { ...all, default: all }
})
vi.mock('electron', () => electron())
vi.mock('../electron/node_modules/electron', () => electron())

const settle = () => new Promise(resolve => setTimeout(resolve, 0))
const quit = async () => { for (const listener of fake.listeners.get('app:flush-before-quit') ?? []) (listener as Listener)({}, { ackChannel: 'ack' }); await settle() }

beforeEach(async () => {
  vi.resetModules()
  fake.listeners.clear()
  fake.sent.length = 0
  await import('../electron/src/preload')
})

it('answers when all have saved, once', async () => {
  const api = fake.api as Api
  let boardSaved = () => {}
  api.onFlushBeforeQuit(done => done())
  api.onFlushBeforeQuit((done) => { boardSaved = done })
  await quit()
  expect(fake.sent).toEqual([])
  boardSaved()
  boardSaved()
  await settle()
  expect(fake.sent).toEqual(['ack'])
})

it('does not wait for one that is gone or fails', async () => {
  const api = fake.api as Api
  api.onFlushBeforeQuit(() => {})()
  api.onFlushBeforeQuit(() => { throw new Error('broken') })
  api.onFlushBeforeQuit(done => done())
  await quit()
  expect(fake.sent).toEqual(['ack'])
})
