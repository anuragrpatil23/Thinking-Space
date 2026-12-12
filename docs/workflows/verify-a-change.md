# Verify a change

**Use when:** after any change to the app's code, before saying it is done or committing.

## Verify & ship (every change)

One command runs everything, and stops at the first part that fails:

```bash
cd frontend && npm run check
```

It must pass before you say a change is done. It passes on unchanged code, so a failure is yours
until you have shown otherwise. The parts, when you want one alone (from `frontend/`):

| Part | Covers | First run | After that |
|---|---|---|---|
| `npm run typecheck` | `src`, the private and personal tab folders in it, `tests` | 18 s | 3 s; 18 s again after changing what a widely imported file exports |
| `npm run typecheck:electron` | the main process | 1 s | 1 s |
| `npm run lint` | all of `frontend/`, errors only | 11 s | 1 s |
| `npm run tabs:check` | the personal-tab rules | under 1 s | under 1 s |
| `npm test` | vitest: `tests/` and the private folder's tests | 18 s | 16 s |

The whole command: about 47 s the first time, 20 s after that (measured on an 18-core Mac that was
busy with other work).

`npx vitest run tests/<name>.test.ts` runs one test file. The "after that" times come from
`frontend/.cache/` (git-ignored, one per working copy); it is safe to delete.

**When lint fails**, fix the problem you added. Older ones are counted per file and rule in
`frontend/eslint-suppressions.json`; one more than the count makes lint print every one in that
file, so look for yours. Do not add to that file to get past lint, except to move a count when you
move old code (`npx eslint <new file> --suppress-all`). `npx eslint .` also shows the warnings.

If you changed **any import graph**: `BUILD_TARGET=electron npx vite build` and confirm
`dist/index.html` modulepreloads only `vendor-react` + `vendor-dexie` (startup contract).

Commits follow `agents/TEMPLATES/COMMIT_MESSAGE_TEMPLATE.md`: scoped subject, body = the final
task output verbatim.
