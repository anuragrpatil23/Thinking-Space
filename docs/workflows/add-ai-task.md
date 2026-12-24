# Add an internal AI task

**Use when:** the app itself needs a model to produce something (a title, an extract, a summary). Not for user chat.

1. Define a Contract in
   `services/lego_blocks/units/intelligence/contracts/<name>ContractBlock.ts`
   (typed JSON-schema output via `schemaBlock`, prompt + `promptVersion`). One that reads
   files itself goes in the same folder under `integrations/`.
2. Call it: `runContract(contract, input)` from `intelligenceOrch.ts`.
3. Caching is automatic (`~/.thinking-space/intelligence-cache/<taskId>/`); bumping
   `promptVersion` invalidates.
4. Do NOT add a new HTTP path, provider call, or `sessionTitle`-style one-off module.
5. User-facing chat stays in `aiChatBlock` — never route it through intelligence.

**Before calling it done:** run the checks in [verify-a-change.md](verify-a-change.md).
