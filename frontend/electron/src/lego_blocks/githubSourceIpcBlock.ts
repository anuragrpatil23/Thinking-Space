// ⚠ SECURITY-CRITICAL — linked GitHub repos. Main holds the token and makes every request: no handler here
// takes an address or a header, and none gives the token back.
// For user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).

import { ipcMain } from 'electron';
import { githubLinkedSourceMainBlock } from './githubLinkedSourceBlock';

export function registerGithubSourceIpcBlock(githubThreads: { forget: () => Promise<void> }): void {
  // -- Linked GitHub repos: main holds the token, makes every request and applies the code-folder rules --
  ipcMain.handle('githubSource:tokenStatus', async () => githubLinkedSourceMainBlock.tokenStatus());
  ipcMain.handle('githubSource:tokenSave', async (_event, token: unknown) => { const hint = await githubLinkedSourceMainBlock.tokenSave(token); await githubThreads.forget(); return hint; });
  ipcMain.handle('githubSource:tokenClear', async () => { const hint = await githubLinkedSourceMainBlock.tokenClear(); await githubThreads.forget(); return hint; });
  ipcMain.handle('githubSource:resolve', async (_event, name: unknown, branch: unknown) => githubLinkedSourceMainBlock.resolve(name, branch));
  ipcMain.handle('githubSource:keepOnly', async (_event, repos: unknown) => githubLinkedSourceMainBlock.keepOnly(repos));
  ipcMain.handle('githubSource:describe', async (_event, repo: unknown, relPath: unknown) => githubLinkedSourceMainBlock.describe(repo, relPath));
  ipcMain.handle('githubSource:readText', async (_event, repo: unknown, relPath: unknown, kind: unknown) => githubLinkedSourceMainBlock.readText(repo, relPath, kind));
  ipcMain.handle('githubSource:readBytes', async (_event, repo: unknown, relPath: unknown) => githubLinkedSourceMainBlock.readBytes(repo, relPath));
  ipcMain.handle('githubSource:stat', async (_event, repo: unknown, relPath: unknown) => githubLinkedSourceMainBlock.stat(repo, relPath));
  ipcMain.handle('githubSource:refresh', async (_event, repo: unknown) => githubLinkedSourceMainBlock.refresh(repo));
  ipcMain.handle('githubSource:status', async (_event, repo: unknown) => githubLinkedSourceMainBlock.status(repo));
}
