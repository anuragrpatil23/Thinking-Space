# A tab's commands

Part of [personal tabs](README.md). **Open when:** a tab's data or service should also be usable by AI sessions from a terminal, as `thinkspc <something>`.

Most tabs need none: their data is plain files, and any agent reads and writes those. A command is worth it when there are rules a session must not have to know or keep by itself (a sign-in, a limit, two things that have to change together).

**Only the app owner's private tabs can have one now.** The build looks for `command.ts` in `thinkingspace-personal/tabs/<id>/` and not in `my-tabs/`; the reason is under [What it may do](#what-it-may-do).

## Writing one

`command.ts` in the tab's folder; more files go in `command/`. It runs in Node, never in a page.

```ts
import type { TabCommandBlock } from '@/components/kit/command'

const plants: TabCommandBlock = {
  group: 'plants',
  commands: [
    { name: 'dry', description: 'The plants that need water.', readOnly: true, examples: ['thinkspc plants dry'] },
    {
      name: 'water', description: 'Write down that a plant was watered.', readOnly: false,
      positions: ['name'],
      fields: [{ flag: 'name', required: true, note: 'the flag itself can be left out' }],
    },
  ],
  create: host => ({
    dry: async () => ({ report: await dryPlants(host.vaultRoot) }),
    water: async ({ name }) => ({ report: await water(host.vaultRoot, name) }),
  }),
}
export default plants
```

- **`report` is the answer**, in words, printed as it is. What goes wrong is thrown in words that say what to do; the command then ends with exit code 1.
- **`readOnly: false` for whatever changes something.** `--dryRun` then refuses instead of carrying it out.
- **`positions`** are the fields that may come without their flag; `-` for `text` reads it from stdin. `switches` are flags that say yes by being there. `fields` and `examples` are what `--help` shows, and a required field that is missing is refused before your code runs.
- **`host`** has the vault, the folder the command was called from, the projects and their folders, the linked code folder of a repository, and So Far's filing.
- **`settings`** adds rows to `thinkspc settings`, for choices kept in a file on this computer.
- It imports Node and `@/components/kit/command` only: the other kits would put the app's pages into the command line. What the page and the command share goes in a file beside them that imports nothing.
- A page never imports `command.ts` or `command/`. `npm run tabs:check` watches both.

## How it gets into `thinkspc`

`frontend/scripts/bundle-cli.mjs` finds the files, puts them into the one file the app ships, and runs it once. No folder, no commands, and no error. A group whose name the app or another tab has stops the build with a sentence, and so does one that cannot be loaded. The app's own code names no tab's command; it asks `tabCommandBlock.ts` what there is.

A command that others count on needs a test that asks the finished file for it by name, because a missing one is not an error here: `node scripts/bundle-cli.mjs --out <file>`, then `list`.

## What it may do

A tab's command runs in the person's own terminal with the person's own rights, and only when somebody calls it. It is given nothing from the app's store of keys. So it can do what any script of theirs can, and no more.

But it is code from a tabs repository that every AI session on the computer can call, without a question first. An [engine](ENGINES.md) also runs code of a tab's with full access, and there the person is asked once, in words that say what it does. Until there is a yes like that for commands, `my-tabs/` stays left out. Do not add it to the build without the person who owns the app deciding how it is asked.
