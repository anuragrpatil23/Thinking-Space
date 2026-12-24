import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderRunnerHelp } from '../scripts/agent/commandHelp'
import { buildCLIInvokePayload, resolveCommandShortcut } from '../scripts/agent/commandLineArgs'
import { answersInWords } from '../scripts/agent/plainAnswer'
import { createSettingsFilesBlock } from '@/services/lego_blocks/integrations/settingsFilesBlock'
import { registerTabCommandHostBlock, registerTabCommandsBlock, type TabCommandBlock } from '@/services/lego_blocks/units/tabCommandBlock'
import { CAPABILITY_REGISTRY, listCapabilitiesOrch } from '@/services/orchestrators/capabilityRegistryOrch'
import { invokeCapabilityOrch } from '@/services/orchestrators/capabilityRouterOrch'

// What a personal tab brings to `thinkspc` with a `command.ts` (docs/personal-tabs/COMMANDS.md),
// with a made-up tab. A checkout has none, and then nothing of it is there.

const add = vi.fn(async ({ text }: Record<string, string>) => ({ report: `Added ${text}.` }))
const plants: TabCommandBlock = {
  group: 'plants',
  commands: [
    { name: 'list', description: 'Every plant.', readOnly: true, switches: ['--all'] },
    { name: 'add', description: 'Add a plant.', readOnly: false, positions: ['bed', 'text'], fields: [{ flag: 'bed', required: true }, { flag: 'text', required: true }, { flag: 'as', required: true, missing: 'Say who you are: --as.' }] },
  ],
  create: host => ({ list: async () => ({ report: host.vaultRoot }), add }),
  settings: home => [{ name: 'plants.bed', page: 'tab:plants', label: 'Bed', kind: { type: 'switch' }, file: path.join(home, 'plants.json'), read: () => true, write: async () => undefined }],
}
const taken = CAPABILITY_REGISTRY.map(({ name }) => name)
const ask = (capability: string, input: object, dryRun = false) => invokeCapabilityOrch({ capability, input, dryRun, actor: { kind: 'agent', id: 'test' } } as never)
const names = () => listCapabilitiesOrch().map(({ name }) => String(name))

beforeEach(() => {
  registerTabCommandsBlock([plants], taken)
  add.mockClear()
  localStorageStandIn()
})
afterEach(() => { registerTabCommandHostBlock(null); registerTabCommandsBlock([], []); vi.unstubAllGlobals() })

function localStorageStandIn() {
  const kept = new Map([['ltm-capability-flags', '{"agent_capabilities_enabled":true}'], ['ltm-capability-feature-flags', '{"agent_capabilities_enabled":true}']])
  vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => { kept.set(key, value) }, removeItem: (key: string) => { kept.delete(key) } })
}

describe('a tab\'s own commands', () => {
  it('are not there without a tab', () => {
    registerTabCommandsBlock([], taken)
    expect(names()).toEqual(taken)
    expect(renderRunnerHelp()).not.toContain('plants')
  })

  it('are listed, typed as words and answered in words, like the app\'s', () => {
    expect(names()).toEqual([...taken, 'plants.list', 'plants.add'])
    expect(resolveCommandShortcut('plants', ['add', 'north', '-', '--as', 'me'])).toEqual({ command: 'plants.add', args: ['--bed=north', '--text-stdin', '--as=me'], warnings: [] })
    expect(buildCLIInvokePayload('plants.list', resolveCommandShortcut('plants', ['list', '--all']).args).payload.request).toMatchObject({ capability: 'plants.list', input: { all: 'true' } })
    expect(answersInWords(['plants', 'list'])).toBe(true)
    expect(answersInWords(['plants.list'])).toBe(true)
    expect(answersInWords(['plantsman'])).toBe(false)
    expect(renderRunnerHelp()).toContain('plants, skill get')
  })

  it('run only from the command line, with what they need', async () => {
    expect(await ask('plants.list', {})).toMatchObject({ ok: false, error: { message: expect.stringContaining('from the command line') } })
    registerTabCommandHostBlock({ vaultRoot: '/notes' } as never)
    expect(await ask('plants.list', {})).toMatchObject({ ok: true, data: { report: '/notes' } })
    expect(await ask('plants.add', { bed: 'north', text: ' ' })).toMatchObject({ ok: false, error: { message: 'Missing required field: text' } })
    expect(await ask('plants.add', { bed: 'north', text: 'fern' })).toMatchObject({ ok: false, error: { message: 'Say who you are: --as.' } })
    expect(add).not.toHaveBeenCalled()
    expect(await ask('plants.add', { bed: 'north', text: ' fern ', as: 'me' })).toMatchObject({ ok: true, data: { report: 'Added fern.' } })
  })

  it('are never carried out by a dry run when they change something', async () => {
    registerTabCommandHostBlock({ vaultRoot: '/notes' } as never)
    expect(await ask('plants.add', { bed: 'north', text: 'fern', as: 'me' }, true)).toMatchObject({ ok: false, dryRun: true })
    expect(add).not.toHaveBeenCalled()
  })

  it('may not take a name that is there', () => {
    for (const group of ['settings', 'skill', 'ai_activity']) expect(() => registerTabCommandsBlock([{ ...plants, group }], taken), group).toThrow()
    expect(() => registerTabCommandsBlock([plants, plants], taken)).toThrow('Two commands are called "plants"')
  })

  it('can have rows in thinkspc settings', () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tab-commands-'))
    const rows = () => createSettingsFilesBlock({ home, userData: home, vaultRoot: home }).all().map(({ name }) => name)
    try {
      expect(rows()).toContain('plants.bed')
      registerTabCommandsBlock([], taken)
      expect(rows()).not.toContain('plants.bed')
    } finally { fs.rmSync(home, { recursive: true }) }
  })
})
