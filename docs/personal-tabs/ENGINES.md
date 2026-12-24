# A tab's engine

Part of [personal tabs](README.md). **Open when:** a tab needs something no page can do, and the kit has no piece for it.

A tab is pages. An **engine** is the one other part it may have: code that runs in the app's main process, with the app's full access to the computer. It can read any file, start programs, and stay signed in to a website. Most tabs never have one.

## Do you need one?

Go down this list and stop at the first yes.

1. **Does the kit do it?** Web pages and files, a saved key for one site, mail, PDFs, spreadsheets, zips, SQL, a page kept as a PDF, the AI, fetching by itself: all in [KIT.md](KIT.md). Then there is no engine.
2. **Take the names out of the need. Would a stranger's tab want it?** Then it belongs in the kit: [ask for it](../workflows/request-a-kit-piece.md). Do this even if you go on to step 3, because the next person should not have to write it.
3. **Is what is left only this person's?** Their device, their broker's way of signing, a script on their computer. That is what an engine is for. Keep it to that part.

"It would be quicker to write it myself" is not a reason: the kit's piece is tested, looked after, and gets better for everyone.

## What the person agrees to

An engine is off until the person says yes. `turnOn` opens the app's own question, which shows the engine's `does` and says plainly that the app cannot limit it. A yes is kept on that computer, and asked for again if `does` changes.

Before you write one, tell them in a sentence what it will do and why the tab needs it. **The tab must work without it**: show what it can, and a button that says what turning it on adds. There is no engine on the phone or in a browser.

## Writing one

`my-tabs/<id>/engine.ts`. More files go in `my-tabs/<id>/engine/`, named like any others.

```ts
import type { EngineToolsBlock } from '@/kit/engine'

function start(tools: EngineToolsBlock) {
  return {
    readSoil: async (input: { pot: number }) => {
      if (!Number.isInteger(input?.pot) || input.pot < 1 || input.pot > 8) throw new Error('There is no such pot.')
      const { code, stdout, stderr } = await tools.run('/usr/local/bin/soil', ['--pot', String(input.pot)], { timeoutMs: 10_000 })
      if (code !== 0) throw new Error(`The sensor did not answer: ${stderr.slice(0, 200)}`)
      return { wet: Number(stdout) }
    },
  }
}

export type PlantsEngineBlock = ReturnType<typeof start>

export default {
  label: 'Plants',
  does: 'Runs the soil sensor program on this computer to read how wet each pot is.',
  why: 'The sensor is read by a program, and a tab cannot start one.',
  start,
}
```

`label`, `does` and `why` are each one plain string on its own line, because the build reads them from the text.

In the page:

```tsx
import type { PlantsEngineBlock } from './engine'

const { available, engine, does, turnOn } = useTabEngineBlock<PlantsEngineBlock>('plants')
// engine is null until the person says yes; then: await engine.readSoil({ pot: 2 })
```

Always `import type` from the engine: the page never loads its code.

## What the app hands it

| `tools.` | What it does |
|---|---|
| `secureStore(name)` | One encrypted value: a login. `{ available, read, write, clear }`. Each tab's are its own. |
| `run(file, args, { timeoutMs, env })` | Runs one program, no shell. Never rejects: look at `code` (-1: it could not run). A secret goes in `env`, never in `args`. |
| `pace(gapMs, { limitMs })` | A line for one website: `await line(() => work(), urgent)`, one at a time with a rest after each. |
| `dataDir(name)` | `~/.thinking-space/<name>`, for files that do not belong in the vault. |
| `codeFolders()` | The linked code folders whose origin is a GitHub repo: `{ id, path, repo }`. |
| `githubToken()` | The token saved in Settings, or null. |
| `vaultFile(path)` | One file in the open vault, by its path in it: `{ read(), write(bytes, { keepCopy }) }`. More below. |
| `documentPasswords()` | The passwords saved in this tab (`useTabDocumentPasswordsBlock`), read only: `{ labels(), valueOf(label) }`. |

**A file in the vault.**

```ts
const { copy } = await tools.vaultFile('Money/plan.xlsx').write(bytes, { keepCopy: true })
// copy: 'Money/backups/plan 2026-12-24 15.30.12.xlsx'
```

- A write replaces the file whole or leaves the old one as it was, and makes a missing folder. `keepCopy` first puts the old one in `backups/` beside it, never over another copy; without an old file there is no `copy`. Copies pile up: nothing removes them.
- `read()` of a file that is not there fails with `code` `'ENOENT'`. Any other failure means it may be there: never write a new file because of one.
- It refuses what leads out of the vault (also through a link), hidden files and folders, and more than 200 MB. Still name the files your engine works on: a page that can choose the path can choose any note.
- Ask for it anew in each call. It works on the vault that is open at that moment, and refuses when that has changed.
- **Known limit:** an engine is not told which window called it. With windows of two profiles open, and so two vaults, it refuses until one is closed.

**Document passwords.** The page sends a label, the engine looks up the value: `await tools.documentPasswords().valueOf(label)`, null when none is saved under it. They are this tab's only. An engine that is not a personal tab's (the private folder's own `engines/`) gets an error, not an empty list. On a computer without secure storage there are none.

## Rules

- **A page is not trusted.** Any script in the app's window can make any call an engine offers. Check every input, and offer small calls ("read this pot"), never wide ones ("run this command", "fetch this address", "read this path").
- **A secret goes in and never comes out.** Return a hint (`…1234`), not the value.
- **Name what is allowed**, not what is forbidden: a list of the few hosts, programs or calls it uses. If an account can spend, send or delete, leave those calls out unless the person asked for them.
- **It starts nothing by itself**: no timers, no listening. Data that fetches itself is `defineTabSyncOrch` in the tab, calling the engine.
- `npm run tabs:check` fails an engine with no reason, and one that rebuilds what the kit or `tools` has. When it truly cannot use them, say why on the line: `// kit-exception: the site wants a signed header made from the request`.
- **A starter tab never has one.**

## How it gets into the app

`frontend/scripts/bundle-engines.mjs` runs in every build of the desktop app. It makes one file of each engine in the build folder's `engines/`, inside the app, and empties that folder first. The app loads engines from there and nowhere else: never from the vault, a setting or a download. So a new or changed engine needs the app rebuilt.

`npm run check` type-checks and bundles engines, but does not run them with Electron. Test the parts that can be wrong (what it refuses, what it reads out of an answer) in the tab's `tests/`.

The code: `enginesBlock.ts` (who may call what), `enginesIpcBlock.ts` (the door and the question), `engineToolsBlock.ts` and `engineVaultFileBlock.ts` (what it is handed), all in `frontend/electron/src/lego_blocks/`. The rules that must not regress: [network-and-programs.md](../contracts/security/network-and-programs.md), "Engines".
