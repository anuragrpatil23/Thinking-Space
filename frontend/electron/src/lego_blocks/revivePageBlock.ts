import type { WebContents } from 'electron';

// A page whose process ended leaves an empty window that answers nothing, until somebody thinks of
// reloading it. It is loaded again where it was: what was typed is in the journal, and is offered there.

/** One that ends again this soon is left alone: it would go round and round. */
const NOT_AGAIN_WITHIN_MS = 60_000;
const revivedAt = new WeakMap<WebContents, number>();

export function revivePageBlock(contents: WebContents, now = Date.now()): void {
  const last = revivedAt.get(contents);
  if (last !== undefined && now - last < NOT_AGAIN_WITHIN_MS) return;
  revivedAt.set(contents, now);
  // Not from inside the event: the process is still being put away.
  setImmediate(() => { if (!contents.isDestroyed()) contents.reload(); });
}
