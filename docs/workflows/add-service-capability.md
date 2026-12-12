# Add a service capability (pure renderer)

**Use when:** the UI needs new logic or data handling that does not need the main process.

1. Primitive logic → `services/lego_blocks/units/<domain>Block.ts`.
2. Composition over Dexie/fs/AI → `services/lego_blocks/integrations/<domain>Block.ts`.
3. Workflow that combines blocks, holds state, orders reads and writes, or owns error handling →
   `services/orchestrators/<domain>Orch.ts`. If it would only forward to one block, skip it: the UI
   imports the block directly.
4. Add a vitest test in `frontend/tests/<block>.test.ts` for anything algorithmic or
   data-writing (node environment; mock heavy vendors like the existing tests do).

**Before calling it done:** run the checks in [verify-a-change.md](verify-a-change.md).
