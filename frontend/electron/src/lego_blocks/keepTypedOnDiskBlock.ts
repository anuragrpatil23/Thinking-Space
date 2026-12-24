import type { WebContents } from 'electron';

// The page keeps each typed word in its own storage at once (the hot draft, docs/contracts/DURABILITY.md),
// but Chromium puts that storage on the disk when it sees fit: up to 30 s later was measured. An app that
// was killed before that had lost the words, if the vault could not take them either. So the storage is
// told to go to the disk soon after a key, whatever the vault does.

/** The page writes its draft 250 ms after a key. */
const AFTER_KEY_MS = 400;
/** While somebody types on and on. */
const AT_LEAST_EVERY_MS = 1_000;

export function keepTypedOnDiskBlock(contents: WebContents): void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let firstKeyAt = 0;
  const keep = () => {
    timer = null;
    firstKeyAt = 0;
    if (!contents.isDestroyed()) contents.session.flushStorageData();
  };
  contents.on('before-input-event', (_event, { type }) => {
    if (type !== 'keyDown') return;
    const now = Date.now();
    firstKeyAt ||= now;
    if (timer) clearTimeout(timer);
    timer = setTimeout(keep, Math.max(0, Math.min(AFTER_KEY_MS, firstKeyAt + AT_LEAST_EVERY_MS - now)));
  });
  contents.once('destroyed', () => { if (timer) clearTimeout(timer); });
}
