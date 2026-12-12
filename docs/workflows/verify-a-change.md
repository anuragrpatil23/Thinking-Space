# Verify a change

**Use when:** after any change to the app's code, before saying it is done or committing.

## Verify & ship (every change)

One command runs the type checks, the personal-tab check and the tests:

```bash
cd frontend && npm run check
```

It must pass before you say a change is done. The parts, when you want one alone:

```bash
cd frontend && npm run typecheck          # renderer
cd frontend/electron && npx tsc --noEmit  # main process (if touched)
cd frontend && npm test                   # vitest (tests/*.test.ts)
cd frontend && npm run lint               # if you touched renderer code
```

If you changed **any import graph**: `BUILD_TARGET=electron npx vite build` and confirm
`dist/index.html` modulepreloads only `vendor-react` + `vendor-dexie` (startup contract).

Commits follow `agents/TEMPLATES/COMMIT_MESSAGE_TEMPLATE.md`: scoped subject, body = the final
task output verbatim.
