# Add a UI feature to an existing surface

**Use when:** a page that already exists needs a new control, panel or view.

1. Find the surface's orchestrator (`frontend/src/components/orchestrators/*Orch.tsx`).
2. Build the UI as lego blocks:
   - generic primitive → `components/lego_blocks/units/` (or `units/ui/` if app-wide)
   - feature composite → `components/lego_blocks/integrations/<Domain>Block.tsx`
   - reusable stateful logic → `components/lego_blocks/hooks/use<Domain>Block.ts`
3. Wire data + handlers in the orchestrator. Import a **service block** directly when one call
   does the job; use a **service orchestrator** when the work is a workflow (several blocks, state,
   ordered reads and writes, error handling). Never write an `*Orch` that only forwards to a block.
4. Heavy vendor (chart/editor/canvas)? `lazy()`-import the block at the consumer. Never add a
   static path from the entry to Excalidraw/pdfjs/CodeMirror/recharts/force-graph.

**Before calling it done:** the checks for its size, in the table on top of [verify-a-change.md](verify-a-change.md).
