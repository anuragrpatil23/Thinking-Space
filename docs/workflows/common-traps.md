# Common traps

**Use when:** before any change you have not made in this repo before. Each of these has already broken something.

- **Editing `manualChunks` in `vite.config.ts`** to "optimize" a lazy vendor — this silently
  re-eagerizes it into the startup payload. Only react/dexie belong there.
- **Adding a require to `preload.ts`** — breaks the sandboxed bridge with no error surfaced.
- **Trusting a renderer path in main** — always `vaultPathGuardBlock`.
- **Writing app state into the vault without a gate** — vault writes outside normal note
  editing go behind explicit prefs (`writeAiRaw`, `writeAiActivity` pattern).
- **Folder-based hierarchy assumptions** — hierarchy is YAML `parent` fields; folders mean
  nothing.
- **Treating Dexie as durable** — it's a rebuildable cache; the vault is the source of truth.
- **Page-local markdown editors** — all markdown view/edit goes through `MarkdownViewerOrch`.
- **Skipping `--projectRoot` / `--description` / `--parentKey`** when creating organizer nodes
  via thinkspc — nodes land at vault root and disappear from the UI.
