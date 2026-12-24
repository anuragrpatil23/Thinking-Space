# Touch AI-activity parsing or the vault graph

**Use when:** changing how AI sessions are parsed, cached or attributed, or how the vault graph is built.

- Any change to the parsed-session shape (`nativeAiSessionParserBlock`, `ParsedSession`,
  `ActivityChain`) ⇒ **bump `CACHE_VERSION` in `aiActivityCacheBlock.ts`** or stale caches will
  poison the UI.
- Node attribution prefers file-edit provenance (`touchedPaths` from Edit/Write tool_use calls);
  the time-window heuristic is the fallback and is marked `approximate` — keep that distinction.
- Graph data assembly lives in `vaultGraphBlock.ts` / `vaultGraphOrch.ts`; the force-graph
  vendor may only be imported dynamically inside `useVaultGraphDrawingBlock`.

**Before calling it done:** run the checks in [verify-a-change.md](verify-a-change.md).
