import { installPageColorSchemeBlock } from './pageColorSchemeBlock';
import { installReaderAdblockBlock } from './readerAdblockBlock';
import { installReaderSiteCheckBlock } from './readerSiteCheckBlock';

/** What main does for web pages shown in the app. In the reader's in-app browser
 *  only: ads and clutter blocked, and a "verify you are human" check noticed. For a
 *  web card on the home canvas: its page shows the canvas's mode, not the app's.
 *  Call once at startup. */
export function installReaderPagesBlock(): void {
  installReaderAdblockBlock();
  installReaderSiteCheckBlock();
  installPageColorSchemeBlock();
}
