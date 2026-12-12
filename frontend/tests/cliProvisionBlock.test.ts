// The one way the app installs `thinkspc`: a copied runner, a shell shim and
// config.json, written on every launch (cliProvisionBlock).
import { execFileSync } from 'node:child_process'
import * as fs from 'node:fs/promises'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const paths = { home: '', userData: '' }

const electronAppMock = {
  isPackaged: true,
  getPath: (name: 'home' | 'userData') => paths[name],
}
// Both spellings: electron is installed under electron/, so from tests/ the bare
// name does not resolve to the module the block imports; without electron's own
// packages installed, the bare name is the one that applies.
const electronMock = () => ({ app: electronAppMock, default: { app: electronAppMock } })
vi.mock('electron', () => electronMock())
vi.mock('../electron/node_modules/electron', () => electronMock())

const RUNNER = 'console.log(JSON.stringify({ argv: process.argv.slice(2), enabled: process.env.LTM_AGENT_CAPABILITIES_ENABLED }))\n'

describe('cliProvisionBlock', () => {
  const realResourcesPath = process.resourcesPath
  let root = ''
  let resources = ''
  let vaultRoot = ''

  beforeEach(async () => {
    vi.resetModules()
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'thinkspc provision-'))
    paths.home = path.join(root, 'home')
    paths.userData = path.join(root, 'user-data')
    resources = path.join(root, 'Resources')
    vaultRoot = path.join(root, 'vault')
    Object.defineProperty(process, 'resourcesPath', { value: resources, configurable: true, writable: true })
    await fs.mkdir(path.join(resources, 'cli'), { recursive: true })
    await fs.mkdir(path.join(paths.userData, 'state'), { recursive: true })
    await fs.mkdir(vaultRoot)
    await fs.writeFile(path.join(resources, 'cli', 'thinkspc-runner.mjs'), RUNNER)
    await fs.writeFile(path.join(paths.userData, 'state', 'vault-root.json'), JSON.stringify({ vaultRoot }))
  })

  afterEach(async () => {
    Object.defineProperty(process, 'resourcesPath', { value: realResourcesPath, configurable: true, writable: true })
    await fs.rm(root, { recursive: true, force: true })
  })

  async function provision() {
    const { provisionCliBlock } = await import('../electron/src/lego_blocks/cliProvisionBlock')
    return provisionCliBlock()
  }

  it('installs a command that runs, and points it at the vault selected in the app', async () => {
    const result = await provision()
    expect(result.errors).toEqual([])
    expect(result.shimPath).toBe(path.join(paths.home, '.local', 'bin', 'thinkspc'))

    const output = execFileSync(result.shimPath, ['--json', 'two words'], { encoding: 'utf-8' })
    expect(JSON.parse(output)).toEqual({ argv: ['--json', 'two words'], enabled: '1' })

    const config = JSON.parse(await fs.readFile(path.join(paths.home, '.thinking-space', 'config.json'), 'utf-8'))
    expect(config.vaultRoot).toBe(vaultRoot)
  })

  it('writes nothing the second time, and follows a new runner when the app updates', async () => {
    await provision()
    expect(await provision()).toMatchObject({ runnerChanged: false, shimChanged: false, configChanged: false })

    await fs.writeFile(path.join(resources, 'cli', 'thinkspc-runner.mjs'), `// newer\n${RUNNER}`)
    expect(await provision()).toMatchObject({ runnerChanged: true, shimChanged: false })
  })

  it('reports a package that was built without the runner', async () => {
    await fs.rm(path.join(resources, 'cli'), { recursive: true })
    const result = await provision()
    expect(result.errors.join('\n')).toContain('runner copy: source missing')
  })
})
