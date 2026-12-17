import { installReaderAdblockBlock } from './readerAdblockBlock';
import { installReaderSiteCheckBlock } from './readerSiteCheckBlock';

/** What main does for the reader's in-app browser, and only there: ads and
 *  clutter blocked, and a "verify you are human" check noticed. Call once at startup. */
export function installReaderPagesBlock(): void {
  installReaderAdblockBlock();
  installReaderSiteCheckBlock();
}
