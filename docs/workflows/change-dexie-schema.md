# Change the Dexie schema

**Use when:** the in-browser cache needs a new table, index or field.

In `services/lego_blocks/integrations/dbBlock.ts`:

1. Add a **new** `this.version(N).stores({...})` — never edit an existing version line.
2. Add `.upgrade(tx => ...)` if existing rows need normalization.
3. Remember Dexie is a cache: the safest "migration" is often making `vaultSyncOrch` rebuild
   the affected rows from vault files.
4. Update queries/types in the same file; run `npm test` (add a test if you added logic).

**Before calling it done:** run the checks in [verify-a-change.md](verify-a-change.md).
