// ⚠ SECURITY-CRITICAL — questions to the person's own `claude`, and the cache of answers. A prompt never
// becomes an option of the command (claudeCliBlock), and a key never becomes a path (intelligenceCacheStoreBlock).
// For user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).

import { ipcMain } from 'electron';
import {
  invokeClaudeCliChatBlock,
  cancelClaudeCliRequestBlock,
  probeClaudeCliBlock,
  type ClaudeCliChatRequestBlock,
} from './claudeCliBlock';
import {
  clearIntelligenceCacheBlock,
  readIntelligenceCacheBlock,
  writeIntelligenceCacheBlock,
  type IntelligenceCacheRecord,
} from './intelligenceCacheStoreBlock';

export function registerIntelligenceIpcBlock(): void {
  // -- Claude CLI intelligence provider — shells out to `claude -p` so Pro-plan
  //    users don't get billed on the API on top of their subscription. Payload
  //    is a normalized chat request; response is buffered stdout. Requests are
  //    keyed by `requestId` for cancellation from the renderer. --
  ipcMain.handle('claudeCli:chat', async (_event, requestId: string, request: ClaudeCliChatRequestBlock) => {
    if (typeof requestId !== 'string' || !requestId) {
      throw new Error('claudeCli:chat requires a requestId.');
    }
    if (!request || typeof request !== 'object') {
      throw new Error('claudeCli:chat requires a request payload.');
    }
    return invokeClaudeCliChatBlock(requestId, request);
  });
  ipcMain.handle('claudeCli:cancel', async (_event, requestId: string) => {
    if (typeof requestId !== 'string' || !requestId) return;
    cancelClaudeCliRequestBlock(requestId);
  });
  ipcMain.handle('claudeCli:probe', async () => {
    return probeClaudeCliBlock();
  });

  ipcMain.handle('intelligence-cache:get', async (_event, taskId: string, cacheKey: string) => {
    if (typeof taskId !== 'string' || !taskId.trim()) return null;
    if (typeof cacheKey !== 'string' || !cacheKey.trim()) return null;
    return readIntelligenceCacheBlock(taskId.trim(), cacheKey.trim());
  });

  ipcMain.handle('intelligence-cache:set', async (_event, record: IntelligenceCacheRecord) => {
    if (
      !record ||
      typeof record.taskId !== 'string' ||
      typeof record.cacheKey !== 'string' ||
      typeof record.valueJson !== 'string' ||
      typeof record.providerId !== 'string' ||
      typeof record.model !== 'string'
    ) {
      return { ok: false, error: 'invalid record' };
    }
    try {
      await writeIntelligenceCacheBlock(record);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('intelligence-cache:clear', async (_event, taskId?: string) => {
    try {
      await clearIntelligenceCacheBlock(typeof taskId === 'string' && taskId.trim() ? taskId.trim() : undefined);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });
}
