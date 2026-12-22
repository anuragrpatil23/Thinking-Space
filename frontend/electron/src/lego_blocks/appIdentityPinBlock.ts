// ⚠ SECURITY-CRITICAL — index.ts imports this before anything else, so the data folder and the Keychain
// name are fixed before any code can use them. Why: appIdentityBlock.ts.

import { app } from 'electron';
import { pinAppIdentityBlock } from './appIdentityBlock';

pinAppIdentityBlock(app);
