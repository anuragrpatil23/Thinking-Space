# Add an Electron IPC channel

**Use when:** the renderer needs something only the main process can do (files outside the page, the network, the system).

For one person's tab, this is not the way: that is an [engine](../personal-tabs/ENGINES.md), and it never edits the app.

1. Implement the logic as `frontend/electron/src/lego_blocks/<domain>Block.ts`.
2. Register in `frontend/electron/src/index.ts`:
   ```ts
   ipcMain.handle('<domain>:<verb>', async (_event, vaultRoot: string, ...args) => {
     const root = assertAuthorizedVaultRootBlock(vaultRoot);   // ALWAYS, if vault-scoped
     // or resolveInsideVaultBlock(vaultRoot, relPath) for file paths
     return doThingBlock(root, ...args);
   });
   ```
   Validate every renderer-supplied argument — the renderer is untrusted.
3. Expose in `preload.ts` on the `electronAPI` object. **Sandbox constraint:** the preload may
   not gain Node builtins or relative requires; it only forwards `ipcRenderer.invoke`.
4. Type the new method on the `electronAPI` interface in
   `frontend/src/services/lego_blocks/integrations/fsBlock.ts`.
5. Consume it from a service block/orchestrator (never directly from components).
6. `cd frontend/electron && npx tsc --noEmit`, then see it run by shipping (`./scripts/checkpoint-ship.sh`, when told to). Never a development Electron ([verify-a-change.md](verify-a-change.md)).

Rules: no handler may read outside the authorized vault root + explicit allowlisted dirs
(`~/.thinking-space`, `~/.claude/projects`, `~/.codex/sessions`, `userData`). Network-touching
handlers need host allowlists or the SSRF guard. New webview origins go through
`cspWhitelistBlock.ts`.

**Before calling it done:** run the checks in [verify-a-change.md](verify-a-change.md).
