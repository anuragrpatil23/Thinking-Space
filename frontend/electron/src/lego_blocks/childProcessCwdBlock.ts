// The folder every child process of the main process runs in (SECURITY.md:
// "Every child process must run with `cwd` pinned").
//
// A child of a GUI app inherits its cwd, which is `/` when the app is opened from
// Finder, and macOS bills every folder a child touches to the APP's permission
// identity (TCC). Children running from `/` or `$HOME` are what produced the
// Desktop/Documents/Downloads/Network-Volumes prompts. The vault is the one folder
// the person already granted; before there is one, the app's own data folder.
//
// Pass `cwd: resolveChildCwdBlock()` to every spawn/exec. The exceptions are the
// children that only work in a particular folder: git in its vault, and the source
// builds (npm, vite, cap, electron-builder) in the source folder.

import { app } from 'electron';
import * as fs from 'fs';
import { readPersistedVaultRootBlock } from './vaultRootPersistenceBlock';

export function resolveChildCwdBlock(): string {
  const vaultRoot = readPersistedVaultRootBlock();
  if (vaultRoot && fs.existsSync(vaultRoot)) return vaultRoot;
  const userData = app.getPath('userData');
  // A missing cwd makes the spawn fail, and a first launch can get here before
  // anything has written to this folder.
  fs.mkdirSync(userData, { recursive: true });
  return userData;
}
