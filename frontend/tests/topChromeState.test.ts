// What the page tells the iPhone's and iPad's own bars, over and over while a folder is read.
import { expect, it, vi } from 'vitest'
import { setTopChromeStateBlock } from '@/services/lego_blocks/units/topChromeNativeBridgeBlock'

const shell = vi.hoisted(() => ({ told: [] as { syncCompleted?: number; personalTabsPayload?: string }[], fails: false }))
vi.mock('@capacitor/core', () => ({
  registerPlugin: () => ({
    setState: async (state: object) => {
      shell.told.push(state)
      if (shell.fails) throw new Error('no answer')
    },
  }),
}))

const last = () => shell.told[shell.told.length - 1]
const tab = (label: string) => ({ id: '/tab/garden', label, iconPng: 'aGVsbG8=', front: false })
const tell = async (label: string, syncCompleted: number) => {
  await setTopChromeStateBlock({ title: 'Home', syncCompleted, personalTabs: [tab(label)] }).catch(() => undefined)
  return last().personalTabsPayload
}

it('sends the icons of the person\'s tabs when they are news, not with every step of a count', async () => {
  expect(await tell('Garden', 0)).toContain('Garden')
  expect(await tell('Garden', 200)).toBeUndefined()
  expect(last().syncCompleted).toBe(200)
  expect(await tell('Greenhouse', 400)).toContain('Greenhouse')
  shell.fails = true
  expect(await tell('Garden', 600)).toContain('Garden')
  shell.fails = false
  expect(await tell('Garden', 800)).toContain('Garden')
  expect(await tell('Garden', 1000)).toBeUndefined()
})
