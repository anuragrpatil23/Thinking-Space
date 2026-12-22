// @vitest-environment node
import { createServer } from 'node:net'
import { expect, it } from 'vitest'
import { openSocketBlock } from '@/services/lego_blocks/integrations/headlessChromeBlock'

it('a debugging connection that never opens is given up, not waited on for good', async () => {
  // it takes the connection and says nothing, as a Chrome just started now and then does
  const quiet = createServer((s) => { s.on('error', () => {}) }).listen(0, '127.0.0.1')
  await new Promise((r) => quiet.once('listening', r))
  const { port } = quiet.address() as { port: number }
  expect(await openSocketBlock(`ws://127.0.0.1:${port}/`, 500)).toBeUndefined()
  quiet.close()
}, 10000)
