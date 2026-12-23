import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { invokeSandboxedExtensionActionBlock } from '../electron/src/lego_blocks/extensionRuntimeSandboxBlock'

// An extension's code runs in the main process: what it may reach is what it is handed, and nothing behind it.
let vault = ''
beforeAll(() => { vault = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-ext-')); fs.mkdirSync(path.join(vault, '.extensions/x'), { recursive: true }) })
afterAll(() => fs.rmSync(vault, { recursive: true, force: true }))

const runCapability = vi.fn(async (asked: { request: { input: object } }): Promise<unknown> => ({ ok: true, data: { got: asked.request.input } }))
const run = (source: string, input: Record<string, unknown> = {}, entry = 'run.js') => {
  if (entry === 'run.js') fs.writeFileSync(path.join(vault, '.extensions/x/run.js'), source)
  return invokeSandboxedExtensionActionBlock({ vaultRoot: vault, extensionId: 'x', extensionRegistryKey: 'x', extensionPermissions: ['organizer:read'], runtimeEntry: entry, runtimeHandler: 'go', actionId: 'go', input }, { runCapability })
}
const action = (body: string) => `module.exports = { actions: { go: async (input, { host, context, actionId }) => { ${body} } } }`

describe('an extension', () => {
  it('gets its input and the app\'s answers, and gives back plain data', async () => {
    expect(await run(action('console.log("hi", input); const a = await host.invokeCapability("organizer.node.get", { id: input.id }); return { a, actionId, v: host.apiVersion }'), { id: 'n1' }))
      .toMatchObject({ ok: true, data: { a: { got: { id: 'n1' } }, actionId: 'go', v: '1' } })
    expect(await run(action(''))).toMatchObject({ ok: true, data: null })
    expect(await run('module.exports = { actions: {} }')).toMatchObject({ ok: false, error: { code: 'RUNTIME_HANDLER_NOT_FOUND' } })
    expect(await run(action('throw new Error("no luck")'))).toMatchObject({ ok: false, error: { message: 'no luck' } })
  })

  it('is refused what it has no permission for, and says which', async () => {
    expect(await run(action('return host.invokeCapability("organizer.node.delete", {})'))).toMatchObject({ ok: false, blocked: true, requiredPermissions: ['organizer:write'], error: { code: 'EXTENSION_PERMISSION_BLOCKED' } })
    runCapability.mockResolvedValueOnce({ ok: false, error: { message: 'gone' } })
    expect(await run(action('return host.invokeCapability("organizer.node.get", {})'))).toMatchObject({ ok: false, error: { code: 'RUNTIME_EXECUTION_FAILED', message: 'gone' } })
  })

  it('finds no way to Node behind anything it is handed', async () => {
    const reach = (thing: string) => action(`const out = (${thing}).constructor.constructor("return typeof pro" + "cess")(); return out;`)
    for (const thing of ['host', 'host.invokeCapability', 'input', 'context', 'module', 'console', 'console.log', 'globalThis', 'host.invokeCapability("organizer.node.get", {})', 'await host.invokeCapability("organizer.node.get", {})', 'await host.invokeCapability("nope", {}).catch(e => e)']) {
      const answer = await run(reach(thing))
      // Either no code from text at all, or the room's own world, which has no process
      expect(answer.ok ? answer.data : 'refused', thing).not.toBe('object')
    }
    // A thenable is handed the functions that settle it: they must be the room's own
    expect(await run('module.exports = { actions: { go: () => ({ then(done) { done(done.constructor("return typeof pro" + "cess")()) } }) } }')).toMatchObject({ ok: false })
    // Changing the language under the app does not hand anything over either
    const patched = await run(`let seen = []; const p = Promise.prototype.then; Promise.prototype.then = function (...a) { seen.push(...a); return p.apply(this, a) }; Array.prototype[Symbol.iterator] = null; ${action('return seen.map(f => { try { return f.constructor("return typeof pro" + "cess")() } catch { return "refused" } })')}`)
    if (patched.ok) expect(patched.data).not.toContain('object')
  })

  it('cannot hold the app up, or be read from outside its folder', async () => {
    expect(await run('while (true) {}')).toMatchObject({ ok: false, error: { message: expect.stringContaining('timed out') } })
    fs.writeFileSync(path.join(vault, 'outside.js'), action('return 1'))
    for (const entry of ['../../outside.js', '../x-evil/run.js', '/../../outside.js']) expect(await run('', {}, entry)).toMatchObject({ ok: false, error: { message: expect.stringMatching(/stay inside|traversal/) } })
    expect(await run(`// ${'x'.repeat(300 * 1024)}`)).toMatchObject({ ok: false, error: { code: 'RUNTIME_ENTRY_TOO_LARGE' } })
  })
})
