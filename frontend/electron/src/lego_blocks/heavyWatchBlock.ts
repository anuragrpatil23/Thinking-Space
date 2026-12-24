// Says in the error log when the app stands heavy, so that somebody who looks there finds when, how much and on which
// page. It has no clock of its own: it looks when the heartbeat is touched, every five minutes. Numbers and the page's
// address without its query only.

const MB = 1024 ** 2;
const ALL_MOST_MB = 800;
const PAGE_MOST_MB = 400;
/** Heavy for a moment is a page being drawn: up to 1 GB for some seconds. */
const LASTS_MS = 10 * 60_000;
const SAID_EVERY_MS = 60 * 60_000;
/** Looked at longer ago than this, nobody knows how it was in between: the Mac slept. */
const KNOWN_FOR_MS = 7 * 60_000;

/** Bytes by part; `page` is the largest of the app's own windows, `pages` all of them. */
export interface HeavyPartsBlock { main: number; graphics: number; pages: number; page: number; other: number }

const mb = (bytes: number) => Math.round(bytes / MB);
export const heldMbBlock = (parts: HeavyPartsBlock): number => mb(parts.main + parts.graphics + parts.pages + parts.other);

/** Give it the parts at each look; it says when they have been heavy for long. */
export function heavyWatchBlock(say: (message: string) => void) {
  let since: number | null = null;
  let lookedAt = 0;
  let saidAt = -Infinity;
  return (parts: HeavyPartsBlock, now: number): void => {
    const all = heldMbBlock(parts);
    const isKnown = now - lookedAt <= KNOWN_FOR_MS;
    lookedAt = now;
    if (all <= ALL_MOST_MB && mb(parts.page) <= PAGE_MOST_MB) { since = null; return; }
    if (since === null || !isKnown) since = now;
    // The beat comes a moment early or late
    if (now - since < LASTS_MS - 5000 || now - saidAt < SAID_EVERY_MS) return;
    saidAt = now;
    say(`Heavy for ${Math.round((now - since) / 60_000)} minutes: ${all} MB (main ${mb(parts.main)}, graphics ${mb(parts.graphics)}, page ${mb(parts.pages)}, other ${mb(parts.other)}). Not an error.`);
  };
}
