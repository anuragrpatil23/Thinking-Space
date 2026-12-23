# Testing a Personal Tab

A tab that reads something it cannot afford to get wrong (a statement, a contract note, an export from another app) proves each reader against real documents before anyone trusts it. Those documents belong to the person and are never in a repository: the tab's repository is on GitHub, and so is the app's.

## Where tests go

In the tab's own `tests/` folder, as `<what>.test.ts`:

```
my-tabs/my-money/
  tab.tsx
  MyMoneyTabOrch.tsx
  contractNoteBlock.ts
  tests/
    contractNoteBlock.test.ts
```

`npm test` (and `npm run check`) runs every `tests/**/*.test.ts(x)` under `my-tabs/<id>/`, `thinkingspace-personal/tabs/<id>/` `reference-tabs/<id>/` and `example-tabs/<id>/` (`frontend/vitest.config.ts`). A checkout without those folders simply has no such tests.

Tests run in Node, never in the app. So `npm run tabs:check` lets a file under `tests/` import, besides the tab's own files and the kit, `vitest`, `@/components/kit/testing` (below) and Node's `fs` and `path` (`node:fs`, `node:path`), and does not hold its file names to the `…Block` / `…Orch` rule. The tab's own code stays kit-only.

## Real documents: `TAB_FIXTURES_DIR`

A test that needs the person's files reads them from the folder named by the environment variable `TAB_FIXTURES_DIR`, in a subfolder named for the tab (`$TAB_FIXTURES_DIR/my-money/…`). Keep that folder outside every repository, such as in the person's own documents.

When the variable is not set, or the file is not there, the test is **skipped and says why**. It never fails, so a clone with no documents (CI, another agent, another computer) still passes:

```ts
const fixtures = process.env.TAB_FIXTURES_DIR
const note = fixtures ? join(fixtures, 'my-money', 'finvasia-2026-04-01.pdf') : null
const haveNote = note !== null && existsSync(note)
if (!haveNote) console.info(`[my-money] skipped the contract-note test: ${fixtures ? `no ${note}` : 'TAB_FIXTURES_DIR is not set'}`)

describe.skipIf(!haveNote)('a real contract note', () => { … })
```

To run them with the documents:

```sh
cd frontend
TAB_FIXTURES_DIR=/path/to/fixtures npx vitest run src/personal_extension/my-tabs/my-money
```

On Windows (PowerShell): `$env:TAB_FIXTURES_DIR='C:\path\to\fixtures'; npx vitest run src/personal_extension/my-tabs/my-money`.

A working example: `frontend/src/personal_extension/reference-tabs/starter-daily-log/tests/usableEntries.test.ts`.

## A tab's SQL

`runTabSqlForTestBlock(tables, views, sql)`, from `@/components/kit/testing`, runs one query as `useTabSqlBlock` does in the app: the same rules on the same DuckDB. It resolves to the same `{ columns, rows, … }`, and rejects with the same problem when the app would refuse the query. Run every ready-made query a tab ships through it:

```ts
import { runTabSqlForTestBlock } from '@/components/kit/testing'

it.each(PRESET_QUERIES)('$name runs', async ({ sql }) => {
  await expect(runTabSqlForTestBlock(tables, [], sql)).resolves.toBeDefined()
})
```

For `tests/` only: it needs Node, so `npm run tabs:check` refuses it in the tab's own code.

## What to test

- Each reader against each kind of document it reads, with the figures a person checked by hand.
- Reading twice gives the same result.
- What the tab writes reads back the same.

Do not copy a real document, or numbers from one, into a test that is committed. Write made-up values in committed tests; keep real ones in the fixtures folder.
