import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { expect, it } from 'vitest'

// What a page can ask the main process, read from the code (docs/contracts/SECURITY.md): no channel is
// registered before or around the guard that answers only the app's own page, and none that is given a
// vault's folder touches it without vaultPathGuardBlock.

const MAIN = join(__dirname, '../electron/src')
/** Each checks the folder itself, or hands it to one that does. */
const VAULT_GUARD = /\b(assertAuthorizedVaultRootBlock|isAuthorizedVaultRootBlock|resolveInsideVaultBlock|assertInsideVault|resolveVaultChangeBlock|makeVaultFolderBlock|mintVaultHtmlPageUrlBlock|readVaultFile)\(/

interface Channel { file: string; name: string; at: number; isInFunction: boolean; takes: string[]; text: string }

function channelsOf(file: string): Channel[] {
  const text = readFileSync(join(MAIN, file), 'utf8')
  if (!text.includes('ipcMain')) return []
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
  const found: Channel[] = []
  const visit = (node: ts.Node, isInFunction: boolean) => {
    if (ts.isCallExpression(node) && /^ipcMain\.(handle|on)$/.test(node.expression.getText())) {
      const [channel, handler] = node.arguments
      found.push({
        file, isInFunction, at: node.getStart(), text: handler.getText(),
        name: ts.isStringLiteralLike(channel) ? channel.text : '',
        takes: ts.isArrowFunction(handler) ? handler.parameters.map((each) => each.name.getText()) : [],
      })
    }
    ts.forEachChild(node, (child) => visit(child, isInFunction || ts.isFunctionLike(node)))
  }
  visit(source, false)
  return found
}

const channels = (readdirSync(MAIN, { recursive: true }) as string[])
  .filter((file) => file.endsWith('.ts') && file !== 'preload.ts')
  .flatMap(channelsOf)

it('finds the channels', () => {
  const names = channels.map((channel) => channel.name).filter(Boolean)
  expect(names.length).toBeGreaterThan(150)
  expect(new Set(names).size).toBe(names.length)
})

it('the guard stands in front of every channel', () => {
  const index = readFileSync(join(MAIN, 'index.ts'), 'utf8')
  const guard = index.indexOf('\nguardIpcForAppPageBlock(ipcMain, ')
  expect(guard).toBeGreaterThan(0)
  expect(index.search(/^(?:const \w+ = )?register\w+IpcBlock\(/m)).toBeGreaterThan(guard)
  for (const channel of channels) {
    // In another file, registering at import would come before the guard: imports run first
    if (channel.file === 'index.ts') expect(channel.at, channel.name).toBeGreaterThan(guard)
    else expect(channel.isInFunction, `${channel.file} ${channel.name}`).toBe(true)
  }
})

it('a channel that is given a vault folder checks it', () => {
  const given = channels.filter((channel) => channel.takes.includes('vaultRoot'))
  expect(given.length).toBeGreaterThan(15)
  expect(given.filter((channel) => !VAULT_GUARD.test(channel.text)).map((channel) => channel.name)).toEqual([])
})
