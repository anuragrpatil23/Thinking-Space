# Add a settings toggle

**Use when:** a behaviour needs an on/off switch or a saved preference.

1. Persistence: renderer-local prefs → `storageKeyBlock.ts` (localStorage). Prefs the main
   process needs at startup (CSP, harvest gates) → a main-side persistence block under
   `electron/src/lego_blocks/*PersistenceBlock.ts` + get/set IPC + preload mirror
   (follow `vaultWritePrefsPersistenceBlock` as the model).
2. UI: add to the relevant section block under `SettingsOrch` (AI settings live in
   `AiSettingsOrch`).
3. Anything reading other apps' data or leaving the vault must default **off**.

**Before calling it done:** run the checks in [verify-a-change.md](verify-a-change.md).
