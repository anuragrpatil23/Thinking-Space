import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'

// The window comes first. Installing schedules and the command line tool runs programs one after
// another (launchctl and pmset, for every schedule), and until 2026-12-23 the window waited for all of it.

const main = readFileSync(resolve(__dirname, '../electron/src/index.ts'), 'utf8')
const at = (words: string) => {
  const found = main.indexOf(words)
  expect(found, words).toBeGreaterThan(0)
  return found
}

it('main opens the window before it installs anything', () => {
  const window = at('await myCapacitorApp.init()')
  expect(at('await installAtStartBlock()')).toBeGreaterThan(window)
  expect(main).not.toMatch(/await (provisionCliBlock|armAllPmsetWakesBlock)\(/)
})

it('the Mac is woken for schedules only once they are installed', () => {
  const steps = readFileSync(resolve(__dirname, '../electron/src/lego_blocks/startInstallsBlock.ts'), 'utf8')
  const order = ['await provisionSchedulerBlock()', 'await provisionCliBlock()', 'await provisionSettledBlock()', 'await armAllPmsetWakesBlock('].map((step) => steps.indexOf(step))
  expect(order[0]).toBeGreaterThan(0)
  expect(order).toEqual([...order].sort((a, b) => a - b))
})

it('a schedule is deleted only once no provisioning runs', () => {
  const schedules = readFileSync(resolve(__dirname, '../electron/src/lego_blocks/schedulesIpcBlock.ts'), 'utf8')
  const start = schedules.indexOf("ipcMain.handle('schedules:delete'")
  expect(start).toBeGreaterThan(0)
  const remove = schedules.slice(start)
  expect(remove.indexOf('await provisionSettledBlock()')).toBeGreaterThan(0)
  expect(remove.indexOf('await provisionSettledBlock()')).toBeLessThan(remove.indexOf('await removePlistBlock('))
})

it('what the window needs still comes before it', () => {
  const window = at('await myCapacitorApp.init()')
  for (const step of ['setupContentSecurityPolicy(\n', 'setupWebviewSessionPermissions();', 'setupVaultHtmlPageSessionBlock(\n', 'authorizeVaultRootBlock(resolve']) expect(at(step)).toBeLessThan(window)
})
